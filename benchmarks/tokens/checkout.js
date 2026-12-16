import { findCoupon, findOrder, saveOrder, updateOrder } from './db'
import { post } from './http'
import { createId } from './ids'
import { release, reserve } from './inventory'
import logger from './logger'
import { sendMail } from './mailer'

// All amounts are in cents.
const TAX_RATES = { CA: 0.0725, NY: 0.04, OR: 0 }
const SHIPPING_RATES = { standard: 599, express: 1499 }
const FREE_SHIPPING_FROM = 5000
const BULK_QUANTITY = 10
const BULK_DISCOUNT = 0.1
const MAX_ATTEMPTS = 3
const REFUND_WINDOW = 30 * 24 * 60 * 60 * 1000

const validateCart = (cart) => {
  if (!cart.items || cart.items.length === 0) {
    throw new Error('Cart is empty')
  }
  for (const item of cart.items) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new Error(`Invalid quantity for ${item.name}`)
    }
  }
}

const calculateSubtotal = (items) =>
  items.reduce((sum, { price, quantity }) => {
    const line = price * quantity
    const bulkDiscount = quantity >= BULK_QUANTITY ? line * BULK_DISCOUNT : 0
    return sum + Math.round(line - bulkDiscount)
  }, 0)

const calculateDiscount = (coupon, subtotal) => {
  if (!coupon) {
    return 0
  }
  if (coupon.expiresAt && coupon.expiresAt < Date.now()) {
    return 0
  }
  if (coupon.minimum && subtotal < coupon.minimum) {
    return 0
  }
  if (coupon.type === 'percent') {
    return Math.round(subtotal * (coupon.value / 100))
  }
  return Math.min(coupon.value, subtotal)
}

const calculateTax = (amount, state) => {
  const rate = TAX_RATES[state]
  if (rate === undefined) {
    throw new Error(`We do not ship to ${state}`)
  }
  return Math.round(amount * rate)
}

const calculateShipping = (amount, method) => {
  if (method === 'standard' && amount >= FREE_SHIPPING_FROM) {
    return 0
  }
  return SHIPPING_RATES[method]
}

const charge = async (payment) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await post('/charges', payment)
    } catch (error) {
      if (error.status < 500 || attempt === MAX_ATTEMPTS) {
        throw error
      }
      logger.warn('Retrying charge', { id: payment.id, attempt })
    }
  }
}

const formatMoney = (cents) => `$${(cents / 100).toFixed(2)}`

const buildReceipt = (order) => {
  const lines = order.items.map(
    ({ name, quantity, price }) => `${quantity} x ${name} at ${formatMoney(price)}`
  )
  if (order.discount > 0) {
    lines.push(`Discount: -${formatMoney(order.discount)}`)
  }
  lines.push(`Total: ${formatMoney(order.total)}`)
  return lines.join('\n')
}

export const placeOrder = async (cart, customer, { couponCode, method = 'standard', token }) => {
  validateCart(cart)

  const coupon = couponCode ? await findCoupon(couponCode) : null
  const subtotal = calculateSubtotal(cart.items)
  const discount = calculateDiscount(coupon, subtotal)
  const tax = calculateTax(subtotal - discount, customer.state)
  const shipping = calculateShipping(subtotal - discount, method)
  const total = subtotal - discount + tax + shipping

  const id = createId()
  await reserve(id, cart.items)

  let payment
  try {
    payment = await charge({ id, amount: total, token })
  } catch (error) {
    await release(id)
    logger.error('Payment failed', { id, reason: error.message })
    throw error
  }

  const order = {
    id,
    email: customer.email,
    items: cart.items,
    subtotal,
    discount,
    tax,
    shipping,
    total,
    paymentId: payment.id,
    status: 'paid',
    createdAt: Date.now(),
  }
  await saveOrder(order)

  try {
    await sendMail({ to: order.email, subject: `Order ${id}`, body: buildReceipt(order) })
  } catch (error) {
    logger.warn('Receipt not sent', { id })
  }
  return order
}

export const refundOrder = async (id, reason) => {
  const order = await findOrder(id)
  if (!order) {
    throw new Error('Order not found')
  }
  if (order.status !== 'paid') {
    throw new Error(`Cannot refund a ${order.status} order`)
  }
  if (Date.now() - order.createdAt > REFUND_WINDOW) {
    throw new Error('Refund window has closed')
  }
  await post('/refunds', { paymentId: order.paymentId, amount: order.total })
  await updateOrder(id, { status: 'refunded', reason })
  logger.info('Order refunded', { id, reason })
  return { ...order, status: 'refunded', reason }
}

// Only used by jestExported.test.js
export const internals = {
  validateCart,
  calculateSubtotal,
  calculateDiscount,
  calculateTax,
  calculateShipping,
  charge,
  buildReceipt,
}
