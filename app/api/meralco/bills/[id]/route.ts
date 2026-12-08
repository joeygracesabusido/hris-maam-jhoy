import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import prisma from '@/lib/prisma'
import { hasAdminAccess } from '@/lib/auth-helpers'
import { retryableTransaction } from '@/lib/prisma-transaction'
import { assertBalanced } from '@/lib/meralco-billing'
import { updateMeralcoBillSchema } from '@/lib/meralco-validation'

interface RouteContext {
  params: { id: string }
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const bill = await prisma.meralcoBill.findUnique({
      where: { id: params.id },
      include: {
        payments: { orderBy: { paymentDate: 'asc' } },
        journalEntry: { include: { lines: { include: { account: true } } } },
      },
    })

    if (!bill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
    }
    return NextResponse.json(bill)
  } catch (error) {
    console.error('Error fetching Meralco bill:', error)
    return NextResponse.json({ error: 'Failed to fetch Meralco bill' }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const parsed = updateMeralcoBillSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', fields: parsed.error.flatten() }, { status: 400 })
    }
    const { status, notes } = parsed.data
    const bill = await prisma.meralcoBill.findUnique({
      where: { id: params.id },
      include: { journalEntry: { include: { lines: true } }, payments: true },
    })

    if (!bill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
    }
    if (bill.status === 'VOID') {
      return NextResponse.json({ error: 'Void bill cannot be edited' }, { status: 400 })
    }

    if (status === 'VOID') {
      if (bill.payments.length > 0) {
        return NextResponse.json(
          { error: 'Delete or void the payments before voiding this bill' },
          { status: 400 }
        )
      }
      if (!bill.journalEntry) {
        return NextResponse.json({ error: 'Bill has no journal entry to reverse' }, { status: 400 })
      }

      const reversalLines = bill.journalEntry.lines.map((line) => ({
        accountId: line.accountId,
        debit: line.credit,
        credit: line.debit,
        memo: `Reversal of ${bill.billNo}`,
      }))
      assertBalanced(reversalLines)

      const updated = await retryableTransaction(async (tx) => {
        await tx.journalEntry.create({
          data: {
            date: new Date(),
            description: `Reversal of Meralco bill ${bill.billNo}`,
            reference: `MER-VOID-${bill.billNo}`,
            status: 'POSTED',
            branchId: bill.branchId,
            lines: { create: reversalLines },
          },
        })
        return tx.meralcoBill.update({ where: { id: params.id }, data: { status: 'VOID' } })
      })

      return NextResponse.json(updated)
    }

    const updated = await prisma.meralcoBill.update({
      where: { id: params.id },
      data: { ...(notes !== undefined ? { notes } : {}) },
    })
    return NextResponse.json(updated)
  } catch (error) {
    console.error('Error updating Meralco bill:', error)
    return NextResponse.json({ error: 'Failed to update Meralco bill' }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const role = (await cookies()).get('userRole')?.value ?? ''
    if (!hasAdminAccess(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const bill = await prisma.meralcoBill.findUnique({
      where: { id: params.id },
      include: { payments: true },
    })

    if (!bill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
    }
    if (bill.status === 'PAID') {
      return NextResponse.json({ error: 'Fully paid bills cannot be deleted' }, { status: 400 })
    }
    if (bill.status === 'VOID') {
      return NextResponse.json(
        { error: 'Void bills cannot be deleted because their reversal must stay in the ledger' },
        { status: 400 }
      )
    }

    await retryableTransaction(async (tx) => {
      for (const payment of bill.payments) {
        if (payment.journalEntryId) {
          await tx.journalLine.deleteMany({ where: { entryId: payment.journalEntryId } })
          await tx.journalEntry.delete({ where: { id: payment.journalEntryId } })
        }
      }
      await tx.meralcoPayment.deleteMany({ where: { billId: params.id } })
      if (bill.journalEntryId) {
        await tx.journalLine.deleteMany({ where: { entryId: bill.journalEntryId } })
        await tx.journalEntry.delete({ where: { id: bill.journalEntryId } })
      }
      await tx.meralcoBill.delete({ where: { id: params.id } })
    })

    return NextResponse.json({ message: `Deleted Meralco bill ${bill.billNo}` })
  } catch (error) {
    console.error('Error deleting Meralco bill:', error)
    return NextResponse.json({ error: 'Failed to delete Meralco bill' }, { status: 500 })
  }
}
