// Read-only diagnostic: why does JournalEntry.create fail with Mongo code 121?
import prisma from '../lib/prisma'

async function main() {
  // 1. Collection validator for journalentries
  const coll = await prisma.$runCommandRaw({
    listCollections: 1,
    filter: { name: 'JournalEntry' },
  })
  const entry = coll?.cursor?.firstBatch?.[0]
  console.log('collection:', entry?.name)
  console.log('options.validator:', JSON.stringify(entry?.options?.validator, null, 1))
  console.log('options.validationAction:', entry?.options?.validationAction)

  // 2. A known-good JournalEntry (the one written for the working Oct bill)
  const octBill = await prisma.waterBill.findFirst({ where: { billNo: 'WTR-202610-0002' } })
  console.log('octBill journalEntryId:', octBill?.journalEntryId ?? 'null')
  if (octBill?.journalEntryId) {
    const je = await prisma.journalEntry.findUnique({
      where: { id: octBill.journalEntryId },
      include: { lines: true },
    })
    if (je) console.log('good JE doc keys:', JSON.stringify({ ...je, lines: je.lines.map(l => ({ accountId: l.accountId, debit: l.debit, credit: l.credit })) }, null, 1))
    else console.log('good JE not found (orphaned?)')
  }

  // 3. Today's partially-created bill records (from the failing attempts)
  const todaysBills = await prisma.waterBill.findMany({ where: { billNo: { startsWith: 'WTR-202611' } }, select: { id: true, billNo: true, meterId: true, status: true, journalEntryId: true } })
  for (const b of todaysBills) console.log('Nov bill today:', JSON.stringify(b))

  await prisma.$disconnect()
}

main()
