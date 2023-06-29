import Sentry from '@sentry/node'
import chalk from 'chalk'
import moment from 'moment'
import EmittedDtes from './models/emitteddtes.js'
import Cafs from './models/cafs.js'
import Haulmer from './apis/haulmer.js'
import Formatter from './tools/formatter.js'

export default async function uploadDtes() {
  try {
    const dtes = await EmittedDtes.find({
      number: {
        $ne: null
      },
      token: null,
      pdfUrl: { $exists: false }
    })
      .sort({ number: 1 })
      .limit(30)

    let emittingRemaining = dtes.length

    console.log(
      `%s BOLETAS A EMITIR: ${emittingRemaining}`,
      chalk.blueBright(moment().format('DD-MM-YYYY HH:mm:ss'))
    )

    const caf = await Cafs.findOne().sort({ emissionDate: -1 })

    for (let dte of dtes) {
      const haulmerRemainingNumbers = await Haulmer.getRemainingNumbers(39)
      await new Promise(resolve => setTimeout(resolve, 2000))

      console.log(
        `[${caf.remainingNumbers}, ${haulmerRemainingNumbers}, ${emittingRemaining}]`
      )

      if (caf.remainingNumbers != haulmerRemainingNumbers - emittingRemaining) {
        console.log('[%s]', chalk.redBright('FOLIOS RESTANTES NO COINCIDEN'))
        Sentry.captureMessage('FOLIOS RESTANTES NO COINCIDEN')
        return
      }
      console.log(
        `%s FOLIOS RESTANTES: ${caf.remainingNumbers}`,
        chalk.blueBright(moment().format('DD-MM-YYYY HH:mm:ss'))
      )
      if (caf.remainingNumbers < 1000) {
        console.log('[%s]', chalk.yellowBright('CAF PROXIMO A VENCER'))
      }

      if (caf.remainingNumbers < 0) {
        Sentry.captureMessage('RENOVAR CAF')
        console.log('[%s]', chalk.redBright('RENOVAR CAF'))
        return
      }

      const response = await Haulmer.emitBoleta(dte)
      await new Promise(resolve => setTimeout(resolve, 2000))

      if (!response || !response.number || !response.token) {
        console.log('[%s]', chalk.redBright('ERROR AL EMITIR EN HAULMER'))
        Sentry.captureMessage('ERROR AL EMITIR EN HAULMER')
        return
      }

      const dteNumber = dte.number

      dte.number = response.number
      dte.token = response.token

      await dte.save()

      console.log(
        `%s ${moment(dte.emissionDate).format('DD-MM-YYYY HH:mm:ss')} [${
          dte.number
        } / ${caf.endRange}] ${Formatter.currency(dte.totalAmount)}`,
        chalk.greenBright('BOLETA EMITIDA')
      )

      if (dteNumber != response.number) {
        console.log('[%s]', chalk.redBright('FOLIOS NO COINCIDEN'))
        Sentry.captureMessage('FOLIOS NO COINCIDEN')
        return
      }
      emittingRemaining--
    }
  } catch (error) {
    Sentry.captureException(error)
    console.error(error)
    return
  }
}
