// Read-only diagnostic: why does bill generation skip every meter?
import prisma from '../lib/prisma'

async function main() {
  const months = [
    { y: 2026, m: 11 },
    { y: 2026, m: 10 },
  ]
  const meters = await prisma.waterMeter.findMany({ include: { tenant: true } })
  console.log(`meters total: ${meters.length}`)
  for (const meter of meters) {
    console.log(
      `- meter ${meter.id} meterNo=${meter.meterNo} status=${meter.status} tenantId=${meter.tenantId ?? 'NONE'} tenantName=${meter.tenant?.fullName ?? '-'} branchId=${meter.branchId ?? 'null'}`
    )
  }

  const bills = await prisma.waterBill.findMany({ select: { id: true, billNo: true, meterId: true, billingMonth: true, billingYear: true, status: true } })
  console.log(`bills total: ${bills.length}`)
  for (const b of bills) console.log(`- bill ${b.billNo} meter=${b.meterId} ${b.billingMonth}/${b.billingYear} status=${b.status}`)

  const readings = await prisma.waterMeterReading.findMany({ select: { id: true, meterId: true, readingDate: true, previousReading: true, currentReading: true, consumption: true } })
  console.log(`readings total: ${readings.length}`)
  for (const r of readings) console.log(`- reading ${r.id} meter=${r.meterId} date=${r.readingDate.toISOString()} prev=${r.previousReading} curr=${r.currentReading} cons=${r.consumption}`)

  for (const { y, m } of months) {
    const start = new Date(y, m - 1, 1)
    const end = new Date(y, m, 0, 23, 59, 59)
    const inWindow = readings.filter(r => r.readingDate >= start && r.readingDate <= end)
    console.log(`window ${y}-${m}: readings in window = ${inWindow.length} (start=${start.toISOString()} end=${end.toISOString()})`)
  }

  const rates = await prisma.waterRate.findMany()
  console.log(`rates total: ${rates.length}`)
  for (const r of rates) console.log(`- rate ${r.id} name=${r.name} type=${r.rateType} isActive=${r.isActive}`)

  await prisma.$disconnect()
}

main()
