import { parseFn } from '../../src/maineffect'

const checkout = parseFn(require.resolve('./checkout'))

const mug = { name: 'Mug', price: 1000, quantity: 2 }
const customer = { email: 'a@example.com', state: 'CA' }

const call = (name, ...args) => checkout.find(name).callWith(...args)

beforeEach(() => {
  checkout.reset().provide({
    TAX_RATES: { NY: 0.04 },
    SHIPPING_RATES: { standard: 599, express: 1499 },
    FREE_SHIPPING_FROM: 5000,
    BULK_QUANTITY: 10,
    BULK_DISCOUNT: 0.1,
    MAX_ATTEMPTS: 3,
    REFUND_WINDOW: 30 * 24 * 60 * 60 * 1000,
    formatMoney: checkout.find('formatMoney').getFn(),
  })
})

describe('validateCart', () => {
  it.each([
    ['an empty cart', [], 'Cart is empty'],
    ['a zero quantity', [{ ...mug, quantity: 0 }], 'Invalid quantity for Mug'],
  ])('rejects %s', (_, items, message) => {
    expect(() => call('validateCart', { items })).toThrow(message)
  })
})

describe('calculateSubtotal', () => {
  it.each([
    ['adds up the lines', [mug, { name: 'Pen', price: 150, quantity: 3 }], 2450],
    ['discounts bulk lines', [{ ...mug, quantity: 10 }], 9000],
  ])('%s', (_, items, subtotal) => {
    expect(call('calculateSubtotal', items)).toBe(subtotal)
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
    expect(call('calculateDiscount', coupon, 2000)).toBe(discount)
  })
})

describe('calculateTax', () => {
  it('uses the rate of the state', () => {
    expect(call('calculateTax', 2000, 'NY')).toBe(80)
  })

  it('rejects an unknown state', () => {
    expect(() => call('calculateTax', 2000, 'TX')).toThrow('We do not ship to TX')
  })
})

describe('calculateShipping', () => {
  it.each([
    ['standard', 2000, 599],
    ['express', 2000, 1499],
    ['standard', 5000, 0],
    ['express', 5000, 1499],
  ])('%s for %i costs %i', (method, amount, shipping) => {
    expect(call('calculateShipping', amount, method)).toBe(shipping)
  })
})

describe('charge', () => {
  const payment = { id: 'o1', amount: 2744, token: 't1' }
  const charge = (post, logger = { warn: jest.fn() }) =>
    checkout.find('charge').provide({ post, logger }).callWith(payment)

  it('posts the payment', async () => {
    const post = jest.fn().mockResolvedValue({ id: 'p1' })
    expect(await charge(post)).toEqual({ id: 'p1' })
    expect(post).toHaveBeenCalledWith('/charges', payment)
  })

  it('retries server errors', async () => {
    const post = jest.fn().mockRejectedValueOnce({ status: 503 }).mockResolvedValue({ id: 'p1' })
    const logger = { warn: jest.fn() }
    expect(await charge(post, logger)).toEqual({ id: 'p1' })
    expect(logger.warn).toHaveBeenCalledWith('Retrying charge', { id: 'o1', attempt: 1 })
  })

  it.each([
    ['gives up after 3 attempts', 503, 3],
    ['does not retry a declined card', 402, 1],
  ])('%s', async (_, status, attempts) => {
    const post = jest.fn().mockRejectedValue({ status })
    await expect(charge(post)).rejects.toEqual({ status })
    expect(post).toHaveBeenCalledTimes(attempts)
  })
})

describe('buildReceipt', () => {
  const order = { items: [mug], discount: 0, total: 2744 }

  it('lists the items and total', () => {
    expect(call('buildReceipt', order)).toBe('2 x Mug at $10.00\nTotal: $27.44')
  })

  it('shows a discount', () => {
    expect(call('buildReceipt', { ...order, discount: 500 })).toContain('Discount: -$5.00')
  })
})

