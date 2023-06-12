import chalk from 'chalk'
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
      .limit(10)

    console.log(`BOLETAS A EMITIR: ${dtes.length}`)

    for (let dte of dtes) {
      const { number, token } = await Haulmer.emitBoleta(dte)

      if (!number || !token) {
        console.log('[%s]', chalk.redBright('ERROR AL EMITIR EN HAULMER'))
        process.exit()
      }

      const dteNumber = dte.number

      dte.number = number
      dte.token = token

      await dte.save()

      console.log(
        `%s ${dte.number} ${Formatter.currency(dte.totalAmount)} ${dte.token}`,
        chalk.greenBright('BOLETA EMITIDA')
      )

      const caf = await Cafs.findOne().sort({ emissionDate: -1 })

      if (caf.endRange - 1000 < number) {
        console.log('[%s]', chalk.yellowBright('CAF PROXIMO A VENCER'))
      }

      if (caf.endRange < number) {
        console.log('[%s]', chalk.redBright('RENOVAR CAF'))
      }

      if (dteNumber != number) {
        console.log('[%s]', chalk.redBright('LOS FOLIOS NO COINCIDEN'))
        process.exit()
      }
    }
  } catch (error) {
    console.error(error)
    process.exit()
  }
}
