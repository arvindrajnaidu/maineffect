import { placeOrder } from '../checkout'
import { findCoupon } from '../db'
import { post } from '../http'

jest.mock('../db')
jest.mock('../http')
jest.mock('../ids')
jest.mock('../inventory')
jest.mock('../mailer')

it.each([
  ['ignores an expired coupon', { type: 'fixed', value: 500, expiresAt: 1 }, 0],
  ['ignores a coupon below its minimum', { type: 'fixed', value: 500, minimum: 2001 }, 0],
  ['applies a percentage', { type: 'percent', value: 15 }, 300],
  ['caps a fixed amount at the subtotal', { type: 'fixed', value: 9999 }, 2000],
])('%s', async (_, coupon, discount) => {
  findCoupon.mockResolvedValue(coupon)
  post.mockResolvedValue({ id: 'p1' })
  const cart = { items: [{ name: 'Mug', price: 1000, quantity: 2 }] }
  const order = await placeOrder(cart, { state: 'CA' }, { couponCode: 'SAVE' })
  expect(order.discount).toBe(discount)
})
