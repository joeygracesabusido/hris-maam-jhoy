// What can the current DB user do?
import prisma from '../lib/prisma'

async function main() {
  const status = await prisma.$runCommandRaw({ connectionStatus: 1 })
  const info = status?.authInfo ?? {}
  console.log('authenticatedUser:', info?.authenticatedUser)
  console.log('authenticatedUserRoles:', JSON.stringify(info?.authenticatedUserRoles))
  console.log('authenticatedUserPrivileges:', JSON.stringify(info?.authenticatedUserPrivileges?.slice(0, 50), null, 1))
  await prisma.$disconnect()
}

main()
