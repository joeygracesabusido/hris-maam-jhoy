// List collections + validators, count JournalEntry docs
import prisma from '../lib/prisma'

async function main() {
  const coll = await prisma.$runCommandRaw({ listCollections: 1 })
  for (const c of coll?.cursor?.firstBatch ?? []) {
    const v = c?.options?.validator ? JSON.stringify(c.options.validator) : 'none'
    console.log(`collection=${c.name} type=${c.type ?? 'collection'} validationLevel=${c?.options?.validationLevel ?? '-'} validationAction=${c?.options?.validationAction ?? '-'}`)
    if (c?.options?.validator && JSON.stringify(c.options.validator) !== '{}') {
      console.log('  validator:', v.slice(0, 800))
    }
  }

  const jeCount = await prisma.journalEntry.count()
  console.log('JournalEntry docs:', jeCount)
  const jlCount = await prisma.journalLine.count()
  console.log('JournalLine docs:', jlCount)

  const jes = await prisma.journalEntry.findMany({ take: 3, orderBy: { date: 'desc' } })
  for (const je of jes) console.log('recent JE:', je.id, je.reference, je.status)

  await prisma.$disconnect()
}

main()
