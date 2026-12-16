import { parseFn } from '../../src/maineffect'

const checkout = parseFn(require.resolve('./checkout'))

const mug = { name: 'Mug', price: 1000, quantity: 2 }
const customer = { email: 'a@example.com', state: 'CA' }

const findCoupon = jest.fn()
const findOrder = jest.fn()
const saveOrder = jest.fn()
const updateOrder = jest.fn()
const post = jest.fn()
const release = jest.fn()
const reserve = jest.fn()
const sendMail = jest.fn()
const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() }

const place = (options, items = [mug]) =>
  fns.placeOrder({ items }, customer, { token: 't1', ...options })

checkout.provide({
  TAX_RATES: { CA: 0.0725, NY: 0.04 },
  SHIPPING_RATES: { standard: 599, express: 1499 },
  FREE_SHIPPING_FROM: 5000,
  BULK_QUANTITY: 10,
  BULK_DISCOUNT: 0.1,
  MAX_ATTEMPTS: 3,
  REFUND_WINDOW: 30 * 24 * 60 * 60 * 1000,
  createId: () => 'o1',
  findCoupon,
  findOrder,
  saveOrder,
  updateOrder,
  post,
  release,
  reserve,
  sendMail,
  logger,
})
const fns = {}
for (const name of [
  'formatMoney',
  'validateCart',
  'calculateSubtotal',
  'calculateDiscount',
  'calculateTax',
  'calculateShipping',
  'charge',
  'buildReceipt',
  'placeOrder',
  'refundOrder',
]) {
  fns[name] = checkout.find(name).getFn()
  checkout.provide(name, fns[name])
}

beforeEach(() => {
  jest.resetAllMocks()
  post.mockResolvedValue({ id: 'p1' })
})

describe('validateCart', () => {
  it.each([
    ['an empty cart', [], 'Cart is empty'],
    ['a zero quantity', [{ ...mug, quantity: 0 }], 'Invalid quantity for Mug'],
  ])('rejects %s', (_, items, message) => {
    expect(() => fns.validateCart({ items })).toThrow(message)
  })
})

describe('calculateSubtotal', () => {
  it.each([
    ['adds up the lines', [mug, { name: 'Pen', price: 150, quantity: 3 }], 2450],
    ['discounts bulk lines', [{ ...mug, quantity: 10 }], 9000],
  ])('%s', (_, items, subtotal) => {
    expect(fns.calculateSubtotal(items)).toBe(subtotal)
  })
})

describe('calculateDiscount', () => {
  it.each([
    ['ignores a missing coupon', null, 0],
    ['ignores an expired coupon', { type: 'fixed', value: 500, expiresAt: 1 }, 0],
    ['ignores a coupon below its minimum', { type: 'fixed', value: 500, minimum: 2001 }, 0],
    ['applies a percentage', { type: 'percent', value: 15 }, 300],
    ['caps a fixed amount at the subtotal', { type: 'fixed', value: 9999 }, 2000],
  ])('%s', (_, coupon, discount) => {
    expect(fns.calculateDiscount(coupon, 2000)).toBe(discount)
  })
})

describe('calculateTax', () => {
  it('uses the rate of the state', () => {
    expect(fns.calculateTax(2000, 'NY')).toBe(80)
  })

  it('rejects an unknown state', () => {
    expect(() => fns.calculateTax(2000, 'TX')).toThrow('We do not ship to TX')
  })
})

describe('calculateShipping', () => {
  it.each([
    ['standard', 2000, 599],
    ['express', 2000, 1499],
    ['standard', 5000, 0],
    ['express', 5000, 1499],
  ])('%s for %i costs %i', (method, amount, shipping) => {
    expect(fns.calculateShipping(amount, method)).toBe(shipping)
  })
})

describe('charge', () => {
  const payment = { id: 'o1', amount: 2744, token: 't1' }

  it('posts the payment', async () => {
    expect(await fns.charge(payment)).toEqual({ id: 'p1' })
    expect(post).toHaveBeenCalledWith('/charges', payment)
  })

  it('retries server errors', async () => {
    post.mockRejectedValueOnce({ status: 503 })
    expect(await fns.charge(payment)).toEqual({ id: 'p1' })
    expect(logger.warn).toHaveBeenCalledWith('Retrying charge', { id: 'o1', attempt: 1 })
  })

  it.each([
    ['gives up after 3 attempts', 503, 3],
    ['does not retry a declined card', 402, 1],
  ])('%s', async (_, status, attempts) => {
    post.mockRejectedValue({ status })
    await expect(fns.charge(payment)).rejects.toEqual({ status })
    expect(post).toHaveBeenCalledTimes(attempts)
  })
})

describe('buildReceipt', () => {
  const order = { items: [mug], discount: 0, total: 2744 }

  it('lists the items and total', () => {
    expect(fns.buildReceipt(order)).toBe('2 x Mug at $10.00\nTotal: $27.44')
  })

  it('shows a discount', () => {
    expect(fns.buildReceipt({ ...order, discount: 500 })).toContain('Discount: -$5.00')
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
    expect(sendMail).toHaveBeenCalledWith({
      to: 'a@example.com',
      subject: 'Order o1',
      body: '2 x Mug at $10.00\nTotal: $27.44',
    })
    expect(post).toHaveBeenCalledWith('/charges', { id: 'o1', amount: 2744, token: 't1' })
  })

  it('rejects an invalid cart', async () => {
    await expect(place({}, [])).rejects.toThrow('Cart is empty')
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
    const result = await fns.refundOrder('o1', 'broken')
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
    await expect(fns.refundOrder('o1')).rejects.toThrow(message)
    expect(post).not.toHaveBeenCalled()
  })
})
