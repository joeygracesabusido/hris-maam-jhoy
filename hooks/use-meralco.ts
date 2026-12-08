import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api-client'
import { queryKeys } from '@/lib/query-keys'

export interface MeralcoPayment {
  id: string
  billId: string
  paymentNo: string
  amount: number
  paymentDate: string
  paymentMethod: string
  referenceNo?: string | null
  notes?: string | null
  journalEntryId?: string | null
  bill?: { billNo: string; accountNo: string }
  createdAt?: string
}

export interface MeralcoBill {
  id: string
  billNo: string
  accountNo: string
  billingMonth: number
  billingYear: number
  kwh: number
  totalAmount: number
  amountPaid: number
  balance: number
  dueDate: string
  statementDate?: string | null
  status: string
  notes?: string | null
  branchId?: string | null
  journalEntryId?: string | null
  payments?: MeralcoPayment[]
  journalEntry?: unknown
  createdAt?: string
  updatedAt?: string
}

export interface CreateMeralcoBillInput {
  accountNo: string
  billingMonth: number
  billingYear: number
  kwh?: number
  totalAmount: number
  dueDate: string
  statementDate?: string
  branchId?: string
  notes?: string
}

export interface CreateMeralcoPaymentInput {
  billId: string
  amount: number
  paymentDate: string
  paymentMethod: string
  referenceNo?: string
  notes?: string
}

export function useMeralcoBills(filters?: Record<string, string>) {
  return useQuery({
    queryKey: queryKeys.meralco.bills.list(filters),
    queryFn: ({ signal }) => api.get<MeralcoBill[]>('/api/meralco/bills', { params: filters, signal }),
  })
}

export function useMeralcoBill(id: string) {
  return useQuery({
    queryKey: queryKeys.meralco.bills.detail(id),
    queryFn: ({ signal }) => api.get<MeralcoBill>(`/api/meralco/bills/${id}`, { signal }),
    enabled: !!id,
  })
}

export function useCreateMeralcoBill() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateMeralcoBillInput) =>
      api.post<{ message: string; bill: MeralcoBill }>('/api/meralco/bills', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.bills.lists() })
    },
  })
}

export function useUpdateMeralcoBill() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<MeralcoBill> }) =>
      api.patch<MeralcoBill>(`/api/meralco/bills/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.bills.lists() })
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.bills.details() })
    },
  })
}

export function useDeleteMeralcoBill() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/meralco/bills/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.bills.lists() })
    },
  })
}

export function useMeralcoPayments(filters?: Record<string, string>) {
  return useQuery({
    queryKey: queryKeys.meralco.payments.list(filters),
    queryFn: ({ signal }) => api.get<MeralcoPayment[]>('/api/meralco/payments', { params: filters, signal }),
  })
}

export function useCreateMeralcoPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateMeralcoPaymentInput) =>
      api.post<MeralcoPayment>('/api/meralco/payments', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.payments.lists() })
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.bills.lists() })
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.bills.details() })
    },
  })
}

export function useDeleteMeralcoPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/meralco/payments/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.payments.lists() })
      queryClient.invalidateQueries({ queryKey: queryKeys.meralco.bills.lists() })
    },
  })
}
