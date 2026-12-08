import * as meralcoHooks from '../hooks/use-meralco'
import { queryKeys } from '../lib/query-keys'

const hooks = meralcoHooks as unknown as Record<string, unknown>
const expectedHooks = [
  'useMeralcoBills',
  'useMeralcoBill',
  'useCreateMeralcoBill',
  'useUpdateMeralcoBill',
  'useDeleteMeralcoBill',
  'useMeralcoPayments',
  'useCreateMeralcoPayment',
  'useDeleteMeralcoPayment',
]

for (const name of expectedHooks) {
  if (typeof hooks[name] !== 'function') throw new Error(`Missing hook: ${name}`)
}

const billsKey = queryKeys.meralco.bills.list({ status: 'UNPAID' })
if (JSON.stringify(billsKey) !== JSON.stringify(['meralco', 'bills', 'list', { status: 'UNPAID' }])) {
  throw new Error(`Unexpected bills query key: ${JSON.stringify(billsKey)}`)
}

console.log('OK: Meralco hooks and query keys')
