import prisma from '@/lib/prisma'
import { computePayroll } from '@/lib/payroll'

async function main() {
  const employee = await prisma.employee.findFirst({
    where: { fullName: { contains: 'SABUSIDO' } },
  })
  if (!employee) { console.log('no employee'); return }
  console.log('Employee:', employee.fullName, '| payType:', employee.payType, '| dailyRate:', employee.dailyRate, '| divisor:', employee.payrollDivisor)

  const startDate = new Date(2026, 10, 16) // Nov 16, 2026
  const endDate = new Date(2026, 10, 30)   // Nov 30, 2026
  const nextDay = new Date(endDate.getTime() + 86400000)

  // Existing Nov records — infer which gov't deduction flags the real run used
  const novPayrolls = await prisma.payroll.findMany({
    where: { employeeId: employee.id, year: 2026, month: 11 },
  })
  console.log('\nExisting Nov 2026 payroll records:', novPayrolls.length)
  for (const p of novPayrolls) {
    console.log(`  ${p.periodStart.toISOString().slice(0, 10)} → ${p.periodEnd.toISOString().slice(0, 10)} | basic=${p.basicSalary} | days=${p.daysWorked}/${p.workDays} | sss=${p.sssEmployee} phil=${p.philhealthEmployee} pagibig=${p.pagibigEmployee} tax=${p.withholdingTax} | gross=${p.grossPay} net=${p.netPay} | ${p.status}`)
  }
  const ref = novPayrolls[0]
  const flags = ref
    ? { sss: ref.sssEmployee > 0, philhealth: ref.philhealthEmployee > 0, pagibig: ref.pagibigEmployee > 0, tax: ref.withholdingTax > 0 }
    : { sss: false, philhealth: false, pagibig: false, tax: false }
  console.log('Inferred deduction flags:', flags, ref ? '(from existing Nov record)' : '(no Nov record — defaults to off)')

  const timeLogs = await prisma.timeLog.findMany({
    where: { employeeId: employee.id, date: { gte: startDate, lt: nextDay } },
    orderBy: { date: 'asc' },
  })
  console.log(`\nTime logs Nov 16-30: ${timeLogs.length}`)
  for (const log of timeLogs) {
    console.log(`  ${new Date(log.date).toISOString().slice(0, 10)} | in=${log.clockIn ? new Date(log.clockIn).toISOString().slice(11, 16) : 'NULL'} out=${log.clockOut ? new Date(log.clockOut).toISOString().slice(11, 16) : 'NULL'} | workHours=${log.workHours} | late=${log.lateMinutes}m undertime=${log.undertimeMinutes}m ot=${log.otHours}h`)
  }

  const leaves = await prisma.leaveRequest.findMany({
    where: { employeeId: employee.id, status: 'APPROVED', startDate: { lte: endDate }, endDate: { gte: startDate } },
  })
  console.log('\nApproved overlapping leaves:', leaves.length, leaves.map((l) => `${l.startDate.toISOString().slice(0, 10)}→${l.endDate.toISOString().slice(0, 10)} (${l.daysCount}d)`))

  const shiftSchedules = await prisma.shiftSchedule.findMany({
    where: { employeeId: employee.id, date: { gte: startDate, lt: nextDay } },
    include: { shift: true },
  })
  console.log('Shift schedules:', shiftSchedules.length, '| off-days:', shiftSchedules.filter((s) => s.shift?.isOff).length)

  const holidays = await prisma.holiday.findMany({
    where: { isActive: true, date: { gte: startDate, lt: nextDay } },
  })
  console.log('Holidays in period:', holidays.length ? holidays.map((h) => `${h.name} (${h.type})`) : 'none')

  // READ-ONLY replica of POST /api/payroll generation (skips the time-log "heal" write step)
  const result = computePayroll({
    employee: { ...employee, payrollDivisor: employee.payrollDivisor || 26 },
    timeLogs: timeLogs.map((log) => ({
      ...log,
      date: new Date(log.date),
      clockIn: log.clockIn ? new Date(log.clockIn) : null,
      clockOut: log.clockOut ? new Date(log.clockOut) : null,
    })),
    leaves: leaves.map((l) => ({ daysCount: l.daysCount })),
    shiftSchedules: shiftSchedules.map((s) => ({ shift: s.shift })),
    holidays,
    period: { startDate, endDate, frequency: 'SEMIMONTHLY' as any },
    deductionsFlags: flags,
    adjustments: { add: 0, deduct: 0 },
  })

  console.log('\n=== COMPUTED Nov 16-30, 2026 (READ-ONLY, nothing saved) ===')
  console.log('daysWorked:', result.daysWorked, '| expectedWorkDays:', result.workDays)
  console.log('baseAmount (basicSalary):', result.basicSalary, '=', result.daysWorked, 'days x', result.dailyRate)
  console.log('otPay:', result.otPay, `(${result.otHours}h)`)
  console.log('holidayPay:', result.holidayPay)
  console.log('grossEarnings:', result.grossEarnings)
  console.log('absenceDeduction+late+undertime (attendanceDeductions):', result.totalDeductions - result.sssEmployee - result.philhealthEmployee - result.pagibigEmployee - result.withholdingTax)
  console.log('lateMinutes total:', result.lateMinutes, '| undertimeMinutes:', result.undertimeMinutes)
  console.log('sssEmployee:', result.sssEmployee, '| philhealthEmployee:', result.philhealthEmployee, '| pagibigEmployee:', result.pagibigEmployee)
  console.log('withholdingTax:', result.withholdingTax)
  console.log('totalDeductions:', result.totalDeductions)
  console.log('netPay:', result.netPay)

  // 13th-month contribution
  const ytd = await prisma.payroll.findMany({ where: { employeeId: employee.id, year: 2026 }, select: { basicSalary: true } })
  const earned = ytd.reduce((s, p) => s + (p.basicSalary ?? 0), 0)
  console.log('\n13th-month if this period were added:')
  console.log('  current basicSalaryEarned (Apr-Nov):', earned)
  console.log('  + Nov 16-30 basicSalary:', result.basicSalary, '=', earned + result.basicSalary)
  console.log('  / 12 =', Math.round(((earned + result.basicSalary) / 12) * 100) / 100)
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())