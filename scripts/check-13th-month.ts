import prisma from '@/lib/prisma'

async function main() {
  let employees = await prisma.employee.findMany({
    where: { fullName: { contains: 'SABUSIDO' } },
    select: { id: true, fullName: true, employeeNumber: true, payType: true, dailyRate: true, basicSalary: true, payrollDivisor: true, isActive: true },
  })
  if (employees.length === 0) {
    const all = await prisma.employee.findMany({ select: { id: true, fullName: true } })
    employees = all.filter((e) => e.fullName.toUpperCase().includes('SABUSIDO'))
  }
  console.log('Matched employees:', employees)
  if (employees.length === 0) return

  const employee = employees[0]

  const payrolls = await prisma.payroll.findMany({
    where: { employeeId: employee.id, year: 2026 },
    select: { month: true, basicSalary: true, lateDeduction: true, daysWorked: true, workDays: true, dailyRate: true, lateMinutes: true, grossPay: true, netPay: true, status: true, periodStart: true, periodEnd: true },
    orderBy: { periodStart: 'asc' },
  })
  console.log(`\n2026 payroll records: ${payrolls.length}`)
  for (const p of payrolls) {
    console.log(`  M${String(p.month).padStart(2)} | ${p.periodStart.toISOString().slice(0, 10)} → ${p.periodEnd.toISOString().slice(0, 10)} | basic=${p.basicSalary} | days=${p.daysWorked}/${p.workDays} | lates=${p.lateMinutes}m | gross=${p.grossPay} | net=${p.netPay} | ${p.status}`)
  }

  // Mirrors GET /api/payroll/13th-month (late = unpaid time → earned base = basicSalary − lateDeduction)
  const monthlyByMonth = new Map<number, number>()
  for (const p of payrolls) {
    const earned = (p.basicSalary ?? 0) - (p.lateDeduction ?? 0)
    monthlyByMonth.set(p.month, (monthlyByMonth.get(p.month) ?? 0) + earned)
  }
  const monthly = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, basicSalary: monthlyByMonth.get(i + 1) ?? 0 }))
  const basicSalaryEarned = monthly.reduce((s, m) => s + m.basicSalary, 0)
  const oldBase = payrolls.reduce((s, p) => s + (p.basicSalary ?? 0), 0)
  const totalLate = payrolls.reduce((s, p) => s + (p.lateDeduction ?? 0), 0)
  const monthsEarned = monthly.filter((m) => m.basicSalary > 0).length
  const thirteenth = Math.round((basicSalaryEarned / 12) * 100) / 100
  const oldThirteenth = Math.round((oldBase / 12) * 100) / 100
  console.log('\nMonthly earned base:', monthly.map((m) => `M${m.month}=${m.basicSalary}`).join('  '))
  console.log('basicSalaryEarned =', basicSalaryEarned, `(old gross base ${oldBase} − total late ${totalLate})`)
  console.log('monthsEarned =', monthsEarned)
  console.log(`13th-month (NEW) = ${basicSalaryEarned} / 12 = ${thirteenth}`)
  console.log(`13th-month (OLD formula) = ${oldBase} / 12 = ${oldThirteenth}`)

  const dec = payrolls.filter((p) => p.month === 12)
  console.log('\nDecember 2026 records:', dec.length === 0 ? 'NONE — December payroll not generated yet' : dec)
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())