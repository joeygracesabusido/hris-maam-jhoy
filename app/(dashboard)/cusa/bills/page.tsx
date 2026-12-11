'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { FileText, CreditCard, Printer, Pencil, Trash2, XCircle, Building, FileSpreadsheet, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import { useCusaBills, useGenerateCusaBills, useUpdateCusaBill, useDeleteCusaBill, useRecordCusaPayment, useCusaUnits, useCusaRates } from '@/hooks/use-cusa'
import type { CusaBill, CusaUnit } from '@/hooks/use-cusa'
import { useTenants } from '@/hooks/use-water'

const STATUS_BADGE: Record<string, string> = {
  PAID: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  UNPAID: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
  PARTIAL: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  OVERDUE: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
}

const PAYMENT_METHODS = ['Cash', 'Check', 'Bank Transfer']

export default function CusaBillsPage() {
  const [showGenerateModal, setShowGenerateModal] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [selectedBill, setSelectedBill] = useState<CusaBill | null>(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [quarterFilter, setQuarterFilter] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [tenantFilter, setTenantFilter] = useState('')
  const [showEditModal, setShowEditModal] = useState(false)
  const [editStatus, setEditStatus] = useState('')
  const [error, setError] = useState('')

  const updateBill = useUpdateCusaBill()
  const deleteBill = useDeleteCusaBill()

  const filters = useMemo(() => {
    const f: Record<string, string> = {}
    if (statusFilter) f.status = statusFilter
    if (quarterFilter) f.quarter = quarterFilter
    if (yearFilter) f.year = yearFilter
    if (tenantFilter) f.tenantId = tenantFilter
    return f
  }, [statusFilter, quarterFilter, yearFilter, tenantFilter])

  const { data: bills, isLoading } = useCusaBills(Object.keys(filters).length > 0 ? filters : undefined)
  const generateBills = useGenerateCusaBills()
  const recordPayment = useRecordCusaPayment()

  const [generateForm, setGenerateForm] = useState({
    billingMonth: new Date().getMonth() + 1, // 1-12
    billingYear: new Date().getFullYear(),
    billingMonths: 1,
    dueDate: '',
    rateId: '',
  })

  const getQuarterFromMonth = (month: number): number => Math.ceil(month / 3)

  const getEndMonth = (startMonth: number, count: number): number => {
    const end = startMonth + count - 1
    return end > 12 ? 12 : end
  }

  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentDate: new Date().toISOString().split('T')[0],
    paymentMethod: 'Cash',
    referenceNo: '',
  })

  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([])
  const [selectAll, setSelectAll] = useState(true)
  const { data: availableUnits, isLoading: unitsLoading } = useCusaUnits({ status: 'OCCUPIED' })
  const { data: cusaRates } = useCusaRates({ activeOnly: 'true' })
  const { data: tenants } = useTenants()

  const toggleUnit = (id: string) => {
    setSelectedUnitIds((prev) =>
      prev.includes(id) ? prev.filter((uid) => uid !== id) : [...prev, id]
    )
    setSelectAll(false)
  }

  const toggleSelectAll = () => {
    if (!availableUnits) return
    if (selectAll) {
      setSelectedUnitIds([])
    } else {
      setSelectedUnitIds(availableUnits.map((u) => u.id))
    }
    setSelectAll(!selectAll)
  }

  const resetGenerateForm = () => {
    setGenerateForm({
      billingMonth: new Date().getMonth() + 1,
      billingYear: new Date().getFullYear(),
      billingMonths: 1,
      dueDate: '',
      rateId: '',
    })
    setSelectedUnitIds([])
    setSelectAll(true)
    setError('')
  }

  const resetPaymentForm = () => {
    setPaymentForm({
      amount: '',
      paymentDate: new Date().toISOString().split('T')[0],
      paymentMethod: 'Cash',
      referenceNo: '',
    })
    setError('')
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!generateForm.rateId || !generateForm.dueDate) {
      setError('Rate and due date are required')
      return
    }

    try {
      await generateBills.mutateAsync({
        billingQuarter: getQuarterFromMonth(generateForm.billingMonth),
        billingYear: generateForm.billingYear,
        billingMonth: generateForm.billingMonth,
        dueDate: generateForm.dueDate,
        billingMonths: generateForm.billingMonths,
        rateId: generateForm.rateId,
        unitIds: selectedUnitIds.length > 0 && !selectAll ? selectedUnitIds : undefined,
      })
      setShowGenerateModal(false)
      resetGenerateForm()
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || 'Failed to generate bills')
    }
  }

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!selectedBill) return

    const amount = Number(paymentForm.amount)
    if (!amount || amount <= 0) {
      setError('Enter a valid payment amount')
      return
    }
    if (amount > selectedBill.balance + 0.01) {
      setError('Amount cannot exceed the remaining balance')
      return
    }

    try {
      await recordPayment.mutateAsync({
        billId: selectedBill.id,
        amount,
        paymentDate: paymentForm.paymentDate,
        paymentMethod: paymentForm.paymentMethod,
        referenceNo: paymentForm.referenceNo || undefined,
      })
      setShowPaymentModal(false)
      resetPaymentForm()
      setSelectedBill(null)
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || 'Failed to record payment')
    }
  }

  const openEditModal = (bill: CusaBill) => {
    setSelectedBill(bill)
    setEditStatus(bill.status)
    setError('')
    setShowEditModal(true)
  }

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!selectedBill) return

    try {
      await updateBill.mutateAsync({ id: selectedBill.id, status: editStatus })
      setShowEditModal(false)
      setSelectedBill(null)
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || 'Failed to update bill')
    }
  }

  const handleDelete = async (bill: CusaBill) => {
    if (!confirm(`Delete bill ${bill.billNo}? This cannot be undone.`)) return
    try {
      await deleteBill.mutateAsync(bill.id)
    } catch (err: unknown) {
      alert((err as { message?: string })?.message || 'Failed to delete bill')
    }
  }

  const openPaymentModal = (bill: CusaBill) => {
    setSelectedBill(bill)
    resetPaymentForm()
    setPaymentForm((prev) => ({ ...prev, amount: bill.balance.toFixed(2) }))
    setShowPaymentModal(true)
  }

  const formatCurrency = (amount: number) => {
    return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-PH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'Asia/Manila',
    })
  }

  // API returns payments desc by paymentDate, so [0] is the latest payment
  const getLatestPayment = (bill: CusaBill) => bill.payments?.[0]

  const getDatePaidLabel = (bill: CusaBill, emptyLabel = '—') => {
    const p = getLatestPayment(bill)
    return p ? formatDate(p.paymentDate) : emptyLabel
  }

  const getQuarterName = (quarter: number) => {
    return `Q${quarter}`
  }

  const getMonthName = (month?: number | null) =>
    month ? new Date(2000, month - 1, 1).toLocaleDateString('en-US', { month: 'short' }) : '—'

  const getFilterLabel = () => {
    const parts: string[] = []
    const tenantName = tenants?.find((t) => t.id === tenantFilter)?.fullName
    if (tenantName) parts.push(tenantName)
    if (statusFilter) parts.push(statusFilter)
    if (quarterFilter) parts.push(`Q${quarterFilter}`)
    if (yearFilter) parts.push(yearFilter)
    return parts.length > 0 ? parts.join(' | ') : 'All Bills'
  }

  const handleExportExcel = () => {
    const rows = bills || []
    if (rows.length === 0) return alert('No bills to export')
    try {
      const data: Record<string, string | number>[] = rows.map((b) => ({
        'Bill No.': b.billNo,
        Unit: b.unit?.unitNo || '',
        Tenant: b.tenant?.fullName || '',
        Quarter: getQuarterName(b.billingQuarter),
        Month: getMonthName(b.billingMonth),
        Year: b.billingYear,
        Amount: b.totalAmount,
        Paid: b.amountPaid,
        Balance: b.balance,
        'Date Paid': getDatePaidLabel(b, ''),
        Status: b.status,
        'Due Date': b.dueDate ? formatDate(b.dueDate) : '',
      }))
      data.push({
        'Bill No.': 'TOTAL',
        Unit: `${rows.length} bill(s)`,
        Tenant: '',
        Quarter: '',
        Month: '',
        Year: '',
        Amount: rows.reduce((sum, b) => sum + b.totalAmount, 0),
        Paid: rows.reduce((sum, b) => sum + b.amountPaid, 0),
        Balance: rows.reduce((sum, b) => sum + b.balance, 0),
        'Date Paid': '',
        Status: '',
        'Due Date': '',
      })
      const ws = XLSX.utils.json_to_sheet(data)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'CUSA Bills')
      XLSX.writeFile(wb, `CUSA_Bills_${new Date().toISOString().split('T')[0]}.xlsx`)
    } catch (err) {
      console.error('Error exporting excel:', err)
      alert('Failed to export Excel file')
    }
  }

  const handleExportPDF = () => {
    const rows = bills || []
    if (rows.length === 0) return alert('No bills to print')
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'legal' })
    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    const headers = ['No.', 'Bill No.', 'Unit', 'Tenant', 'Month', 'Quarter', 'Amount', 'Paid', 'Balance', 'Date Paid', 'Status']
    const colWidths = [10, 30, 16, 56, 16, 22, 32, 32, 32, 28, 24]
    const marginX = 10
    const rowHeight = 6
    let y = 12

    const money = (n: number) => n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

    const fitText = (text: string, maxWidth: number): string => {
      const avail = maxWidth - 2
      if (doc.getTextWidth(text) <= avail) return text
      let t = text
      while (t.length > 0 && doc.getTextWidth(t + '...') > avail) t = t.slice(0, -1)
      return t ? t + '...' : ''
    }

    const drawHeader = () => {
      doc.setFillColor(30, 64, 175)
      doc.rect(marginX - 2, y, pageWidth - 2 * (marginX - 2), 8, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      let x = marginX
      headers.forEach((h, i) => {
        if (i === 0) doc.text(h, x + colWidths[i] / 2, y + 5.5, { align: 'center' })
        else if ([6, 7, 8].includes(i)) doc.text(h, x + colWidths[i] - 1.5, y + 5.5, { align: 'right' })
        else doc.text(h, x + 1, y + 5.5)
        x += colWidths[i]
      })
      doc.setTextColor(0, 0, 0)
      y += 8
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
    }

    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.text('CUSA Bills', pageWidth / 2, y, { align: 'center' })
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text(getFilterLabel(), pageWidth / 2, y + 6, { align: 'center' })
    doc.setFontSize(8)
    doc.text(`Generated: ${formatDate(new Date().toISOString())}`, pageWidth / 2, y + 11, { align: 'center' })
    y = 26

    drawHeader()

    rows.forEach((b, index) => {
      if (y > pageHeight - 20) {
        doc.addPage('legal', 'landscape')
        y = 12
        drawHeader()
      }
      if (index % 2 === 0) {
        doc.setFillColor(240, 245, 250)
        doc.rect(marginX - 2, y, pageWidth - 2 * (marginX - 2), rowHeight, 'F')
      }
      let x = marginX
      doc.text(String(index + 1), x + colWidths[0] / 2, y + 4.2, { align: 'center' })
      x += colWidths[0]
      doc.text(fitText(b.billNo, colWidths[1]), x + 1, y + 4.2)
      x += colWidths[1]
      doc.text(fitText(b.unit?.unitNo || '-', colWidths[2]), x + 1, y + 4.2)
      x += colWidths[2]
      doc.text(fitText(b.tenant?.fullName || '-', colWidths[3]), x + 1, y + 4.2)
      x += colWidths[3]
      doc.text(getMonthName(b.billingMonth), x + 1, y + 4.2)
      x += colWidths[4]
      doc.text(`${getQuarterName(b.billingQuarter)} ${b.billingYear}`, x + 1, y + 4.2)
      x += colWidths[5]
      doc.text(money(b.totalAmount), x + colWidths[6] - 1.5, y + 4.2, { align: 'right' })
      x += colWidths[6]
      doc.text(money(b.amountPaid), x + colWidths[7] - 1.5, y + 4.2, { align: 'right' })
      x += colWidths[7]
      doc.text(money(b.balance), x + colWidths[8] - 1.5, y + 4.2, { align: 'right' })
      x += colWidths[8]
      doc.text(fitText(getDatePaidLabel(b), colWidths[9]), x + 1, y + 4.2)
      x += colWidths[9]
      doc.text(fitText(b.status, colWidths[10]), x + 1, y + 4.2)
      y += rowHeight
    })

    if (y > pageHeight - 20) {
      doc.addPage('legal', 'landscape')
      y = 12
    }
    doc.setFont('helvetica', 'bold')
    let x = marginX
    doc.text(`TOTAL (${rows.length})`, x + 1, y + 4.2)
    x += colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4] + colWidths[5]
    doc.text(money(rows.reduce((sum, b) => sum + b.totalAmount, 0)), x + colWidths[6] - 1.5, y + 4.2, { align: 'right' })
    x += colWidths[6]
    doc.text(money(rows.reduce((sum, b) => sum + b.amountPaid, 0)), x + colWidths[7] - 1.5, y + 4.2, { align: 'right' })
    x += colWidths[7]
    doc.text(money(rows.reduce((sum, b) => sum + b.balance, 0)), x + colWidths[8] - 1.5, y + 4.2, { align: 'right' })

    doc.autoPrint()
    window.open(String(doc.output('bloburl')), '_blank')
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileText className="w-8 h-8 text-blue-600" />
          <h1 className="text-2xl font-bold">CUSA Bills</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportExcel}
            disabled={isLoading || !bills || bills.length === 0}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            title="Export displayed bills to Excel"
          >
            <FileSpreadsheet className="w-4 h-4" /> Excel
          </button>
          <button
            onClick={handleExportPDF}
            disabled={isLoading || !bills || bills.length === 0}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            title="Print the displayed bills as PDF"
          >
            <FileDown className="w-4 h-4" /> PDF Print
          </button>
          <button
            onClick={() => {
              resetGenerateForm()
              setShowGenerateModal(true)
            }}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <FileText className="w-4 h-4" /> Generate Bills
          </button>
        </div>
      </div>

      <div className="flex gap-4">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2 border rounded-lg bg-white dark:bg-gray-800 dark:border-gray-700 dark:text-white"
        >
          <option value="">All Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partial</option>
          <option value="UNPAID">Unpaid</option>
          <option value="OVERDUE">Overdue</option>
        </select>
        <select
          value={quarterFilter}
          onChange={(e) => setQuarterFilter(e.target.value)}
          className="px-4 py-2 border rounded-lg bg-white dark:bg-gray-800 dark:border-gray-700 dark:text-white"
        >
          <option value="">All Quarters</option>
          <option value="1">Q1</option>
          <option value="2">Q2</option>
          <option value="3">Q3</option>
          <option value="4">Q4</option>
        </select>
        <input
          type="number"
          placeholder="Year"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="px-4 py-2 border rounded-lg w-32 dark:bg-gray-800 dark:border-gray-700 dark:text-white"
          min="2000"
          max="2100"
        />
        <select
          value={tenantFilter}
          onChange={(e) => setTenantFilter(e.target.value)}
          className="px-4 py-2 border rounded-lg bg-white dark:bg-gray-800 dark:border-gray-700 dark:text-white"
        >
          <option value="">All Tenants</option>
          {(tenants || []).map((t) => (
            <option key={t.id} value={t.id}>{t.fullName}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 dark:border-gray-100"></div>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border dark:border-gray-700 overflow-x-auto">
          <table className="w-full min-w-[1100px]">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-900/50">
                <th className="text-left px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Bill No</th>
                <th className="text-left px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Unit</th>
                <th className="text-left px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Tenant</th>
                <th className="text-center px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Quarter</th>
                <th className="text-center px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Month</th>
                <th className="text-right px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Amount</th>
                <th className="text-right px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Paid</th>
                <th className="text-left px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Date Paid</th>
                <th className="text-center px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Status</th>
                <th className="text-left px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Due Date</th>
                <th className="text-right px-4 py-3 font-medium text-sm text-gray-700 dark:text-gray-300">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {(bills || []).map((bill) => (
                <tr key={bill.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <td className="px-4 py-3 font-medium dark:text-white">{bill.billNo}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{bill.unit?.unitNo || '—'}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{bill.tenant?.fullName || '—'}</td>
                  <td className="px-4 py-3 text-center dark:text-white">
                    {getQuarterName(bill.billingQuarter)} {bill.billingYear}
                  </td>
                  <td className="px-4 py-3 text-center dark:text-white">{getMonthName(bill.billingMonth)}</td>
                  <td className="px-4 py-3 text-right font-mono dark:text-white">{formatCurrency(bill.totalAmount)}</td>
                  <td className="px-4 py-3 text-right font-mono dark:text-white">{formatCurrency(bill.amountPaid)}</td>
                  <td className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">{getDatePaidLabel(bill)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      STATUS_BADGE[bill.status] || 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                    }`}>
                      {bill.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">{formatDate(bill.dueDate)}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => openEditModal(bill)}
                      className="p-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg"
                      title="Edit Status"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {bill.status !== 'PAID' && bill.status !== 'VOID' && (
                      <button
                        onClick={() => openPaymentModal(bill)}
                        className="p-1.5 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/30 rounded-lg"
                        title="Record Payment"
                      >
                        <CreditCard className="w-4 h-4" />
                      </button>
                    )}
                    <Link
                      href={`/cusa/bills/${bill.id}/print`}
                      target="_blank"
                      className="p-1.5 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg inline-flex"
                      title="Print Bill"
                    >
                      <Printer className="w-4 h-4" />
                    </Link>
                    {bill.status !== 'PAID' && (
                      <button
                        onClick={() => handleDelete(bill)}
                        className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {(!bills || bills.length === 0) && (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-gray-500 dark:text-gray-400">No bills found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showGenerateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b dark:border-gray-700 flex justify-between items-center bg-blue-600 text-white rounded-t-xl">
              <h2 className="text-xl font-bold">Generate Bills</h2>
              <button onClick={() => { setShowGenerateModal(false); resetGenerateForm() }}>
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleGenerate} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 rounded-lg text-sm">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Month *</label>
                <select
                  value={generateForm.billingMonth}
                  onChange={(e) => setGenerateForm({ ...generateForm, billingMonth: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  required
                >
                  <option value={1}>January</option>
                  <option value={2}>February</option>
                  <option value={3}>March</option>
                  <option value={4}>April</option>
                  <option value={5}>May</option>
                  <option value={6}>June</option>
                  <option value={7}>July</option>
                  <option value={8}>August</option>
                  <option value={9}>September</option>
                  <option value={10}>October</option>
                  <option value={11}>November</option>
                  <option value={12}>December</option>
                </select>
                <p className="text-xs text-gray-400 mt-1">
                  Quarter {getQuarterFromMonth(generateForm.billingMonth)} · {generateForm.billingYear}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Year *</label>
                <input
                  type="number"
                  value={generateForm.billingYear}
                  onChange={(e) => setGenerateForm({ ...generateForm, billingYear: parseInt(e.target.value) || new Date().getFullYear() })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  min="2000"
                  max="2100"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Billing Period</label>
                <select
                  value={generateForm.billingMonths}
                  onChange={(e) => setGenerateForm({ ...generateForm, billingMonths: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                >
                  <option value={1}>1 Month</option>
                  <option value={2}>2 Months</option>
                  <option value={3}>3 Months</option>
                </select>
                <p className="text-xs text-gray-400 mt-1">
                  {new Date(generateForm.billingYear, generateForm.billingMonth - 1, 1).toLocaleDateString('en-US', { month: 'long' })}
                  {generateForm.billingMonths > 1 && ` – ${new Date(generateForm.billingYear, getEndMonth(generateForm.billingMonth, generateForm.billingMonths) - 1, 1).toLocaleDateString('en-US', { month: 'long' })}`}
                  {' · '}
                  {generateForm.billingMonths} month{generateForm.billingMonths > 1 ? 's' : ''}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Rate *</label>
                <select
                  value={generateForm.rateId}
                  onChange={(e) => setGenerateForm({ ...generateForm, rateId: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  required
                >
                  <option value="">Select rate...</option>
                  {(cusaRates || []).map((r) => (
                    <option key={r.id} value={r.id}>{r.name} ({r.rateType})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Due Date *</label>
                <input
                  type="date"
                  value={generateForm.dueDate}
                  onChange={(e) => setGenerateForm({ ...generateForm, dueDate: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 flex items-center gap-2 dark:text-gray-300">
                  <Building className="w-4 h-4" /> Units / Tenants
                </label>
                <div className="max-h-48 overflow-y-auto border rounded-lg p-2 space-y-1 dark:border-gray-700 dark:bg-gray-900">
                  {unitsLoading ? (
                    <p className="text-sm text-gray-400 p-2">Loading units...</p>
                  ) : !availableUnits || availableUnits.length === 0 ? (
                    <p className="text-sm text-gray-400 p-2">No occupied units found</p>
                  ) : (
                    <>
                      <label className="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-50 dark:hover:bg-gray-800 text-sm font-medium cursor-pointer border-b dark:border-gray-700 pb-2 mb-1">
                        <input
                          type="checkbox"
                          checked={selectAll}
                          onChange={toggleSelectAll}
                          className="rounded"
                        />
                        {selectAll ? 'All Units Selected' : 'Select All'}
                      </label>
                      {availableUnits.map((unit: CusaUnit) => (
                        <label
                          key={unit.id}
                          className="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-50 dark:hover:bg-gray-800 text-sm cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectAll || selectedUnitIds.includes(unit.id)}
                            onChange={() => toggleUnit(unit.id)}
                            className="rounded"
                          />
                          <span className="font-medium dark:text-white">{unit.unitNo}</span>
                          <span className="text-gray-500 dark:text-gray-400 truncate">
                            — {unit.tenant?.fullName || 'No tenant'}
                          </span>
                          <span className="text-gray-400 dark:text-gray-500 text-xs ml-auto">
                            {unit.areaSqm}m²
                          </span>
                        </label>
                      ))}
                    </>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  {selectAll
                    ? `Generating bills for all ${availableUnits?.length || 0} occupied units`
                    : `Selected ${selectedUnitIds.length} of ${availableUnits?.length || 0} units`}
                </p>
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowGenerateModal(false); resetGenerateForm() }}
                  className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 dark:border-gray-700 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generateBills.isPending}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {generateBills.isPending ? 'Generating...' : 'Generate Bills'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEditModal && selectedBill && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b dark:border-gray-700 flex justify-between items-center bg-blue-600 text-white rounded-t-xl">
              <h2 className="text-xl font-bold">Edit Bill Status</h2>
              <button onClick={() => { setShowEditModal(false); setSelectedBill(null) }}>
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleEdit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 rounded-lg text-sm">
                  {error}
                </div>
              )}
              <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Bill No:</span>
                  <span className="font-medium dark:text-white">{selectedBill.billNo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Current Status:</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    STATUS_BADGE[selectedBill.status] || 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                  }`}>
                    {selectedBill.status}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">New Status *</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  required
                >
                  <option value="UNPAID">Unpaid</option>
                  <option value="PAID">Paid</option>
                  <option value="OVERDUE">Overdue</option>
                  <option value="VOID">Void</option>
                </select>
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowEditModal(false); setSelectedBill(null) }}
                  className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 dark:border-gray-700 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateBill.isPending}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {updateBill.isPending ? 'Updating...' : 'Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPaymentModal && selectedBill && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b dark:border-gray-700 flex justify-between items-center bg-green-600 text-white rounded-t-xl">
              <h2 className="text-xl font-bold">Record Payment</h2>
              <button onClick={() => { setShowPaymentModal(false); resetPaymentForm() }}>
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 rounded-lg text-sm">
                  {error}
                </div>
              )}
              <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Bill No:</span>
                  <span className="font-medium dark:text-white">{selectedBill.billNo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">Amount Due:</span>
                  <span className="font-medium text-lg dark:text-white">{formatCurrency(selectedBill.balance)}</span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Amount to Pay *</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={selectedBill.balance}
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  required
                />
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Enter a partial amount, or leave the full balance to mark the bill as paid.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Payment Date *</label>
                <input
                  type="date"
                  value={paymentForm.paymentDate}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Payment Method *</label>
                <select
                  value={paymentForm.paymentMethod}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  required
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Reference No</label>
                <input
                  type="text"
                  value={paymentForm.referenceNo}
                  onChange={(e) => setPaymentForm({ ...paymentForm, referenceNo: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-900 dark:border-gray-700 dark:text-white"
                  placeholder="Optional"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowPaymentModal(false); resetPaymentForm(); setSelectedBill(null) }}
                  className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 dark:border-gray-700 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recordPayment.isPending}
                  className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  {recordPayment.isPending ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}