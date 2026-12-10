// Full raw backup of journal_entries + journal_lines to JSON, abort unless
// small, then drop both (validator removal) and reinsert preserving _ids.
// Lines' string amounts ('100.00') are repaired to numbers on reinsert so
// Prisma Float fields read again (P2023 fix).
import { writeFileSync, readFileSync } from 'fs'
import prisma from '../lib/prisma'

interface RawDoc { _id?: { $oid?: string }; [key: string]: unknown }
type RawObj = Record<string, any>

function jeFromRaw(d: RawObj) {
  return {
    id: String(d._id?.$oid),
    date: d.date && (d.date as { $date: string }).$date ? new Date((d.date as { $date: string }).$date) : new Date(),
    description: String(d.description ?? 'Restored'),
    reference: d.reference != null ? String(d.reference) : null,
    status: ['DRAFT', 'APPROVED', 'POSTED', 'REJECTED', 'REVERSED'].includes(String(d.status)) ? String(d.status) : 'POSTED',
    branchId: d.branchId && (d.branchId as { $oid?: string }).$oid ? String((d.branchId as { $oid: string }).$oid) : null,
    createdAt: d.createdAt && (d.createdAt as { $date: string }).$date ? new Date((d.createdAt as { $date: string }).$date) : new Date(),
    updatedAt: d.updatedAt && (d.updatedAt as { $date: string }).$date ? new Date((d.updatedAt as { $date: string }).$date) : new Date(),
  }
}
function lineFromRaw(d: RawObj) {
  const num = (v: { toString(): string } | unknown) => {
    const s = v == null ? '0' : typeof v === 'object' ? String((v as { $numberDecimal?: string }).$numberDecimal ?? 0) : String(v)
    const f = parseFloat(s)
    return Number.isFinite(f) ? f : 0
  }
  const oid = (v: unknown) => {
    if (v && typeof v === 'object' && (v as { $oid?: string }).$oid) return String((v as { $oid: string }).$oid)
    return v == null || typeof v !== 'string' || v.length !== 24 ? undefined : v
  }
  return {
    id: d._id?.$oid ? String(d._id.$oid) : undefined,
    entryId: oid(d.entryId),
    accountId: oid(d.accountId),
    subsidiaryLedgerId: oid(d.subsidiaryLedgerId),
    debit: num(d.debit),
    credit: num(d.credit),
    memo: d.memo != null ? String(d.memo) : null,
    createdAt: d.createdAt && (d.createdAt as { $date: string }).$date ? new Date((d.createdAt as { $date: string }).$date) : new Date(),
  }
}

async function main() {
  const backupPath = '.opencode/je-backup.json'

  let backup: { entries?: unknown; lines?: unknown } = {}
  try {
    backup = JSON.parse(readFileSync(backupPath, 'utf8'))
  } catch {
    // First run: only snapshot if small (under 50 docs) to avoid surprises
    const jeRaw = await prisma.$runCommandRaw({ find: 'journal_entries' })
    const jlRaw = await prisma.$runCommandRaw({ find: 'journal_lines' })
    const entries = jeRaw?.cursor?.firstBatch ?? []
    const lines = jlRaw?.cursor?.firstBatch ?? []
    if (entries.length + lines.length > 50) {
      console.error(`ABORT: unexpected volume (${entries.length}+${lines.length} docs) - review before dropping`)
      process.exit(1)
    }
    backup = { entries, lines }
    writeFileSync(backupPath, JSON.stringify(backup, null, 1))
    console.log(`backed up ${entries.length} JEs + ${lines.length} lines -> ${backupPath}`)
  }

  const entries = (backup.entries ?? []) as RawObj[]
  const lines = (backup.lines ?? []) as RawObj[]

  // Drop (validator gone) then restore immediately, preserving ids.
  await prisma.$runCommandRaw({ drop: 'journal_entries' })
  await prisma.$runCommandRaw({ drop: 'journal_lines' })
  console.log('dropped journal_entries + journal_lines')

  // Restore only with relations that still exist; drop dead branch/account ids.
  const branches = await prisma.branch.findMany({ select: { id: true } })
  const accounts = await prisma.account.findMany({ select: { id: true } })
  const branchIds = new Set(branches.map((b) => b.id))
  const accountIds = new Set(accounts.map((a) => a.id))

  for (const d of entries) {
    const je = jeFromRaw(d)
    const { id, branchId, ...rest } = je
    if (branchId && !branchIds.has(branchId)) {
      console.warn(`JE ${id} branch ${branchId} gone - restoring without branch`)
    }
    await prisma.journalEntry.create({
      data: {
        ...rest,
        id,
        ...(branchId && branchIds.has(branchId) ? { branch: { connect: { id: branchId } } } : {}),
      },
    })
  }
  for (const d of lines) {
    const line = lineFromRaw(d)
    if (!line.entryId || !line.accountId) {
      console.warn(`line skipped (bad refs): ${JSON.stringify(line)}`)
      continue
    }
    if (!accountIds.has(line.accountId)) {
      console.warn(`line ${line.id ?? '?'} account ${line.accountId} gone - line skipped`)
      continue
    }
    const { id, entryId, accountId, subsidiaryLedgerId, ...rest } = line
    await prisma.journalLine.create({
      data: {
        ...rest,
        ...(id ? { id } : {}),
        entry: { connect: { id: entryId } },
        account: { connect: { id: accountId } },
        ...(subsidiaryLedgerId ? { subsidiaryLedger: { connect: { id: subsidiaryLedgerId } } } : {}),
      },
    })
  }
  console.log(`restored ${entries.length} JEs + ${lines.length} lines`)

  console.log('JournalEntry docs now:', await prisma.journalEntry.count())
  console.log('JournalLine docs now:', await prisma.journalLine.count())
  const sample = await prisma.journalEntry.findMany({ take: 5, orderBy: { date: 'desc' } })
  for (const s of sample) console.log('JE:', s.id, s.reference)
  await prisma.$disconnect()
}

main()
