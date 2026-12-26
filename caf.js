import fs from 'fs'
import moment from 'moment'
import database from './config/database.js'
import CAFs from './models/cafs.js'
import { XMLParser } from 'fast-xml-parser'
import dotenv from 'dotenv'
dotenv.config()

if (!process.env.CAF_FILE) throw new Error('Set CAF_FILE to the private CAF XML path')
const cafFile = fs.readFileSync(process.env.CAF_FILE, 'utf8')

const xmlParser = new XMLParser()

const cafString = cafFile.toString()
const cafObject = xmlParser.parse(cafString)

const startCAF = cafString.search('<CAF version="1.0">')
const endCAF = cafString.search('</CAF>') + 6

const caf = cafString.slice(startCAF, endCAF).replaceAll('\n', '')

const emissionDate = moment(cafObject.AUTORIZACION.CAF.DA.FA)
const expirationDate = moment(cafObject.AUTORIZACION.CAF.DA.FA).add(6, 'months')

const endRange = cafObject.AUTORIZACION.CAF.DA.RNG.H

await database.connect()

const lastCAF = await CAFs.findOne().sort({ emissionDate: -1 })

const newCaf = {
  caf,
  privateKey: cafObject.AUTORIZACION.RSASK,
  publicKey: cafObject.AUTORIZACION.RSAPUBK,
  emissionDate: emissionDate.toDate(),
  expirationDate: expirationDate.toDate(),
  startRange: cafObject.AUTORIZACION.CAF.DA.RNG.D,
  endRange,
  currentNumber: lastCAF.currentNumber,
  remainingNumbers: endRange - lastCAF.currentNumber
}

await CAFs.create(newCaf)
console.log('CAF imported', { startRange: newCaf.startRange, endRange })

process.exit()
