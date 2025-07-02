import Sentry from '@sentry/node'
import axios from 'axios'
import moment from 'moment'
import Sii from '../tools/sii.js'

import dotenv from 'dotenv'
dotenv.config()

// const { HAULMER_APIKEY_BIGVISION } = process.env
const { HAULMER_APIKEY_MARKETHOME } = process.env

const Haulmer = axios.create({
  baseURL: 'https://api.haulmer.com/v2/dte'
  // baseURL: 'https://dev-api.haulmer.com/v2/dte'
})
// Haulmer.defaults.headers.common['apikey'] = HAULMER_APIKEY_BIGVISION
Haulmer.defaults.headers.common['apikey'] = HAULMER_APIKEY_MARKETHOME
// Haulmer.defaults.headers.common['apikey'] = '928e15a2d14d4a6292345f04960f4bd3' //dev

const delaySeconds = 2
const delay = async () =>
  await new Promise(resolve => setTimeout(resolve, delaySeconds * 1000))

const factura = {
  response: ['FOLIO'],
  dte: {
    Encabezado: {
      IdDoc: {
        TipoDTE: 33,
        Folio: 0,
        FchEmis: moment().format('YYYY-MM-DD')
      },
      Emisor: {
        RUTEmisor: '76795561-8',
        RznSoc: 'HAULMER SPA',
        GiroEmis:
          'VENTA AL POR MENOR POR CORREO, POR INTERNET Y VIA TELEFONICA',
        Acteco: '479100',
        DirOrigen: 'ARTURO PRAT 527   CURICO',
        CmnaOrigen: 'Curicó'
      },
      Receptor: {
        RUTRecep: '76430498-5',
        RznSocRecep: 'HOSTY SPA',
        GiroRecep: 'ACTIVIDADES DE CONSULTORIA DE INFORMATIC',
        DirRecep: 'ARTURO PRAT 527 3 pis OF 1',
        CmnaRecep: 'Curicó'
      }
    }
  }
}

const boleta = {
  response: ['FOLIO'],
  dte: {
    Encabezado: {
      IdDoc: {
        TipoDTE: 39,
        Folio: 0,
        FchEmis: moment().format('YYYY-MM-DD'),
        IndServicio: 3
      },
      Emisor: {
        RUTEmisor: '78122663-7',
        RznSocEmisor: 'MARKETHOME VHS SPA',
        GiroEmisor:
          'VENTA AL POR MENOR DE ALIMENTOS EN COMERCIOS ESPECIALIZADOS',
        DirOrigen: 'FREIRE 1694, CONCEPCION',
        CmnaOrigen: 'CONCEPCION'
      },
      Receptor: {
        RUTRecep: '66666666-6'
      }
    }
  }
}

function logError(error) {
  console.log('------------ERROR-------------')
  console.log(error.response.data)
  console.log(error.response.data.error.details)
  console.log('------------ERROR-------------')

  if (error.response) {
    Sentry.captureMessage(
      `[HAULMER ERROR] ${JSON.stringify(error.response.data, null, 4)}`
    )
  }
  throw error
}

const getDtesByPage = async (date, page) => {
  try {
    // console.time('[getDtes]')
    const response = await Haulmer.post('document/received', {
      Page: page,
      FchEmis: {
        eq: date
      }
    })
    // console.timeEnd('[getDtes]')
    await delay()

    if (!response.data) {
      return {
        currPage: 1,
        lastPage: 1,
        dtes: []
      }
    } else {
      return {
        currPage: response.data.current_page,
        lastPage: response.data.last_page,
        dtes: response.data.data
      }
    }
  } catch (error) {
    console.error(
      error.response ? JSON.stringify(error.response.data, null, 4) : error
    )
  }
}

