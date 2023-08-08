export default {
  currency: value => {
    if (!value) return '$ 0'
    const isNegative = value < 0
    const splited = value.toString().replace('-', '').split('')
    if (splited.length > 6) {
      splited.splice(-6, 0, '.')
      splited.splice(-3, 0, '.')
    } else if (splited.length > 3) {
      splited.splice(-3, 0, '.')
    }
    return `${isNegative ? '- ' : ''}$ ${splited.join('')}`
  },
  number: value => {
    if (!value) return '0'
    const isNegative = value < 0
    const splited = value.toString().replace('-', '').split('')
    if (splited.length > 6) {
      splited.splice(-6, 0, '.')
      splited.splice(-3, 0, '.')
    } else if (splited.length > 3) {
      splited.splice(-3, 0, '.')
    }
    return `${isNegative ? '- ' : ''}${splited.join('')}`
  }
}
