import { parseFn } from '../../../src/maineffect'

const checkout = parseFn(require.resolve('../checkout'))

it.each([
  ['ignores an expired coupon', { type: 'fixed', value: 500, expiresAt: 1 }, 0],
  ['ignores a coupon below its minimum', { type: 'fixed', value: 500, minimum: 2001 }, 0],
  ['applies a percentage', { type: 'percent', value: 15 }, 300],
  ['caps a fixed amount at the subtotal', { type: 'fixed', value: 9999 }, 2000],
])('%s', (_, coupon, discount) => {
  expect(checkout.find('calculateDiscount').callWith(coupon, 2000)).toBe(discount)
})
