import uploadDtes from './uploadDtes.js'
import downloadDtes from './downloadDtes.js'
import database from './database.js'
import dotenv from 'dotenv'

dotenv.config()
await database.connect()

// downloadDtes()
// setInterval(() => downloadDtes(), 60 * 60 * 1000)
// setInterval(() => uploadDtes(), 10 * 60 * 1000)

uploadDtes()
