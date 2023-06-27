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

    console.log(
      `%s BOLETAS A EMITIR: ${dtes.length}`,
      chalk.blueBright(moment().format('DD-MM-YYYY HH:mm:ss'))
    )

    for (let dte of dtes) {
      const response = await Haulmer.emitBoleta(dte)

      if (!response || !response.number || !response.token) {
        console.log('[%s]', chalk.redBright('ERROR AL EMITIR EN HAULMER'))
        Sentry.captureMessage('ERROR AL EMITIR EN HAULMER')
        process.exit()
      }

      const dteNumber = dte.number

      dte.number = response.number
      dte.token = response.token

      await dte.save()
      await new Promise(resolve => setTimeout(resolve, 2000))

      const caf = await Cafs.findOne().sort({ emissionDate: -1 })
      console.log(
        `%s ${moment(dte.emissionDate).format('DD-MM-YYYY HH:mm:ss')} [${
          dte.number
        } / ${caf.endRange}] ${Formatter.currency(dte.totalAmount)}`,
        chalk.greenBright('BOLETA EMITIDA')
      )

      if (caf.endRange - 1000 < response.number) {
        console.log('[%s]', chalk.yellowBright('CAF PROXIMO A VENCER'))
      }

      if (caf.endRange < response.number) {
        console.log('[%s]', chalk.redBright('RENOVAR CAF'))
      }

      if (dteNumber != response.number) {
        console.log('[%s]', chalk.redBright('LOS FOLIOS NO COINCIDEN'))
        Sentry.captureMessage('LOS FOLIOS NO COINCIDEN')
        process.exit()
      }
    }
  } catch (error) {
    Sentry.captureException(error)
    console.error(error)
    process.exit()
  }
}
