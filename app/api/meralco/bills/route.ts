import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { hasAdminAccess } from '@/lib/auth-helpers'
import { retryableTransaction } from '@/lib/prisma-transaction'
import {
  assertBalanced,
  generateMeralcoBillNo,
  getAccountsPayableAccount,
  getMeralcoExpenseAccount,
  getManilaMonthRange,
  getNextMeralcoBillSequence,
  roundMoney,
} from '@/lib/meralco-billing'

export async function GET(request: Request) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const month = searchParams.get('month')
    const year = searchParams.get('year')
    const status = searchParams.get('status')
    const accountNo = searchParams.get('accountNo')
    const branchId = searchParams.get('branchId')
    const limit = parseInt(searchParams.get('limit') || '100', 10)

    const where: Record<string, unknown> = {}
    if (month) where.billingMonth = parseInt(month, 10)
    if (year) where.billingYear = parseInt(year, 10)
    if (status) where.status = status
    if (accountNo) where.accountNo = accountNo
    if (branchId && branchId !== 'all') where.branchId = branchId

    const bills = await prisma.meralcoBill.findMany({
      where,
      include: {
        payments: { orderBy: { paymentDate: 'asc' } },
        journalEntry: { include: { lines: true } },
      },
      orderBy: [{ billingYear: 'desc' }, { billingMonth: 'desc' }, { billNo: 'desc' }],
      take: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 100,
    })

    return NextResponse.json(bills)
  } catch (error) {
    console.error('Error fetching Meralco bills:', error)
    return NextResponse.json({ error: 'Failed to fetch Meralco bills' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json()
    const { accountNo, billingMonth, billingYear, kwh, totalAmount, dueDate, statementDate, branchId, notes } = body

    if (
      !accountNo ||
      !billingMonth ||
      !billingYear ||
      !totalAmount ||
      !dueDate ||
      billingMonth < 1 ||
      billingMonth > 12 ||
      billingYear < 2000 ||
      billingYear > 2100 ||
      Number(totalAmount) <= 0
    ) {
      return NextResponse.json(
        { error: 'Account number, billing month/year, amount greater than 0, and due date are required' },
        { status: 400 }
      )
    }

    const due = new Date(dueDate)
    if (Number.isNaN(due.getTime())) {
      return NextResponse.json({ error: 'Invalid due date' }, { status: 400 })
    }
    const statement = statementDate ? new Date(statementDate) : null
    if (statementDate && Number.isNaN(statement!.getTime())) {
      return NextResponse.json({ error: 'Invalid statement date' }, { status: 400 })
    }

    const existing = await prisma.meralcoBill.findFirst({
      where: { accountNo, billingMonth: Number(billingMonth), billingYear: Number(billingYear) },
    })
    if (existing) {
      return NextResponse.json(
        { error: `A bill already exists for ${accountNo} ${billingMonth}/${billingYear}` },
        { status: 409 }
      )
    }

    const amount = roundMoney(Number(totalAmount))
    let expenseId: string
    let apId: string
    try {
      ;[expenseId, apId] = await Promise.all([getMeralcoExpenseAccount(), getAccountsPayableAccount()])
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 400 })
    }

    // Sequence outside the transaction (CUSA 2026-07-13 race condition).
    const sequence = await getNextMeralcoBillSequence(Number(billingYear), Number(billingMonth))
    const billNo = generateMeralcoBillNo(Number(billingYear), Number(billingMonth), sequence)

    const bill = await retryableTransaction(async (tx) => {
      const newBill = await tx.meralcoBill.create({
        data: {
          billNo,
          accountNo,
          billingMonth: Number(billingMonth),
          billingYear: Number(billingYear),
          kwh: Number(kwh) || 0,
          totalAmount: amount,
          balance: amount,
          dueDate: due,
          statementDate: statement,
          status: 'UNPAID',
          notes,
          branchId: branchId && branchId !== 'all' ? branchId : null,
        },
      })

      const lines = [
        { accountId: expenseId, debit: amount, credit: 0, memo: `Meralco bill ${billNo}` },
        { accountId: apId, debit: 0, credit: amount, memo: `Meralco bill ${billNo}` },
      ]
      assertBalanced(lines)

      const entry = await tx.journalEntry.create({
        data: {
          date: statement ?? getManilaMonthRange(Number(billingYear), Number(billingMonth)).start,
          description: `Meralco bill ${billNo} - ${accountNo}`,
          reference: `MER-BILL-${billNo}`,
          status: 'POSTED',
          branchId: newBill.branchId,
          lines: { create: lines },
        },
      })

      await tx.meralcoBill.update({
        where: { id: newBill.id },
        data: { journalEntryId: entry.id },
      })

      return tx.meralcoBill.findUnique({
        where: { id: newBill.id },
        include: { payments: true, journalEntry: { include: { lines: true } } },
      })
    })

    return NextResponse.json({ message: `Created Meralco bill ${billNo}`, bill }, { status: 201 })
  } catch (error) {
    console.error('Error creating Meralco bill:', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Duplicate bill for this account and period' }, { status: 409 })
    }
    return NextResponse.json(
      { error: (error as Error).message || 'Failed to create Meralco bill' },
      { status: 500 }
    )
  }
}
