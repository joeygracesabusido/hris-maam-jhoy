import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { retryableTransaction } from '@/lib/prisma-transaction'
import { computeTieredAmount, generateBillNo, getNextBillSequence, getServiceIncomeAccount, getAccountsReceivableAccount } from '@/lib/water-billing'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const tenantId = searchParams.get('tenantId')
    const month = searchParams.get('month')
    const year = searchParams.get('year')
    const status = searchParams.get('status')
    const branchId = searchParams.get('branchId')

    const where: Record<string, unknown> = {}
    if (tenantId) where.tenantId = tenantId
    if (month) where.billingMonth = parseInt(month)
    if (year) where.billingYear = parseInt(year)
    if (status) where.status = status
    if (branchId && branchId !== 'all') where.branchId = branchId

    const bills = await prisma.waterBill.findMany({
      where,
      include: {
        tenant: true,
        meter: true,
        reading: true,
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
      },
      orderBy: [{ billingYear: 'desc' }, { billingMonth: 'desc' }, { billNo: 'desc' }],
    })

    return NextResponse.json(bills)
  } catch (error) {
    console.error('Error fetching bills:', error)
    return NextResponse.json({ error: 'Failed to fetch bills' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { billingMonth, billingYear, rateId, dueDate, meterIds, branchId } = body

    if (!billingMonth || !billingYear || !rateId || !dueDate) {
      return NextResponse.json({ error: 'Billing month, year, rate ID, and due date are required' }, { status: 400 })
    }

    const rate = await prisma.waterRate.findUnique({
      where: { id: rateId },
      include: { tiers: { orderBy: { sequence: 'asc' } } },
    })

    if (!rate || !rate.isActive) {
      return NextResponse.json({ error: 'Rate not found or inactive' }, { status: 400 })
    }

    const now = new Date()
    const readingStart = new Date(billingYear, billingMonth - 1, 1)
    const readingEnd = new Date(billingYear, billingMonth, 0, 23, 59, 59)

    const meterWhere: Record<string, unknown> = { status: 'ACTIVE' }
    if (meterIds && meterIds.length > 0) {
      meterWhere.id = { in: meterIds }
    }
    if (branchId && branchId !== 'all') {
      meterWhere.branchId = branchId
    }

    const meters = await prisma.waterMeter.findMany({
      where: meterWhere,
      include: { tenant: true },
    })

    if (meters.length === 0) {
      return NextResponse.json({ error: 'No active meters found for billing' }, { status: 400 })
    }

    const serviceIncomeId = await getServiceIncomeAccount()
    const arAccountId = await getAccountsReceivableAccount()

    if (!serviceIncomeId || !arAccountId) {
      return NextResponse.json({ error: 'Required accounts not found (4120 Service Income, 1200 AR). Run COA seed first.' }, { status: 400 })
    }

    let sequence = await getNextBillSequence(billingYear, billingMonth)
    const createdBills = []

    // Pre-filter meters that need billing (outside transaction to reduce tx duration)
    const metersToBill: Array<{ meter: typeof meters[number]; reading: { id: string; previousReading: number; currentReading: number; consumption: number } }> = []
    const skipped: Array<{ meterNo: string; tenant: string; reason: string }> = []

    for (const meter of meters) {
      if (!meter.tenantId) {
        skipped.push({ meterNo: meter.meterNo, tenant: meter.tenant?.fullName || '', reason: 'No tenant assigned' })
        continue
      }

      const existingBill = await prisma.waterBill.findFirst({
        where: {
          meterId: meter.id,
          billingMonth,
          billingYear,
          status: { notIn: ['DRAFT', 'WRITTEN_OFF'] },
        },
      })

      if (existingBill) {
        skipped.push({ meterNo: meter.meterNo, tenant: meter.tenant?.fullName || '', reason: `Already billed for ${billingMonth}/${billingYear}` })
        continue
      }

      const reading = await prisma.waterMeterReading.findFirst({
        where: {
          meterId: meter.id,
          readingDate: { gte: readingStart, lte: readingEnd },
        },
        orderBy: { readingDate: 'desc' },
      })

      if (!reading) {
        skipped.push({ meterNo: meter.meterNo, tenant: meter.tenant?.fullName || '', reason: `No meter reading dated within ${billingMonth}/${billingYear}` })
        continue
      }
      if (reading.consumption <= 0) {
        skipped.push({ meterNo: meter.meterNo, tenant: meter.tenant?.fullName || '', reason: 'Latest reading consumption is 0' })
        continue
      }

      metersToBill.push({ meter, reading })
    }

    // Create each bill in its own retryable transaction
    for (const { meter, reading } of metersToBill) {
      let totalAmount: number
      if (rate.rateType === 'FLAT') {
        const flatTier = rate.tiers[0]
        totalAmount = flatTier ? reading.consumption * flatTier.pricePerUnit : 0
      } else {
        totalAmount = computeTieredAmount(
          reading.consumption,
          rate.tiers.map(t => ({
            fromUnit: t.fromUnit,
            toUnit: t.toUnit,
            pricePerUnit: t.pricePerUnit,
            sequence: t.sequence,
          }))
        )
      }

      const billNo = generateBillNo(billingYear, billingMonth, sequence)
      sequence++

      const bill = await retryableTransaction(async (tx) => {
        const newBill = await tx.waterBill.create({
          data: {
            billNo,
            tenantId: meter.tenantId!,
            meterId: meter.id,
            readingId: reading.id,
            billingMonth,
            billingYear,
            previousReading: reading.previousReading,
            currentReading: reading.currentReading,
            consumption: reading.consumption,
            totalAmount,
            amountPaid: 0,
            balance: totalAmount,
            dueDate: new Date(dueDate),
            status: 'UNPAID',
            branchId: branchId || null,
          },
        })

        const je = await tx.journalEntry.create({
          data: {
            date: now,
            description: `Water bill ${billNo} - ${meter.tenant?.fullName || 'Tenant'} - ${billingMonth}/${billingYear}`,
            reference: `WTR-BILL-${billNo}`,
            status: 'POSTED',
            branchId: branchId || null,
            lines: {
              create: [
                {
                  accountId: arAccountId,
                  debit: totalAmount,
                  credit: 0,
                  memo: `Water bill ${billNo}`,
                },
                {
                  accountId: serviceIncomeId,
                  debit: 0,
                  credit: totalAmount,
                  memo: `Water bill ${billNo}`,
                },
              ],
            },
          },
        })

        await tx.waterBill.update({
          where: { id: newBill.id },
          data: { journalEntryId: je.id },
        })

        return tx.waterBill.findUnique({
          where: { id: newBill.id },
          include: { tenant: true, meter: true, reading: true },
        })
      })

      createdBills.push(bill)
    }

    // Keep the 2xx/201 shape an object so zero-bill runs can never be silent:
    // the frontend reads created/skipped to show exactly why nothing happened.
    return NextResponse.json(
      {
        message: createdBills.length > 0 ? `Generated ${createdBills.length} bill(s)` : 'No new bills generated',
        created: createdBills,
        skipped,
      },
      { status: createdBills.length > 0 ? 201 : 200 }
    )
  } catch (error) {
    console.error('Error generating bills:', error)
    // Surface the DB-level reason (e.g. Mongo code 121 document validation)
    // instead of a generic message, so the dialog can show the real cause.
    const detail = (error as { message?: string })?.message?.match(/Message: `([^`]+)`/)?.[1]
    return NextResponse.json(
      { error: detail ? `Failed to generate bills: ${detail}` : 'Failed to generate bills' },
      { status: 500 }
    )
  }
}
