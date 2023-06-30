import uploadDtes from './uploadDtes.js'
import downloadDtes from './downloadDtes.js'
import database from './config/database.js'
import Sentry from '@sentry/node'
import dotenv from 'dotenv'
dotenv.config()

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 1.0
})

await database.connect()

await uploadDtes(30)
setInterval(() => uploadDtes(30), 10 * 60 * 1000)
await downloadDtes(5)
setInterval(() => downloadDtes(5), 60 * 60 * 1000)
