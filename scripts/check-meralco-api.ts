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
interface PaymentResponse {
  id: string
  paymentNo: string
  amount: number
}
interface ErrorResponse {
  error: string
}

async function cleanupBill(id: string): Promise<void> {
  const bill = await prisma.meralcoBill.findUnique({ where: { id }, include: { payments: true } })
  if (!bill) return
  const entryIds = new Set<string>()
  if (bill.journalEntryId) entryIds.add(bill.journalEntryId)
  for (const payment of bill.payments) if (payment.journalEntryId) entryIds.add(payment.journalEntryId)
  const relatedEntries = await prisma.journalEntry.findMany({
    where: {
      OR: [
        { reference: `MER-VOID-${bill.billNo}` },
        { reference: { startsWith: `MER-BILL-${bill.billNo}` } },
        { description: { contains: bill.billNo } },
      ],
    },
    select: { id: true },
  })
  for (const related of relatedEntries) entryIds.add(related.id)
  for (const entryId of entryIds) {
    await prisma.journalLine.deleteMany({ where: { entryId } })
    await prisma.journalEntry.delete({ where: { id: entryId } })
  }
  await prisma.meralcoPayment.deleteMany({ where: { billId: id } })
  await prisma.meralcoBill.delete({ where: { id } })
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

  const invalidMethod = await call<ErrorResponse>('/api/meralco/payments', 'POST', 'ADMIN', {
    billId: '000000000000000000000000',
    amount: 1,
    paymentDate: '2026-12-08',
    paymentMethod: 'WIRE',
  })
  check(invalidMethod.status === 400, `invalid paymentMethod should be 400, got ${invalidMethod.status}`)

  const stamp = Date.now().toString().slice(-8)
  const accountA = `TEST-MER-A-${stamp}`
  const accountB = `TEST-MER-B-${stamp}`
  const created: string[] = []

  try {
    const billA = await call<BillResponse>('/api/meralco/bills', 'POST', 'ADMIN', {
      accountNo: accountA,
      billingMonth: 11,
      billingYear: 2026,
      totalAmount: 100,
      dueDate: '2026-11-30',
    })
    check(billA.status === 201, `bill A create should be 201, got ${billA.status}: ${JSON.stringify(billA.data)}`)
    created.push(billA.data.bill.id)

    const duplicate = await call<ErrorResponse>('/api/meralco/bills', 'POST', 'ADMIN', {
      accountNo: accountA,
      billingMonth: 11,
      billingYear: 2026,
      totalAmount: 100,
      dueDate: '2026-11-30',
    })
    check(duplicate.status === 409, `duplicate bill should be 409, got ${duplicate.status}`)

    const billNoA = billA.data.bill.billNo
    const accrual = await prisma.journalEntry.findFirst({
      where: { reference: `MER-BILL-${billNoA}` },
      include: { lines: true },
    })
    check(!!accrual, 'accrual journal entry missing')
    check(
      roundMoney(accrual!.lines.reduce((sum, line) => sum + line.debit, 0)) ===
        roundMoney(accrual!.lines.reduce((sum, line) => sum + line.credit, 0)),
      'accrual unbalanced'
    )

    const arbitraryStatus = await call<ErrorResponse>(`/api/meralco/bills/${billA.data.bill.id}`, 'PATCH', 'ADMIN', {
      status: 'PAID',
    })
    check(arbitraryStatus.status === 400, `arbitrary PAID status should be 400, got ${arbitraryStatus.status}`)

    const payment = await call<PaymentResponse>('/api/meralco/payments', 'POST', 'ADMIN', {
      billId: billA.data.bill.id,
      amount: 40,
      paymentDate: '2026-11-15',
      paymentMethod: 'CASH',
    })
    check(
      payment.status === 201,
      `payment should be 201, got ${payment.status}: ${JSON.stringify(payment.data)}`
    )

    const paymentEntry = await prisma.journalEntry.findFirst({
      where: { reference: { startsWith: `MERPAY-${payment.data.paymentNo}` } },
      include: { lines: { include: { account: true } } },
    })
    check(!!paymentEntry, 'payment journal entry missing')
    const apLine = paymentEntry!.lines.find((line) => line.account.code === '2100')
    const cashLine = paymentEntry!.lines.find((line) => line.account.code === '1110')
    check(apLine?.debit === 40 && apLine.credit === 0, 'payment must debit AP 2100')
    check(cashLine?.credit === 40 && cashLine.debit === 0, 'payment must credit cash 1110')

    const voidPartial = await call<ErrorResponse>(`/api/meralco/bills/${billA.data.bill.id}`, 'PATCH', 'ADMIN', {
      status: 'VOID',
    })
    check(voidPartial.status === 400, `void of paid/partial bill should be 400, got ${voidPartial.status}`)

    const deletePayment = await call<unknown>(`/api/meralco/payments/${payment.data.id}`, 'DELETE', 'ADMIN')
    check(deletePayment.status === 200, `payment delete should be 200, got ${deletePayment.status}`)
    const detailA = await call<{ status: string; balance: number; amountPaid: number }>(
      `/api/meralco/bills/${billA.data.bill.id}`,
      'GET',
      'ADMIN'
    )
    check(
      detailA.data.status === 'UNPAID' && detailA.data.amountPaid === 0 && detailA.data.balance === 100,
      `bill after payment delete should be UNPAID/0/100, got ${JSON.stringify(detailA.data)}`
    )

    const voidA = await call<unknown>(`/api/meralco/bills/${billA.data.bill.id}`, 'PATCH', 'ADMIN', { status: 'VOID' })
    check(voidA.status === 200, `void should be 200, got ${voidA.status}`)
    const deleteVoid = await call<ErrorResponse>(`/api/meralco/bills/${billA.data.bill.id}`, 'DELETE', 'ADMIN')
    check(deleteVoid.status === 400, `deleting a void bill should be 400, got ${deleteVoid.status}`)
    const reversalA = await prisma.journalEntry.findFirst({ where: { reference: `MER-VOID-${billNoA}` }, include: { lines: true } })
    check(!!reversalA, 'reversal journal entry missing')
    check(
      roundMoney(reversalA!.lines.reduce((sum, line) => sum + line.debit, 0)) ===
        roundMoney(reversalA!.lines.reduce((sum, line) => sum + line.credit, 0)),
      'reversal unbalanced'
    )
    const originalA = await prisma.journalEntry.findFirst({ where: { reference: `MER-BILL-${billNoA}` } })
    check(originalA?.status === 'POSTED', 'original JE must stay POSTED after void')

    const billB = await call<BillResponse>('/api/meralco/bills', 'POST', 'ADMIN', {
      accountNo: accountB,
      billingMonth: 10,
      billingYear: 2026,
      totalAmount: 50,
      dueDate: '2026-10-31',
    })
    check(billB.status === 201, `bill B create should be 201, got ${billB.status}`)
    created.push(billB.data.bill.id)
    const accrualB = await prisma.journalEntry.findFirst({ where: { reference: `MER-BILL-${billB.data.bill.billNo}` } })
    check(
      accrualB?.date.toISOString() === '2026-09-30T16:00:00.000Z',
      `JE date should fall in billing period, got ${accrualB?.date.toISOString()}`
    )
  } finally {
    for (const id of created) await cleanupBill(id)
  }

  console.log('OK: Meralco API flow')
}

main().catch((error: Error) => {
  console.error(error.message)
  process.exit(1)
})