export default {
  emitFactura: async items => {
    try {
      const Totales = {
        MntNeto: 0,
        MntExe: 0,
        TasaIVA: 19,
        IVA: 0,
        MntTotal: 0
      }

      const Detalle = []
      let line = 1
      for (item of items) {
        const PrcItem = item.exempt ? item.price : Math.round(item.price / 1.19)
        const MontoItem = Math.round(PrcItem * item.quantity)

        Detalle.push({
          NroLinDet: line,
          NmbItem: item.name,
          QtyItem: item.quantity,
          PrcItem,
          MontoItem,
          IndExe: item.exempt
        })
        line++

        if (item.exempt) {
          Totales.MntExe += MontoItem
        } else {
          Totales.MntNeto += MontoItem
          Totales.IVA += Math.round(MontoItem * 0.19)
        }
        Totales.MntTotal += Math.round(item.price * item.quantity)
      }

      factura.dte.Detalle = Detalle
      factura.dte.Encabezado.Totales = Totales

      const response = await Haulmer.post('document', factura)
      await delay()

      return {
        number: response.data.FOLIO,
        ted: response.data.TIMBRE
      }
    } catch (error) {
      logError(error)
    }
  },

  getRemainingNumbers: async dteType => {
    const response = await Haulmer.get('organization/document')
    await delay()

    return response.data.documentos.find(d => d.dte == dteType).disponibles
  },

  emitBoleta: async dte => {
    try {
      const itemsBAT = []
      for (let item of dte.items) {
        if (item.batPrice) {
          itemsBAT.push({
            name: item.name,
            price: item.batPrice,
            quantity: item.quantity,
            exempt: true
          })

          const affectPrice = item.price - item.batPrice
          if (affectPrice > 0) {
            itemsBAT.push({
              name: 'MONTO AFECTO CIGARROS',
              price: affectPrice,
              quantity: item.quantity,
              exempt: false
            })
          }
        } else {
          itemsBAT.push(item)
        }
      }

      const Detalle = []
      let line = 1
      for (let item of itemsBAT) {
        const itemAmount = item.price * item.quantity

        Detalle.push({
          NroLinDet: line,
          NmbItem: item.name,
          QtyItem: item.quantity,
          PrcItem: item.price,
          MontoItem: Math.round(itemAmount),
          IndExe: item.exempt
        })
        line++
      }

      boleta.dte.Detalle = Detalle
      boleta.dte.Encabezado.Totales = {
        MntNeto: dte.netAmount,
        MntExe: dte.exemptAmount,
        IVA: dte.taxAmount,
        MntTotal: dte.totalAmount
      }

      // console.log(boleta.dte)

      // console.time('[time]')
      const response = await Haulmer.post('document', boleta)
      // console.timeEnd('[time]')
      await delay()

      return {
        number: response.data.FOLIO,
        token: response.data.TOKEN
      }
    } catch (error) {
      logError(error)
    }
  },

  getDtes: async date => {
    let page = 1
    let dtesResponse = await getDtesByPage(date, page)
    let haulmerDtes = []

    if (dtesResponse && dtesResponse.dtes) {
      haulmerDtes = dtesResponse.dtes
      page++

      while (page <= dtesResponse.lastPage) {
        dtesResponse = await getDtesByPage(date, page)
        haulmerDtes.push(...dtesResponse.dtes)
        page++
      }
    }

    return haulmerDtes
  },

  getDte: async (rut, dteType, number) => {
    try {
      // console.time('[getDte]')
      const response = await Haulmer.get(
        `document/${rut}/${dteType}/${number}/json`
      )
      // console.timeEnd('[getDte]')
      await delay()

      const dte = response.data.json
      // console.log(JSON.stringify(dte, null, 4))
      const { IdDoc, Emisor, Totales } = dte.Encabezado

      const emissionDate = moment(IdDoc.FchEmis).startOf('day').toDate()
      const expirationDate = IdDoc.FchVenc
        ? moment(IdDoc.FchVenc).startOf('day').toDate()
        : emissionDate

      const taxes = []
      if (Totales.ImptoReten) {
        if (!(Totales.ImptoReten instanceof Array)) {
          Totales.ImptoReten = [Totales.ImptoReten]
        }
        Totales.ImptoReten.forEach(tax => {
          taxes.push({
            code: tax.TipoImp,
            rate: Sii.taxes[tax.TipoImp] ? Sii.taxes[tax.TipoImp].rate : 1,
            amount: tax.MontoImp
          })
        })
      }

      const items = []
      if (dte.Detalle) {
        for (const Item of dte.Detalle) {
          const newItem = {
            line: Item.NroLinDet,
            sku: null,
            code: null,
            name: Item.NmbItem,
            description: Item.DscItem,
            quantity: Item.QtyItem,
            unit: Item.UnmdItem,
            discountRate: Item.DescuentoPct || 0,
            discountAmount: Item.DescuentoMonto || 0,
            netAmount: Item.PrcItem,
            taxCode: Item.CodImpAdic,
            taxRate: Sii.taxes[Item.CodImpAdic]
              ? Sii.taxes[Item.CodImpAdic].rate
              : 0,
            taxAmount: Sii.taxes[Item.CodImpAdic]
              ? parseInt(
                  (Sii.taxes[Item.CodImpAdic].rate * Item.MontoItem) / 100
                )
              : 0,
            exempt: Item.IndExe != undefined,
            subtotal: Item.MontoItem
          }

          if (Item.CdgItem) {
            if (!(Item.CdgItem instanceof Array)) {
              Item.CdgItem = [Item.CdgItem]
            }

            newItem.sku = Item.CdgItem[0].VlrCodigo
            const ean = Item.CdgItem.find(c =>
              ['EAN', 'EAN13'].includes(c.TpoCodigo)
            )
            newItem.code = ean ? ean.VlrCodigo : null
          } else {
            newItem.sku = Item.NmbItem
          }

          items.push(newItem)
        }
      }

      return {
        number: IdDoc.Folio,
        dteType: IdDoc.TipoDTE,
        dteTypeName: Sii.dteTypeNames[IdDoc.TipoDTE],

        emissionDate,
        expirationDate,

        providerName: Emisor.RznSoc,
        providerRut: Emisor.RUTEmisor,

        items,

        hasXML: !!items.length,

        taxes,
        netAmount: Totales.MntNeto,
        exemptAmount: Totales.MntExe,
        ivaAmount: Totales.IVA,
        totalAmount: Totales.MntTotal,
        paymentMethod: Sii.paymentMethods[IdDoc.FmaPago] || 'Contado'
      }
    } catch (error) {
      logError(error)
    }
  },

  getDteByNumber: async number => {
    try {
      const response = await Haulmer.get(
        `document/78122663-7/39/${number}/json`
      )

      const dte = response.data

      return dte
    } catch (error) {
      if (
        (error.response &&
          error.response.data.error.message ==
            'No es posible obtener el campo solicitado para documentos rechazados') ||
        error.response.data.error.details[0].issue == 'No existe documento'
      ) {
        return null
      } else {
        logError(error)
      }
    }
  },

  getDteByToken: async token => {
    try {
      const response = await Haulmer.get(`document/${token}/json`)

      const dte = response.data

      return dte
    } catch (error) {
      logError(error)
    }
  }
}
