import moment from 'moment'
import chalk from 'chalk'
import Haulmer from './apis/haulmer.js'
import ReceivedDtes from './models/receiveddtes.js'
import Providers from './models/providers.js'
import Supplies from './models/supplies.js'
import SuppliesService from './services/supplies.js'
import Statistic from './tools/statistic.js'

import dotenv from 'dotenv'
dotenv.config()

import database from './database.js'
database.connect()

async function getDocsByDate(date) {
  return await ReceivedDtes.find({
    emissionDate: {
      $gte: moment(date).format('YYYY-MM-DD') + 'T03:00:00.000Z',
      $lte: moment(date).add(1, 'day').format('YYYY-MM-DD') + 'T02:59:59.999Z'
    }
  })
}

async function insertSuppliesInDte(dte) {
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
}

async function syncHaulmerDtesByDate(date) {
  console.log({ date })
  const haulmerDtes = await Haulmer.getDtes(date)
  const dbDtes = await getDocsByDate(date)

  console.log('Sync DTEs:', `${dbDtes.length} / ${haulmerDtes.length}`)
  const dbDtesWithoutXml = dbDtes.filter(dte => !dte.items.length)
  console.log(
    'Sync XML:',
    `${dbDtes.length - dbDtesWithoutXml.length} / ${dbDtes.length}`
  )

  if (dbDtes.length < haulmerDtes.length || dbDtesWithoutXml.length) {
    const newDtes = []
    for (let haulmerDte of haulmerDtes) {
      let existsDte = dbDtes.find(dte => dte.number == haulmerDte.Folio)
      if (existsDte) {
        if (existsDte.items.length) {
          continue
        } else {
          let newDte = await Haulmer.getDte(
            existsDte.providerRut,
            existsDte.dteType,
            existsDte.number
          )

          if (newDte.items && newDte.items.length) {
            newDte = await insertSuppliesInDte(newDte)

            await ReceivedDtes.findByIdAndUpdate({ _id: existsDte._id }, newDte)

            console.log(
              `%s ${existsDte.providerName} ${existsDte.number}`,
              chalk.blue('XML')
            )
          } else {
            console.log(
              `%s ${existsDte.providerName} ${existsDte.number}`,
              chalk.yellow('NO XML')
            )
          }

          continue
        }
      } else {
        const providerRut = `${haulmerDte.RUTEmisor}-${haulmerDte.DV}`

        const provider = await Providers.findOne({
          rut: providerRut
        })

        let newDte = await Haulmer.getDte(
          providerRut,
          haulmerDte.TipoDTE,
          haulmerDte.Folio
        )

        if (provider) {
          newDte.provider = provider._id
          newDte.providerAlias = provider.alias

          if (!newDte.expirationDate) {
            newDte.expirationDate = moment(newDte.emissionDate).add(
              provider.payTimeLimit,
              'days'
            )
          }
        }

        if (newDte.items.length) {
          newDte = await insertSuppliesInDte(newDte)

          console.log(
            `%s ${newDte.providerName} ${newDte.number}`,
            chalk.greenBright('NEW')
          )
        } else {
          console.log(
            `%s ${newDte.providerName} ${newDte.number}`,
            chalk.yellow('NO XML')
          )
        }

        // console.log(JSON.stringify(newDte, null, 4))

        newDtes.push(newDte)
      }
    }
    await ReceivedDtes.insertMany(newDtes, { ordered: false })
  }
}

async function syncHaulmerDtes() {
  console.log(new Date().toString())
  let days = 4
  while (days >= -1) {
    const date = moment().subtract(days, 'day').format('YYYY-MM-DD')
    await syncHaulmerDtesByDate(date)
    days--
  }
}

syncHaulmerDtes()
setInterval(() => syncHaulmerDtes(), 60 * 60 * 1000)
