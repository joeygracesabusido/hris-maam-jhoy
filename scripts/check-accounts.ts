import prisma from '../lib/prisma'

async function main() {
  const a = await prisma.account.findMany({ select: { id: true, code: true, name: true }, orderBy: { code: 'asc' } })
  console.log('accounts:', a.length)
  for (const x of a.slice(0, 30)) console.log(x.id, x.code, x.name)
  await prisma.$disconnect()
}

main()
