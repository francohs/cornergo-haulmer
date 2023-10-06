import haulmer from './apis/haulmer.js'

const dte = await haulmer.getDteByNumber(635363)

console.log(JSON.stringify(dte, null, 4))
