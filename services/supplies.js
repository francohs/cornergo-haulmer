import Supplies from '../models/supplies.js'

async function createSupplyByItem(
  providerId,
  providerAlias,
  providerRut,
  item
) {
  try {
    return await Supplies.create({
      provider: providerId,
      providerAlias,
      providerRut,
      sku: item.sku,
      code: item.code,
      product: null,
      productCode: null,
      name: item.name,
      unit: 'UND',
      netAmount: item.netAmount,
      taxCode: item.taxCode,
      taxRate: item.taxRate,
      discountRate: item.discountRate,
      exempt: item.exempt,
      lastReceive: { quantity: item.quantity, date: Date.now }
    })
  } catch (error) {
    console.error(error)
  }
}

export default { createSupplyByItem }
