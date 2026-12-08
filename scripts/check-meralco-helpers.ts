import {
  assertBalanced,
  generateMeralcoBillNo,
  generateMeralcoPaymentNo,
  getManilaMonthRange,
  roundMoney,
} from '../lib/meralco-billing'

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`MERALCO HELPER CHECK FAILED: ${message}`)
}

check(generateMeralcoBillNo(2026, 12, 7) === 'MER-202612-0007', 'bill number format')
check(
  generateMeralcoPaymentNo(new Date('2026-12-08T00:00:00+08:00'), 3) === 'MERPAY-20261208-0003',
  'payment number format'
)
check(roundMoney(12.345) === 12.35, `money rounding (got ${roundMoney(12.345)})`)
assertBalanced([{ debit: 10, credit: 0 }, { debit: 0, credit: 10 }])
let rejected = false
try {
  assertBalanced([{ debit: 10, credit: 0 }, { debit: 0, credit: 9.99 }])
} catch {
  rejected = true
}
check(rejected, 'unbalanced lines must be rejected')
check(
  getManilaMonthRange(2026, 12).start.toISOString() === '2026-11-30T16:00:00.000Z',
  'Manila month start boundary'
)

console.log('OK: Meralco helpers')
