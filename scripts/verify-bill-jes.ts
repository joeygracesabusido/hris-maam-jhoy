import prisma from '../lib/prisma'

async function main() {
  for (const id of ['6af2cb9ddbbc128001e30c89', '6af2cb9edbbc128001e30c8d']) {
    const je = await prisma.journalEntry.findUnique({
      where: { id },
      include: { lines: { include: { account: { select: { code: true, name: true } } } } },
    })
    if (!je) { console.log('MISSING JE', id); continue }
    const deb = je.lines.reduce((s, l) => s + l.debit, 0)
    const cre = je.lines.reduce((s, l) => s + l.credit, 0)
    console.log(`${je.reference} | ${je.description} | ${je.status} | D=${deb} C=${cre} | lines:${je.lines.length}`)
    for (const l of je.lines) console.log(`  ${l.account.code} ${l.account.name} D${l.debit} C${l.credit}`)
  }
  const bills = await prisma.waterBill.count({ where: { billingMonth: 11, billingYear: 2026 } })
  console.log('Nov bills:', bills)
  await prisma.$disconnect()
}

main()
