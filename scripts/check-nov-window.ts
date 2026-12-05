import prisma from '@/lib/prisma'

async function main() {
  const employee = await prisma.employee.findFirst({ where: { fullName: { contains: 'SABUSIDO' } } })
  if (!employee) { console.log('no employee'); return }

  const start = new Date(2026, 10, 1)
  const end = new Date(2026, 10, 30)
  const nextDay = new Date(end.getTime() + 86400000)

  const logs = await prisma.timeLog.findMany({
    where: { employeeId: employee.id, date: { gte: start, lt: nextDay } },
    orderBy: { date: 'asc' },
  })
  console.log(`All Nov 2026 time logs: ${logs.length}`)
  for (const log of logs) {
    const d = new Date(log.date).toISOString().slice(0, 10)
    console.log(`  ${d} | in=${log.clockIn ? new Date(log.clockIn).toISOString().slice(11, 16) : 'NULL'} out=${log.clockOut ? new Date(log.clockOut).toISOString().slice(11, 16) : 'NULL'} | late=${log.lateMinutes}m`)
  }

  const inWindow = (d: Date, s: Date, e: Date) => d >= s && d <= e
  const nov15_29 = logs.filter((l) => inWindow(new Date(l.date), new Date(2026, 10, 15), new Date(2026, 10, 29)))
  const nov16_30 = logs.filter((l) => inWindow(new Date(l.date), new Date(2026, 10, 16), new Date(2026, 10, 30)))
  console.log(`\nLogs in Nov 15-29 window: ${nov15_29.length} -> ${nov15_29.map((l) => new Date(l.date).toISOString().slice(8, 10)).join(',')}`)
  console.log(`Logs in Nov 16-30 window: ${nov16_30.length} -> ${nov16_30.map((l) => new Date(l.date).toISOString().slice(8, 10)).join(',')}`)

  const existing = await prisma.payroll.findMany({
    where: { employeeId: employee.id, month: 11, year: 2026 },
    select: { periodStart: true, periodEnd: true, daysWorked: true, basicSalary: true, grossPay: true, netPay: true, status: true },
  })
  console.log('\nExisting Nov payroll records:')
  for (const p of existing) {
    console.log(`  ${p.periodStart.toISOString().slice(0, 10)} -> ${p.periodEnd.toISOString().slice(0, 10)} | days=${p.daysWorked} | basic=${p.basicSalary} | gross=${p.grossPay} | net=${p.netPay} | ${p.status}`)
  }
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
