import dotenv from 'dotenv'
import moment from 'moment'
import database from './database.js'
import Haulmer from './apis/haulmer.js'
import ReceivedDtes from './models/receiveddtes.js'

dotenv.config()
await database.connect()

try {
  let date = moment('2023-04-01')

  while (date.diff('2023-06-17T04:00:00.000Z')) {
    const haulmerDtes = await Haulmer.getDtes(date.format('YYYY-MM-DD'))

    for (let dte of haulmerDtes) {
      const emissionDate = moment(dte.FchEmis).toDate()
      await ReceivedDtes.updateOne({ number: dte.Folio }, { emissionDate })
      console.log(emissionDate, dte.RznSoc, dte.Folio)
    }

    date.add(1, 'day')
  }
  process.exit()
} catch (error) {
  console.error(error)
  process.exit()
}
