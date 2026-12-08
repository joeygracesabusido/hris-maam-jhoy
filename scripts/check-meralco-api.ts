import prisma from '../lib/prisma'
import { roundMoney } from '../lib/meralco-billing'

const BASE = 'http://localhost:3000'

function headers(role: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Cookie: `isLoggedIn=true; userRole=${role}; userEmail=${role.toLowerCase()}@test.local`,
  }
}

async function call<T = unknown>(path: string, method: string, role: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: headers(role),
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = (await res.json().catch(() => null)) as T
  return { status: res.status, data }
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`MERALCO API CHECK FAILED: ${message}`)
}

interface BillResponse {
  bill: { id: string; billNo: string; totalAmount: number; balance: number; status: string }
}

interface ErrorResponse {
  error: string
}

async function main(): Promise<void> {
  const adminList = await call<unknown[]>('/api/meralco/bills', 'GET', 'ADMIN')
  check(adminList.status === 200, `ADMIN list should be 200, got ${adminList.status}`)

  const employeePost = await call<ErrorResponse>('/api/meralco/bills', 'POST', 'EMPLOYEE', {
    accountNo: 'TEST-EMP',
    billingMonth: 12,
    billingYear: 2026,
    totalAmount: 1,
    dueDate: '2026-12-31',
  })
  check(employeePost.status === 403, `EMPLOYEE POST bill should be 403, got ${employeePost.status}`)

  const adminPayments = await call<unknown[]>('/api/meralco/payments', 'GET', 'ADMIN')
  check(adminPayments.status === 200, `ADMIN payment list should be 200, got ${adminPayments.status}`)

  const employeePayment = await call<ErrorResponse>('/api/meralco/payments', 'POST', 'EMPLOYEE', {
    billId: '000000000000000000000000',
    amount: 1,
    paymentDate: '2026-12-08',
  })
  check(employeePayment.status === 403, `EMPLOYEE POST payment should be 403, got ${employeePayment.status}`)

  const stamp = Date.now().toString().slice(-8)
  const accountA = `TEST-MER-A-${stamp}`
  const accountB = `TEST-MER-B-${stamp}`
  const base = { billingMonth: 11, billingYear: 2026, totalAmount: 100, dueDate: '2026-11-30' }
  const createdA: string[] = []
  const createdB: string[] = []

  try {
    const billA = await call<BillResponse>('/api/meralco/bills', 'POST', 'ADMIN', { accountNo: accountA, ...base })
    check(billA.status === 201, `bill A create should be 201, got ${billA.status}: ${JSON.stringify(billA.data)}`)
    createdA.push(billA.data.bill.id)

    const duplicate = await call<ErrorResponse>('/api/meralco/bills', 'POST', 'ADMIN', { accountNo: accountA, ...base })
    check(duplicate.status === 409, `duplicate bill should be 409, got ${duplicate.status}`)

    const billB = await call<BillResponse>('/api/meralco/bills', 'POST', 'ADMIN', { accountNo: accountB, ...base })
    check(billB.status === 201, `bill B create should be 201, got ${billB.status}`)
    createdB.push(billB.data.bill.id)

    const billNoA = billA.data.bill.billNo
    const accrual = await prisma.journalEntry.findFirst({
      where: { reference: `MER-BILL-${billNoA}` },
      include: { lines: true },
    })
    check(!!accrual, 'accrual journal entry missing')
    const debit = accrual!.lines.reduce((sum, line) => sum + line.debit, 0)
    const credit = accrual!.lines.reduce((sum, line) => sum + line.credit, 0)
    check(roundMoney(debit) === roundMoney(credit), `accrual unbalanced ${debit}/${credit}`)

    const payment = await call<unknown>('/api/meralco/payments', 'POST', 'ADMIN', {
      billId: billA.data.bill.id,
      amount: 40,
      paymentDate: '2026-11-15',
      paymentMethod: 'CASH',
    })
    check(payment.status === 201, `payment should be 201, got ${payment.status}`)

    const detailA = await call<{ id: string; status: string }>(`/api/meralco/bills/${billA.data.bill.id}`, 'GET', 'ADMIN')
    check(detailA.status === 200, `bill detail should be 200, got ${detailA.status}`)
    check(detailA.data.status === 'PARTIAL', 'partially paid bill should be PARTIAL')

    const voidResult = await call<unknown>(`/api/meralco/bills/${billB.data.bill.id}`, 'PATCH', 'ADMIN', { status: 'VOID' })
    check(voidResult.status === 200, `void should be 200, got ${voidResult.status}`)
    const reversal = await prisma.journalEntry.findFirst({ where: { reference: `MER-VOID-${billB.data.bill.billNo}` }, include: { lines: true } })
    check(!!reversal, 'reversal journal entry missing')
    check(
      roundMoney(reversal!.lines.reduce((sum, line) => sum + line.debit, 0)) ===
        roundMoney(reversal!.lines.reduce((sum, line) => sum + line.credit, 0)),
      'reversal unbalanced'
    )
    const original = await prisma.journalEntry.findFirst({ where: { reference: `MER-BILL-${billB.data.bill.billNo}` } })
    check(original?.status === 'POSTED', 'original JE must stay POSTED after void')
  } finally {
    for (const id of createdA) await call(`/api/meralco/bills/${id}`, 'DELETE', 'ADMIN')
    for (const id of createdB) await call(`/api/meralco/bills/${id}`, 'DELETE', 'ADMIN')
  }

  console.log('OK: Meralco API flow')
}

main().catch((error: Error) => {
  console.error(error.message)
  process.exit(1)
})

