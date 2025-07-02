import Sentry from '@sentry/node'
import chalk from 'chalk'
import moment from 'moment'
import EmittedDtes from './models/emitteddtes.js'
import Cafs from './models/cafs.js'
import Haulmer from './apis/haulmer.js'
import Formatter from './tools/formatter.js'

export default async function uploadDtes() {
  try {
    const lastDteDB = await EmittedDtes.findOne({
      token: { $exists: true, $ne: null }
    }).sort({ _id: -1 })

    if (lastDteDB.token != 'error') {
      const lastDte = await Haulmer.getDteByToken(lastDteDB.token)
      const lastDteNumber = parseInt(lastDte.json.Encabezado.IdDoc.Folio)

      if (lastDteNumber != lastDteDB.number) {
        console.log('[%s]', chalk.redBright('FOLIOS NO COINCIDEN POR TOKEN'))
        Sentry.captureMessage('FOLIOS NO COINCIDEN POR TOKEN')
        return
      }
    }

    const caf = await Cafs.findOne().sort({ emissionDate: -1 })

    if (caf.remainingNumbers <= 0) {
      Sentry.captureMessage('RENOVAR CAF')
      console.log('[%s]', chalk.redBright('RENOVAR CAF'))
    }

    let dtes = await EmittedDtes.find({
      number: {
        $ne: null
      },
      token: null,
      pdfUrl: { $exists: false }
    }).sort({ number: 1 })

    if (dtes.length > 0) {
      const lastDteNoToken = dtes[0]
      const existsDte = await Haulmer.getDteByNumber(lastDteNoToken.number)
      if (existsDte) {
        console.log('EXISTE DTE EN HAULMER ---------------')
        console.log(JSON.stringify(existsDte, null, 2))

        const firstItem = existsDte.json.Detalle[0].NmbItem
        const totalAmount = existsDte.json.Encabezado.Totales.MntTotal

        if (
          firstItem == lastDteNoToken.items[0].name.trim() &&
          totalAmount == lastDteNoToken.totalAmount
        ) {
          lastDteNoToken.token = 'error'
          await lastDteNoToken.save()
          dtes.shift()
          console.log(
            '[%s]',
            chalk.yellowBright('SE HA ASIGNADO TOKEN AL ULTIMO DTE')
          )
          Sentry.captureMessage('SE HA ASIGNADO TOKEN AL ULTIMO DTE')
        } else {
          console.log(
            '[%s]',
            chalk.redBright('DTES NO COINCIDEN POR PRIMER ITEM O TOTAL')
          )
          Sentry.captureMessage('DTES NO COINCIDEN POR PRIMER ITEM O TOTAL')
          return
        }
      }
    }

    let emittingRemaining = dtes.length

    for (let dte of dtes) {
      // console.log(
      //   `%s FOLIOS RESTANTES: ${Formatter.number(
      //     caf.endRange - caf.currentNumber + emittingRemaining
      //   )} (${emittingRemaining} por emitir)`,
      //   chalk.blueBright(moment().format('DD-MM-YYYY HH:mm:ss'))
      // )

      const emittedDte = await Haulmer.emitBoleta(dte)

      if (!emittedDte || !emittedDte.number || !emittedDte.token) {
        console.log('[%s]', chalk.redBright('ERROR AL EMITIR EN HAULMER'))
        Sentry.captureMessage('ERROR AL EMITIR EN HAULMER')
        return
      }

      dte.token = emittedDte.token
      await dte.save()

      if (emittedDte.number != dte.number) {
        console.log('[%s]', chalk.redBright('FOLIOS NO COINCIDEN AL EMITIR'))
        Sentry.captureMessage('FOLIOS NO COINCIDEN AL EMITIR')
        return
      }

      emittingRemaining--

      console.log(
        `%s ${moment(dte.emissionDate).format(
          'DD-MM-YYYY HH:mm:ss'
        )} [${Formatter.number(dte.number)} / ${Formatter.number(
          caf.endRange
        )}] ${Formatter.currency(
          dte.totalAmount
        )} (${emittingRemaining} por emitir)`,
        chalk.greenBright('BOLETA EMITIDA')
      )
    }
  } catch (error) {
    Sentry.captureException(error)
    // console.error(error)
    return
  }
}
