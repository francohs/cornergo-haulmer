import database from './database.js'
import EmittedDtes from './models/emitteddtes.js'
import Haulmer from './apis/haulmer.js'

await database.connect()

export default async function uploadDtes() {
  try {
    const dtes = await EmittedDtes.find({
      $ne: {
        number: null
      },
      token: null
    }).sort({ number: -1 })

    console.log(dtes.length)
    process.exit()

    // for (let dte of dtes) {
    //   const { number, token } = Haulmer.emitBoleta(dte.items)

    //   const dteNumber = dte.number

    //   dte.number = number
    //   dte.token = token

    //   if (dteNumber != number) {
    //     console.error(error)
    //     process.exit()
    //   }
    // }
  } catch (error) {
    console.error(error)
    process.exit()
  }
}
