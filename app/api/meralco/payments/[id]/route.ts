import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import prisma from '@/lib/prisma'
import { hasAdminAccess } from '@/lib/auth-helpers'
import { retryableTransaction } from '@/lib/prisma-transaction'
import { roundMoney } from '@/lib/meralco-billing'

interface RouteContext {
  params: { id: string }
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const payment = await prisma.meralcoPayment.findUnique({
      where: { id: params.id },
      include: { bill: true, journalEntry: { include: { lines: true } } },
    })
    if (!payment) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 })
    }
    return NextResponse.json(payment)
  } catch (error) {
    console.error('Error fetching Meralco payment:', error)
    return NextResponse.json({ error: 'Failed to fetch Meralco payment' }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const payment = await prisma.meralcoPayment.findUnique({ where: { id: params.id } })
    if (!payment) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 })
    }

    await retryableTransaction(async (tx) => {
      if (payment.journalEntryId) {
        await tx.journalEntry.update({
          where: { id: payment.journalEntryId },
          data: { status: 'VOID' },
        })
      }
      await tx.meralcoPayment.delete({ where: { id: params.id } })

      const remaining = await tx.meralcoPayment.findMany({ where: { billId: payment.billId } })
      const amountPaid = roundMoney(remaining.reduce((sum, item) => sum + item.amount, 0))
      const bill = await tx.meralcoBill.findUnique({ where: { id: payment.billId } })
      if (bill) {
        const balance = roundMoney(bill.totalAmount - amountPaid)
        await tx.meralcoBill.update({
          where: { id: bill.id },
          data: {
            amountPaid,
            balance,
            status:
              bill.status === 'VOID'
                ? 'VOID'
                : amountPaid <= 0
                  ? 'UNPAID'
                  : balance <= 0
                    ? 'PAID'
                    : 'PARTIAL',
          },
        })
      }
    })

    return NextResponse.json({ message: `Deleted Meralco payment ${payment.paymentNo}` })
  } catch (error) {
    console.error('Error deleting Meralco payment:', error)
    return NextResponse.json({ error: 'Failed to delete Meralco payment' }, { status: 500 })
  }
}
