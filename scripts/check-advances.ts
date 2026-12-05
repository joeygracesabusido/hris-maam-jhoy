import prisma from '@/lib/prisma'

async function main() {
  const employee = await prisma.employee.findFirst({ where: { fullName: { contains: 'SABUSIDO' } } })
  if (!employee) { console.log('no employee'); return }

  const advances = await prisma.advance.findMany({
    where: { employeeId: employee.id },
    orderBy: { date: 'desc' },
  })
  console.log(`Advances for ${employee.fullName}: ${advances.length}`)
  for (const a of advances) {
    console.log(`  ${a.date?.toISOString?.().slice(0, 10) ?? a.date} | ${a.type} | amount=${(a as any).amount ?? (a as any).advanceAmount} | deductionAmount=${a.deductionAmount} | remainingBalance=${a.remainingBalance} | status=${a.status}`)
  }

  const payments = await prisma.advancePayment.findMany({
    where: { advance: { employeeId: employee.id } },
    orderBy: { paymentDate: 'desc' },
  })
  console.log(`\nAdvance payments (payroll deductions): ${payments.length}`)
  for (const p of payments) {
    console.log(`  ${p.date.toISOString().slice(0, 10)} | amount=${p.amount} | balanceAfter=${p.balanceAfter} | notes=${p.notes}`)
  }
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())