describe('placeOrder', () => {
  let deps

  beforeEach(() => {
    deps = {
      validateCart: jest.fn(),
      findCoupon: jest.fn().mockResolvedValue('coupon'),
      calculateSubtotal: jest.fn().mockReturnValue(2000),
      calculateDiscount: jest.fn().mockReturnValue(500),
      calculateTax: jest.fn().mockReturnValue(109),
      calculateShipping: jest.fn().mockReturnValue(599),
      createId: () => 'o1',
      reserve: jest.fn(),
      release: jest.fn(),
      charge: jest.fn().mockResolvedValue({ id: 'p1' }),
      saveOrder: jest.fn(),
      buildReceipt: jest.fn().mockReturnValue('receipt'),
      sendMail: jest.fn(),
      logger: { warn: jest.fn(), error: jest.fn() },
    }
  })

  const place = (options) =>
    checkout
      .find('placeOrder')
      .provide(deps)
      .callWith({ items: [mug] }, customer, { token: 't1', ...options })

  it('charges, saves and returns the order', async () => {
    const order = await place()
    expect(deps.validateCart).toHaveBeenCalledWith({ items: [mug] })
    expect(deps.calculateSubtotal).toHaveBeenCalledWith([mug])
    expect(deps.calculateTax).toHaveBeenCalledWith(1500, 'CA')
    expect(deps.calculateShipping).toHaveBeenCalledWith(1500, 'standard')
    expect(deps.reserve).toHaveBeenCalledWith('o1', [mug])
    expect(deps.charge).toHaveBeenCalledWith({ id: 'o1', amount: 2208, token: 't1' })
    expect(order).toEqual({
      id: 'o1',
      email: 'a@example.com',
      items: [mug],
      subtotal: 2000,
      discount: 500,
      tax: 109,
      shipping: 599,
      total: 2208,
      paymentId: 'p1',
      status: 'paid',
      createdAt: expect.any(Number),
    })
    expect(deps.saveOrder).toHaveBeenCalledWith(order)
    expect(deps.buildReceipt).toHaveBeenCalledWith(order)
    expect(deps.sendMail).toHaveBeenCalledWith({
      to: 'a@example.com',
      subject: 'Order o1',
      body: 'receipt',
    })
  })

  it('releases the inventory when the payment fails', async () => {
    deps.charge.mockRejectedValue({ status: 402, message: 'declined' })
    await expect(place()).rejects.toMatchObject({ message: 'declined' })
    expect(deps.release).toHaveBeenCalledWith('o1')
    expect(deps.logger.error).toHaveBeenCalledWith('Payment failed', { id: 'o1', reason: 'declined' })
    expect(deps.saveOrder).not.toHaveBeenCalled()
  })

  it('keeps the order when the receipt can not be sent', async () => {
    deps.sendMail.mockRejectedValue(new Error('smtp'))
    await expect(place()).resolves.toMatchObject({ status: 'paid' })
    expect(deps.logger.warn).toHaveBeenCalledWith('Receipt not sent', { id: 'o1' })
  })

  it('looks up and applies the coupon', async () => {
    await place()
    expect(deps.findCoupon).not.toHaveBeenCalled()
    expect(deps.calculateDiscount).toHaveBeenCalledWith(null, 2000)
    await place({ couponCode: 'SAVE' })
    expect(deps.findCoupon).toHaveBeenCalledWith('SAVE')
    expect(deps.calculateDiscount).toHaveBeenCalledWith('coupon', 2000)
  })
})

describe('refundOrder', () => {
  const order = { id: 'o1', status: 'paid', total: 2744, paymentId: 'p1', createdAt: Date.now() }
  let deps

  const refund = (found) => {
    deps = {
      findOrder: jest.fn().mockResolvedValue(found),
      post: jest.fn(),
      updateOrder: jest.fn(),
      logger: { info: jest.fn() },
    }
    return checkout.find('refundOrder').provide(deps).callWith('o1', 'broken')
  }

  it('refunds the payment and updates the order', async () => {
    const result = await refund(order)
    expect(deps.post).toHaveBeenCalledWith('/refunds', { paymentId: 'p1', amount: 2744 })
    expect(deps.updateOrder).toHaveBeenCalledWith('o1', { status: 'refunded', reason: 'broken' })
    expect(result).toEqual({ ...order, status: 'refunded', reason: 'broken' })
  })

  it.each([
    ['a missing order', null, 'Order not found'],
    ['a refunded order', { ...order, status: 'refunded' }, 'Cannot refund a refunded order'],
    ['an old order', { ...order, createdAt: Date.now() - 31 * 24 * 60 * 60 * 1000 }, 'Refund window has closed'],
  ])('rejects %s', async (_, found, message) => {
    await expect(refund(found)).rejects.toThrow(message)
    expect(deps.post).not.toHaveBeenCalled()
  })
})
