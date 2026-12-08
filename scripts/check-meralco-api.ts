const BASE = 'http://localhost:3000'

function headers(role: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Cookie: `isLoggedIn=true; userRole=${role}; userEmail=${role.toLowerCase()}@test.local`,
  }
}

async function call(path: string, method: string, role: string, body?: unknown): Promise<number> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: headers(role),
    body: body ? JSON.stringify(body) : undefined,
  })
  await res.text()
  return res.status
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`MERALCO API CHECK FAILED: ${message}`)
}

async function main(): Promise<void> {
  const adminList = await call('/api/meralco/bills', 'GET', 'ADMIN')
  check(adminList === 200, `ADMIN list should be 200, got ${adminList}`)

  const employeePost = await call('/api/meralco/bills', 'POST', 'EMPLOYEE', {
    accountNo: 'TEST-EMP',
    billingMonth: 12,
    billingYear: 2026,
    totalAmount: 1,
    dueDate: '2026-12-31',
  })
  check(employeePost === 403, `EMPLOYEE POST should be 403, got ${employeePost}`)

  console.log('OK: Meralco API auth')
}

main().catch((error: Error) => {
  console.error(error.message)
  process.exit(1)
})
