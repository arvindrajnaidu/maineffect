// Compares the size of the test files: node benchmarks/tokens/report.js
// Add --mutants to check that the suites catch the same bugs.
const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')
const { encode } = require('gpt-tokenizer/cjs/encoding/o200k_base')

const SUITES = ['jest', 'jestExported', 'maineffect', 'maineffectShared']
const FOCUSED = ['focused/jest', 'focused/jestExported', 'focused/maineffect']

// Pairs of [original, replacement] in checkout.js.
const MUTANTS = [
  ['cart.items.length === 0', 'false'],
  ['item.quantity < 1', 'item.quantity < 0'],
  ['quantity >= BULK_QUANTITY', 'quantity > BULK_QUANTITY'],
  ['line - bulkDiscount', 'line + bulkDiscount'],
  ['coupon.expiresAt < Date.now()', 'coupon.expiresAt > Date.now()'],
  ['subtotal < coupon.minimum', 'subtotal > coupon.minimum'],
  ['coupon.value / 100', 'coupon.value / 10'],
  ['Math.min(coupon.value, subtotal)', 'coupon.value'],
  ['rate === undefined', 'false'],
  ['Math.round(amount * rate)', 'Math.round(amount / rate)'],
  ['amount >= FREE_SHIPPING_FROM', 'amount > FREE_SHIPPING_FROM'],
  ["method === 'standard' && amount", 'amount'],
  ['error.status < 500 ||', ''],
  ['attempt === MAX_ATTEMPTS', 'attempt > MAX_ATTEMPTS'],
  ["logger.warn('Retrying charge', { id: payment.id, attempt })", ''],
  ['order.discount > 0', 'false'],
  ["lines.push(`Total: ${formatMoney(order.total)}`)", ''],
  ['  validateCart(cart)\n', ''],
  ['await findCoupon(couponCode)', 'null'],
  ['calculateTax(subtotal - discount,', 'calculateTax(subtotal,'],
  ['calculateShipping(subtotal - discount,', 'calculateShipping(subtotal,'],
  ['discount + tax + shipping', 'discount + tax'],
  ['await reserve(id, cart.items)', ''],
  ['await release(id)', ''],
  ["logger.error('Payment failed', { id, reason: error.message })", ''],
  ['await saveOrder(order)', ''],
  ['body: buildReceipt(order)', "body: ''"],
  ["logger.warn('Receipt not sent', { id })", 'throw error'],
  ['if (!order) {', 'if (false) {'],
  ["order.status !== 'paid'", 'false'],
  ['> REFUND_WINDOW', '< REFUND_WINDOW'],
  ["await post('/refunds', { paymentId: order.paymentId, amount: order.total })", ''],
  ["await updateOrder(id, { status: 'refunded', reason })", ''],
]

const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8')

const runMutants = () => {
  const source = read('checkout.js')
  const dir = fs.mkdtempSync(path.join(__dirname, '..', 'mutants-'))
  const run = (code) => {
    fs.writeFileSync(path.join(dir, 'checkout.js'), code)
    const args = ['jest', '--no-coverage', '--json', path.basename(dir)]
    const { stdout } = spawnSync('npx', args, { encoding: 'utf8' })
    const results = JSON.parse(stdout).testResults
    return SUITES.map(
      (suite) => results.find(({ name }) => name === path.join(dir, `${suite}.test.js`)).status === 'failed'
    )
  }
  try {
    fs.cpSync(__dirname, dir, { recursive: true })
    if (run(source).includes(true)) {
      throw new Error('The suites have to pass before bugs are added')
    }
    const caught = MUTANTS.map(([from, to]) => {
      if (source.split(from).length !== 2) {
        throw new Error(`Not found exactly once: ${from}`)
      }
      const result = run(source.replace(from, () => to))
      result.forEach((isCaught, i) => !isCaught && console.log(`${SUITES[i]} missed: ${from}`))
      return result
    })
    SUITES.forEach((suite, i) =>
      console.log(`${suite} caught ${caught.filter((c) => c[i]).length} of ${MUTANTS.length} bugs`)
    )
  } finally {
    fs.rmSync(dir, { recursive: true })
  }
}

console.table(
  Object.fromEntries(
    [...SUITES, ...FOCUSED].map((suite) => {
      const source = read(`${suite}.test.js`)
      return [
        suite,
        {
          bytes: Buffer.byteLength(source),
          tokens: encode(source).length,
          lines: source.split('\n').length - 1,
        },
      ]
    })
  )
)
if (process.argv.includes('--mutants')) {
  runMutants()
}
