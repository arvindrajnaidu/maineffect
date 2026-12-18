import { connect } from './db'

export const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY
const RATES = { NY: 0.04, OR: 0 }
const STATUS = { PAID: 'paid', OPEN: 'open' }
const DEFAULT_STATUS = STATUS.OPEN
const db = connect()
const region = process.env.REGION
let count = 0

export const getWeek = () => WEEK
const getRate = (state) => RATES[state]
const addRate = (state, rate) => {
  RATES[state] = rate
  return Object.keys(RATES)
}
const getStatus = () => DEFAULT_STATUS
const getOrders = () => db.orders(STATUS.PAID)
const getRegion = () => region
const getCount = () => count
const shadow = (RATES) => RATES
