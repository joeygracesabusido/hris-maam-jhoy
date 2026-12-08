import prisma from './prisma'

export function generateMeralcoBillNo(year: number, month: number, sequence: number): string {
  const period = `${year}${String(month).padStart(2, '0')}`
  return `MER-${period}-${String(sequence).padStart(4, '0')}`
}

export async function getNextMeralcoBillSequence(year: number, month: number): Promise<number> {
  const prefix = `MER-${year}${String(month).padStart(2, '0')}-`
  const lastBill = await prisma.meralcoBill.findFirst({
    where: { billNo: { startsWith: prefix } },
    orderBy: { billNo: 'desc' },
  })

  if (!lastBill) return 1

  const seqStr = lastBill.billNo.split('-').pop() || '0000'
  return parseInt(seqStr, 10) + 1
}

export function generateMeralcoPaymentNo(date: Date, sequence: number): string {
  const manilaDate = new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
  return `MERPAY-${manilaDate.replace(/-/g, '')}-${String(sequence).padStart(4, '0')}`
}

export async function getNextMeralcoPaymentSequence(date: Date): Promise<number> {
  const manilaDate = new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const prefix = `MERPAY-${manilaDate.replace(/-/g, '')}-`
  const lastPayment = await prisma.meralcoPayment.findFirst({
    where: { paymentNo: { startsWith: prefix } },
    orderBy: { paymentNo: 'desc' },
  })

  if (!lastPayment) return 1

  const seqStr = lastPayment.paymentNo.split('-').pop() || '0000'
  return parseInt(seqStr, 10) + 1
}

async function getAccountByCode(code: string, label: string): Promise<string> {
  const account = await prisma.account.findFirst({ where: { code } })
  if (!account) {
    throw new Error(`Required account ${code} (${label}) not found. Run the COA seed first.`)
  }
  return account.id
}

export function getMeralcoExpenseAccount(): Promise<string> {
  return getAccountByCode('5261', 'Electricity Expense')
}

export function getAccountsPayableAccount(): Promise<string> {
  return getAccountByCode('2100', 'Accounts Payable')
}

export function getCashAccount(): Promise<string> {
  return getAccountByCode('1110', 'Cash on Hand')
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function assertBalanced(lines: Array<{ debit: number; credit: number }>): void {
  const debit = lines.reduce((sum, line) => sum + line.debit, 0)
  const credit = lines.reduce((sum, line) => sum + line.credit, 0)
  if (roundMoney(debit) !== roundMoney(credit)) {
    throw new Error(`Unbalanced journal entry: debits ${debit} vs credits ${credit}`)
  }
}

export function getManilaMonthRange(year: number, month: number): { start: Date; end: Date } {
  const pad = (value: number): string => String(value).padStart(2, '0')
  const nextYear = month === 12 ? year + 1 : year
  const nextMonth = month === 12 ? 1 : month + 1
  return {
    start: new Date(`${year}-${pad(month)}-01T00:00:00+08:00`),
    end: new Date(`${nextYear}-${pad(nextMonth)}-01T00:00:00+08:00`),
  }
}
