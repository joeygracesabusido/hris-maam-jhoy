import { z } from 'zod'

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Invalid date')

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid branchId')

export const createMeralcoBillSchema = z.object({
  accountNo: z.string().trim().min(1, 'Account number is required'),
  billingMonth: z.number().int().min(1).max(12),
  billingYear: z.number().int().min(2000).max(2100),
  kwh: z.number().nonnegative().optional(),
  totalAmount: z.number().positive('Amount must be greater than 0'),
  dueDate: dateString,
  statementDate: dateString.optional(),
  branchId: objectId.optional(),
  notes: z.string().max(1000).optional(),
})

export const createMeralcoPaymentSchema = z.object({
  billId: objectId,
  amount: z.number().positive('Amount must be greater than 0'),
  paymentDate: dateString,
  paymentMethod: z.enum(['CASH', 'CHECK', 'BANK_TRANSFER', 'ONLINE']).optional(),
  referenceNo: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
})

export const updateMeralcoBillSchema = z
  .object({
    status: z.literal('VOID').optional(),
    notes: z.string().max(1000).optional(),
  })
  .refine((data) => data.status !== undefined || data.notes !== undefined, 'No changes supplied')
