import Sentry from '@sentry/node'
import moment from 'moment'
import momentTool from './tools/moment.js'
import chalk from 'chalk'
import Haulmer from './apis/haulmer.js'
import ReceivedDtes from './models/receiveddtes.js'
import Providers from './models/providers.js'
import Supplies from './models/supplies.js'
import SuppliesService from './services/supplies.js'
import Statistic from './tools/statistic.js'

async function insertSuppliesInDte(dte) {
  try {
    const skus = dte.items.reduce((acc, curr) => [...acc, curr.sku], [])
    const matchedSupplies = await Supplies.find({
      providerRut: dte.providerRut,
      sku: { $in: skus }
    }).lean()

    const itemsDistinctAlias = []

    for (let item of dte.items) {
      let supply = await matchedSupplies.find(s => s.sku == item.sku)

      if (!supply) {
        supply = await SuppliesService.createSupplyByItem(
          dte.provider,
          dte.providerAlias,
          dte.providerRut,
          item
        )
      }

      item.supply = supply._id
      if (supply.providerAlias) {
        itemsDistinctAlias.push(supply.providerAlias)
      }
    }

    const inferedAlias = Statistic.getMode(itemsDistinctAlias)
    if (inferedAlias) dte.providerAlias = inferedAlias

    return dte
  } catch (error) {
    throw error
  }
}

async function syncHaulmerDtesByDate(date) {
  try {
    const haulmerDtes = await Haulmer.getDtes(date)
    const dbDtes = await ReceivedDtes.find({
      emissionDate: momentTool.getMongoDateQuery(date)
    })

    // console.log('Sync DTEs:', `${dbDtes.length} / ${haulmerDtes.length}`)
    const dbDtesWithoutXml = dbDtes.filter(dte => !dte.items.length)
    // console.log(
    //   'Sync XML:',
    //   `${dbDtes.length - dbDtesWithoutXml.length} / ${dbDtes.length}`
    // )

    if (dbDtes.length < haulmerDtes.length || dbDtesWithoutXml.length) {
      const newDtes = []
      for (let haulmerDte of haulmerDtes) {
        let existsDte = dbDtes.find(dte => dte.number == haulmerDte.Folio)
        if (existsDte) {
          if (existsDte.items.length) {
            continue
          } else {
            // if (
            //   [161833148, 161833149, 161833150, 161833151, 161833152].includes(
            //     existsDte.number
            //   )
            // )
            //   continue

            // console.log(
            //   'PROCESANDO:',
            //   existsDte.providerRut,
            //   existsDte.dteType,
            //   existsDte.number
            // )

            let newDte = await Haulmer.getDte(
              existsDte.providerRut,
              existsDte.dteType,
              existsDte.number
            )

            if (newDte.items && newDte.items.length) {
              newDte = await insertSuppliesInDte(newDte)

              await ReceivedDtes.findByIdAndUpdate(
                { _id: existsDte._id },
                newDte
              )

              console.log(
                `%s ${existsDte.providerName} ${existsDte.number}`,
                chalk.blue('FACTURA RECUPERA XML')
              )
            }
            // else {
            //   console.log(
            //     `%s ${existsDte.providerName} ${existsDte.number}`,
            //     chalk.yellow('NO XML')
            //   )
            // }

            continue
          }
        } else {
          const providerRut = `${haulmerDte.RUTEmisor}-${haulmerDte.DV}`

          const provider = await Providers.findOne({
            rut: providerRut
          })

          // if ([37176850].includes(haulmerDte.Folio)) continue

          console.log(
            'POST PROCESANDO:',
            providerRut,
            haulmerDte.TipoDTE,
            haulmerDte.Folio
          )

          let newDte = await Haulmer.getDte(
            providerRut,
            haulmerDte.TipoDTE,
            haulmerDte.Folio
          )

          if (provider) {
            newDte.provider = provider._id
            newDte.providerAlias = provider.alias
            newDte.paymentMethod = provider.payMethod

            if (!newDte.expirationDate) {
              newDte.expirationDate = moment(newDte.emissionDate)
                .add(provider.payTimeLimit, 'days')
                .toDate()
            }
          }

          if (newDte.items.length) {
            newDte = await insertSuppliesInDte(newDte)

            console.log(
              `%s ${newDte.providerName} ${newDte.number}`,
              chalk.greenBright('FACTURA NUEVA')
            )
          } else {
            console.log(
              `%s ${newDte.providerName} ${newDte.number}`,
              chalk.yellow('FACTURA SIN XML')
            )
          }

          // console.log(JSON.stringify(newDte, null, 4))

          newDtes.push(newDte)
        }
      }
      await ReceivedDtes.insertMany(newDtes, { ordered: false })
    }
  } catch (error) {
    throw error
  }
}

export default async function downloadDtes(days) {
  try {
    while (days >= -1) {
      const date = moment().subtract(days, 'day')
      // console.log('%s', chalk.blueBright(date.format('DD-MM-YYYY')))
      await syncHaulmerDtesByDate(date.format('YYYY-MM-DD'))
      days--
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  } catch (error) {
    Sentry.captureException(error)
    console.error(error)
    return
  }
}
