import { placeOrder, refundOrder } from './checkout'
import { findCoupon, findOrder, saveOrder, updateOrder } from './db'
import { post } from './http'
import { createId } from './ids'
import { release, reserve } from './inventory'
import logger from './logger'
import { sendMail } from './mailer'

jest.mock('./db')
jest.mock('./http')
jest.mock('./ids')
jest.mock('./inventory')
jest.mock('./logger')
jest.mock('./mailer')

const mug = { name: 'Mug', price: 1000, quantity: 2 }
const customer = { email: 'a@example.com', state: 'CA' }

const place = (options, items = [mug], state = 'CA') =>
  placeOrder({ items }, { ...customer, state }, { token: 't1', ...options })

beforeEach(() => {
  jest.resetAllMocks()
  createId.mockReturnValue('o1')
  post.mockResolvedValue({ id: 'p1' })
})

describe('cart validation', () => {
  it.each([
    ['an empty cart', [], 'Cart is empty'],
    ['a zero quantity', [{ ...mug, quantity: 0 }], 'Invalid quantity for Mug'],
  ])('rejects %s', async (_, items, message) => {
    await expect(place({}, items)).rejects.toThrow(message)
  })
})

describe('subtotal', () => {
  it.each([
    ['adds up the lines', [mug, { name: 'Pen', price: 150, quantity: 3 }], 2450],
    ['discounts bulk lines', [{ ...mug, quantity: 10 }], 9000],
  ])('%s', async (_, items, subtotal) => {
    expect(await place({}, items)).toMatchObject({ subtotal })
  })
})

describe('discount', () => {
  it.each([
    ['ignores an expired coupon', { type: 'fixed', value: 500, expiresAt: 1 }, 0],
    ['ignores a coupon below its minimum', { type: 'fixed', value: 500, minimum: 2001 }, 0],
    ['applies a percentage', { type: 'percent', value: 15 }, 300],
    ['caps a fixed amount at the subtotal', { type: 'fixed', value: 9999 }, 2000],
  ])('%s', async (_, coupon, discount) => {
    findCoupon.mockResolvedValue(coupon)
    expect(await place({ couponCode: 'SAVE' })).toMatchObject({ discount })
  })
})

describe('tax', () => {
  it('uses the rate of the state', async () => {
    expect(await place({}, [mug], 'NY')).toMatchObject({ tax: 80 })
  })

  it('rejects an unknown state', async () => {
    await expect(place({}, [mug], 'TX')).rejects.toThrow('We do not ship to TX')
  })
})

describe('shipping', () => {
  it.each([
    ['standard', 2, 599],
    ['express', 2, 1499],
    ['standard', 5, 0],
    ['express', 5, 1499],
  ])('%s with %i mugs costs %i', async (method, quantity, shipping) => {
    expect(await place({ method }, [{ ...mug, quantity }])).toMatchObject({ shipping })
  })
})

describe('charge', () => {
  it('posts the payment', async () => {
    await place()
    expect(post).toHaveBeenCalledWith('/charges', { id: 'o1', amount: 2744, token: 't1' })
  })

  it('retries server errors', async () => {
    post.mockRejectedValueOnce({ status: 503 })
    expect(await place()).toMatchObject({ paymentId: 'p1' })
    expect(logger.warn).toHaveBeenCalledWith('Retrying charge', { id: 'o1', attempt: 1 })
  })

  it.each([
    ['gives up after 3 attempts', 503, 3],
    ['does not retry a declined card', 402, 1],
  ])('%s', async (_, status, attempts) => {
    post.mockRejectedValue({ status })
    await expect(place()).rejects.toEqual({ status })
    expect(post).toHaveBeenCalledTimes(attempts)
  })
})

describe('receipt', () => {
  it('lists the items and total', async () => {
    await place()
    expect(sendMail).toHaveBeenCalledWith({
      to: 'a@example.com',
      subject: 'Order o1',
      body: '2 x Mug at $10.00\nTotal: $27.44',
    })
  })

  it('shows a discount', async () => {
    findCoupon.mockResolvedValue({ type: 'fixed', value: 500 })
    await place({ couponCode: 'SAVE' })
    expect(sendMail.mock.calls[0][0].body).toContain('Discount: -$5.00')
  })
})

describe('placeOrder', () => {
  it('charges, saves and returns the order', async () => {
    const order = await place()
    expect(reserve).toHaveBeenCalledWith('o1', [mug])
    expect(order).toEqual({
      id: 'o1',
      email: 'a@example.com',
      items: [mug],
      subtotal: 2000,
      discount: 0,
      tax: 145,
      shipping: 599,
      total: 2744,
      paymentId: 'p1',
      status: 'paid',
      createdAt: expect.any(Number),
    })
    expect(saveOrder).toHaveBeenCalledWith(order)
  })

  it('releases the inventory when the payment fails', async () => {
    post.mockRejectedValue({ status: 402, message: 'declined' })
    await expect(place()).rejects.toMatchObject({ message: 'declined' })
    expect(release).toHaveBeenCalledWith('o1')
    expect(logger.error).toHaveBeenCalledWith('Payment failed', { id: 'o1', reason: 'declined' })
    expect(saveOrder).not.toHaveBeenCalled()
  })

  it('keeps the order when the receipt can not be sent', async () => {
    sendMail.mockRejectedValue(new Error('smtp'))
    await expect(place()).resolves.toMatchObject({ status: 'paid' })
    expect(logger.warn).toHaveBeenCalledWith('Receipt not sent', { id: 'o1' })
  })

  it('looks up and applies the coupon', async () => {
    findCoupon.mockResolvedValue({ type: 'fixed', value: 500 })
    await place()
    expect(findCoupon).not.toHaveBeenCalled()
    const order = await place({ couponCode: 'SAVE' }, [{ ...mug, quantity: 5 }])
    expect(order).toMatchObject({ discount: 500, tax: 326, shipping: 599, total: 5425 })
    expect(findCoupon).toHaveBeenCalledWith('SAVE')
  })
})

describe('refundOrder', () => {
  const order = { id: 'o1', status: 'paid', total: 2744, paymentId: 'p1', createdAt: Date.now() }

  it('refunds the payment and updates the order', async () => {
    findOrder.mockResolvedValue(order)
    const result = await refundOrder('o1', 'broken')
    expect(post).toHaveBeenCalledWith('/refunds', { paymentId: 'p1', amount: 2744 })
    expect(updateOrder).toHaveBeenCalledWith('o1', { status: 'refunded', reason: 'broken' })
    expect(result).toEqual({ ...order, status: 'refunded', reason: 'broken' })
  })

  it.each([
    ['a missing order', null, 'Order not found'],
    ['a refunded order', { ...order, status: 'refunded' }, 'Cannot refund a refunded order'],
    ['an old order', { ...order, createdAt: Date.now() - 31 * 24 * 60 * 60 * 1000 }, 'Refund window has closed'],
  ])('rejects %s', async (_, found, message) => {
    findOrder.mockResolvedValue(found)
    await expect(refundOrder('o1')).rejects.toThrow(message)
    expect(post).not.toHaveBeenCalled()
  })
})
