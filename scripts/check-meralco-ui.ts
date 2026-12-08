import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (relative: string): string => readFileSync(join(root, relative), 'utf8')

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`MERALCO UI CHECK FAILED: ${message}`)
}

const middleware = read('middleware.ts')
check(middleware.includes("'/meralco',"), 'middleware must restrict /meralco for EMPLOYEE')

const layout = read(join('app', '(dashboard)', 'layout.tsx'))
check(layout.includes("href: '/meralco'"), 'sidebar must link to /meralco')
check(layout.includes("label: 'Meralco Bill'"), 'sidebar must label Meralco Bill')

const page = join(root, 'app', '(dashboard)', 'meralco', 'page.tsx')
check(existsSync(page), 'meralco page must exist')
check(
  read(join('app', '(dashboard)', 'meralco', 'page.tsx')).includes("'use client'"),
  'meralco page must be a client component'
)

async function main(): Promise<void> {
  const adminPage = await fetch('http://localhost:3000/meralco', {
    redirect: 'manual',
    headers: { Cookie: 'isLoggedIn=true; userRole=ADMIN; userEmail=admin@test.local' },
  })
  check(adminPage.status === 200, `ADMIN /meralco should be 200, got ${adminPage.status}`)
  await adminPage.text()

  const employeePage = await fetch('http://localhost:3000/meralco', {
    redirect: 'manual',
    headers: { Cookie: 'isLoggedIn=true; userRole=EMPLOYEE; userEmail=emp@test.local' },
  })
  check(employeePage.status === 307, `EMPLOYEE /meralco should redirect, got ${employeePage.status}`)
  await employeePage.text()

  console.log('OK: Meralco navigation and page')
}

main().catch((error: Error) => {
  console.error(error.message)
  process.exit(1)
})
