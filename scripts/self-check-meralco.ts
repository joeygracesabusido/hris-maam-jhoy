import prisma from '../lib/prisma'
import { roundMoney } from '../lib/meralco-billing'

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`MERALCO CHECK FAILED: ${message}`)
}

async function main(): Promise<void> {
  const bills = await prisma.meralcoBill.findMany({
    include: { journalEntry: { include: { lines: true } } },
  })

  const billNumbers = bills.map((bill) => bill.billNo)
  check(new Set(billNumbers).size === billNumbers.length, 'duplicate billNo')

  for (const bill of bills) {
    const lines = bill.journalEntry?.lines ?? []
    check(lines.length >= 2, `bill ${bill.billNo} has fewer than 2 journal lines`)
    const debit = lines.reduce((sum, line) => sum + line.debit, 0)
    const credit = lines.reduce((sum, line) => sum + line.credit, 0)
    check(roundMoney(debit) === roundMoney(credit), `bill ${bill.billNo} unbalanced ${debit}/${credit}`)
    check(
      bill.journalEntry?.branchId === bill.branchId,
      `branch mismatch between bill and journal entry on ${bill.billNo}`
    )
  }

  const [entries, lines] = await Promise.all([
    prisma.journalEntry.findMany({ select: { id: true } }),
    prisma.journalLine.findMany({ select: { entryId: true } }),
  ])
  const entryIds = new Set(entries.map((entry) => entry.id))
  const orphans = lines.filter((line) => !entryIds.has(line.entryId))
  check(orphans.length === 0, `${orphans.length} orphaned journal lines`)

  const [payments, postedMeralcoEntries] = await Promise.all([
    prisma.meralcoPayment.findMany({ select: { journalEntryId: true } }),
    prisma.journalEntry.findMany({
      where: {
        status: 'POSTED',
        OR: [
          { reference: { startsWith: 'MER-BILL-' } },
          { reference: { startsWith: 'MERPAY-' } },
        ],
      },
      select: { id: true, reference: true },
    }),
  ])
  const referenced = new Set<string>([
    ...bills.map((bill) => bill.journalEntryId).filter((id): id is string => !!id),
    ...payments.map((payment) => payment.journalEntryId).filter((id): id is string => !!id),
  ])
  const stranded = postedMeralcoEntries.filter((entry) => !referenced.has(entry.id))
  check(stranded.length === 0, `${stranded.length} POSTED Meralco entries without a bill/payment`)

  console.log(`OK: ${bills.length} Meralco bills balanced, no duplicates/orphans/branch leaks`)
}

main().catch((error: Error) => {
  console.error(error.message)
  process.exit(1)
})
