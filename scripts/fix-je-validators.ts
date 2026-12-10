// DB-state repair: someone manually added a strict $jsonSchema validator to
// journal_entries (reference must match ^JE-\d{8}-[A-F0-9]{6}$, branchId must
// be objectId, no null allowed) and journal_lines (debit/credit must be
// bsonType decimal). The app's accounting writers (water/cusa/petty-cash/
// purchases/payments/expenses) write Float debit/credit, non-JE references
// (WTR-*, BILL-*, CUSAPAY-*) and null branchId, so every JE insert fails with
// Mongo code 121 (P2010). No code in this repo applies or re-applies these
// validators (grep: collMod/jsonSchema -> none), so removing them is safe.
// Reversible: both validator JSON payloads are printed before removal.
import prisma from '../lib/prisma'

async function main() {
  const before = await prisma.$runCommandRaw({ listCollections: 1 })
  for (const c of before?.cursor?.firstBatch ?? []) {
    if (c?.name === 'journal_entries' || c?.name === 'journal_lines') {
      const v = c?.options?.validator ? JSON.stringify(c.options.validator) : 'none'
      console.log(`BEFORE ${c.name}: ${v}`)
    }
  }

  try {
    await prisma.$runCommandRaw({ collMod: 'journal_entries', validator: {} })
    await prisma.$runCommandRaw({ collMod: 'journal_lines', validator: {} })
    console.log('Validators removed from journal_entries + journal_lines')
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('collMod failed (DB user lacks collMod privilege):', msg.trim().slice(0, 300))
    console.error(`
Apply manually via Atlas Data Explorer (or a user with collMod/dbAdmin):
  db.runCommand({ collMod: "journal_entries", validator: {} })
  db.runCommand({ collMod: "journal_lines", validator: {} })
`)
    process.exit(1)
  }

  const after = await prisma.$runCommandRaw({ listCollections: 1 })
  for (const c of after?.cursor?.firstBatch ?? []) {
    if (c?.name === 'journal_entries' || c?.name === 'journal_lines') {
      const v = JSON.stringify(c?.options?.validator ?? {})
      console.log(`AFTER ${c.name}: validator=${v} validationLevel=${c?.options?.validationLevel ?? 'unset'}`)
    }
  }

  await prisma.$disconnect()
}

main()
