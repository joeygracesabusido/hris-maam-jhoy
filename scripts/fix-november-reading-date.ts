// Data repair: meter "2A" November reading was saved with readingDate 2026-10-09
// (same user session/batch as meter "1"'s Nov-9 reading), so bill generation for
// 11/2026 skips it. Move it to 2026-11-09 to match the batch. Fully reversible:
// set readingDate back to 2026-10-09T00:00:00Z.
import prisma from '../lib/prisma'

async function main() {
  const id = '6af2ba5bccec981559c1d23f'
  const before = await prisma.waterMeterReading.findUnique({ where: { id } })
  console.log('before:', before?.readingDate.toISOString(), 'prev', before?.previousReading, 'curr', before?.currentReading)
  if (before?.readingDate.toISOString() !== '2026-10-09T00:00:00.000Z') {
    console.error('Unexpected current date - aborting')
    process.exit(1)
  }
  const after = await prisma.waterMeterReading.update({
    where: { id },
    data: { readingDate: new Date(Date.UTC(2026, 10, 9)) },
  })
  console.log('after:', after.readingDate.toISOString())
  await prisma.$disconnect()
}

main()
