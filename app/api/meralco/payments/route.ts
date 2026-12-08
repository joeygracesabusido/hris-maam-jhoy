import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { hasAdminAccess } from '@/lib/auth-helpers'
import { retryableTransaction } from '@/lib/prisma-transaction'
import {
  assertBalanced,
  generateMeralcoPaymentNo,
  getAccountsPayableAccount,
  getCashAccount,
  getNextMeralcoPaymentSequence,
  roundMoney,
} from '@/lib/meralco-billing'

export async function GET(request: Request) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const billId = searchParams.get('billId')
    const paymentMethod = searchParams.get('paymentMethod')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    const where: Record<string, unknown> = {}
    if (billId) where.billId = billId
    if (paymentMethod) where.paymentMethod = paymentMethod
    if (startDate || endDate) {
      const dateFilter: Record<string, Date> = {}
      if (startDate) dateFilter.gte = new Date(startDate)
      if (endDate) dateFilter.lte = new Date(endDate)
      where.paymentDate = dateFilter
    }

    const payments = await prisma.meralcoPayment.findMany({
      where,
      include: { bill: { select: { billNo: true, accountNo: true } } },
      orderBy: { paymentDate: 'desc' },
    })
    return NextResponse.json(payments)
  } catch (error) {
    console.error('Error fetching Meralco payments:', error)
    return NextResponse.json({ error: 'Failed to fetch Meralco payments' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await request.json()
    const { billId, amount, paymentDate, paymentMethod, referenceNo, notes } = body

    if (!billId || !amount || !paymentDate || Number(amount) <= 0) {
      return NextResponse.json(
        { error: 'Bill ID, amount greater than 0, and payment date are required' },
        { status: 400 }
      )
    }
    const paidAt = new Date(paymentDate)
    if (Number.isNaN(paidAt.getTime())) {
      return NextResponse.json({ error: 'Invalid payment date' }, { status: 400 })
    }

    const bill = await prisma.meralcoBill.findUnique({ where: { id: billId } })
    if (!bill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
    }
    if (bill.status === 'VOID' || bill.status === 'PAID') {
      return NextResponse.json({ error: 'Bill is void or already fully paid' }, { status: 400 })
    }

    const paymentAmount = Math.min(roundMoney(Number(amount)), bill.balance)
    let cashId: string
    let apId: string
    try {
      ;[cashId, apId] = await Promise.all([getCashAccount(), getAccountsPayableAccount()])
    } catch (error) {
      return NextResponse.json({ error: (error as Error).message }, { status: 400 })
    }

    const sequence = await getNextMeralcoPaymentSequence(paidAt)
    const paymentNo = generateMeralcoPaymentNo(paidAt, sequence)

    const payment = await retryableTransaction(async (tx) => {
      const newPayment = await tx.meralcoPayment.create({
        data: {
          billId,
          paymentNo,
          amount: paymentAmount,
          paymentDate: paidAt,
          paymentMethod: paymentMethod || 'CASH',
          referenceNo,
          notes,
        },
      })

      // Settling a liability: debit AP, credit cash (see app/api/accounting/payments).
      const lines = [
        { accountId: apId, debit: paymentAmount, credit: 0, memo: `Meralco payment ${bill.billNo}` },
        { accountId: cashId, debit: 0, credit: paymentAmount, memo: `Meralco payment ${bill.billNo}` },
      ]
      assertBalanced(lines)

      const entry = await tx.journalEntry.create({
        data: {
          date: paidAt,
          description: `Meralco payment - ${bill.billNo}`,
          reference: `MERPAY-${paymentNo}`,
          status: 'POSTED',
          branchId: bill.branchId,
          lines: { create: lines },
        },
      })

      const amountPaid = roundMoney(bill.amountPaid + paymentAmount)
      const balance = roundMoney(bill.totalAmount - amountPaid)
      await tx.meralcoBill.update({
        where: { id: billId },
        data: {
          amountPaid,
          balance,
          status: balance <= 0 ? 'PAID' : 'PARTIAL',
        },
      })

      return tx.meralcoPayment.update({
        where: { id: newPayment.id },
        data: { journalEntryId: entry.id },
      })
    })

    return NextResponse.json(payment, { status: 201 })
  } catch (error) {
    console.error('Error recording Meralco payment:', error)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Duplicate payment number' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Failed to record Meralco payment' }, { status: 500 })
  }
}
