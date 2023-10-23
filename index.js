import uploadDtes from './uploadDtes.js'
import downloadDtes from './downloadDtes.js'
import database from './config/database.js'
import Sentry from '@sentry/node'
import PrettyError from 'pretty-error'

import dotenv from 'dotenv'
dotenv.config()

const pe = new PrettyError()
pe.start()

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 1.0
})

await database.connect()

await uploadDtes()
await downloadDtes(5)
setInterval(() => downloadDtes(5), 60 * 60 * 1000)
setInterval(() => uploadDtes(), 10 * 60 * 1000)
