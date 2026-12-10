'use client'

import { useState } from 'react'
import { Search, XCircle, FileText, Printer, DollarSign, Trash2, FileSpreadsheet, FileDown } from 'lucide-react'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import { useBills, useGenerateBills, useUpdateBill, useDeleteBill, useRates, useTenants, useCreatePayment } from '@/hooks/use-water'
import type { WaterBill } from '@/hooks/use-water'
import { format } from 'date-fns'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export default function BillsPage() {
  const currentYear = new Date().getUTCFullYear()
  const currentMonth = new Date().getUTCMonth() + 1

  const [filterMonth, setFilterMonth] = useState<string>('')
  const [filterYear, setFilterYear] = useState<string>('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterTenant, setFilterTenant] = useState('')
  const [searchTerm, setSearchTerm] = useState('')

  // Generate bills modal
  const [showGenerate, setShowGenerate] = useState(false)
  const [genMonth, setGenMonth] = useState(currentMonth)
  const [genYear, setGenYear] = useState(currentYear)
  const [genRateId, setGenRateId] = useState('')
  const [genDueDate, setGenDueDate] = useState('')
  const [genError, setGenError] = useState('')
  const [genSuccess, setGenSuccess] = useState('')

  // Bill detail modal
  const [selectedBill, setSelectedBill] = useState<WaterBill | null>(null)

  // Payment modal
  const [showPayment, setShowPayment] = useState(false)
  const [payBillId, setPayBillId] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0])
  const [payMethod, setPayMethod] = useState('CASH')
  const [payRef, setPayRef] = useState('')
  const [payError, setPayError] = useState('')

  const filters: Record<string, string> = {}
  if (filterMonth) filters.month = filterMonth
  if (filterYear) filters.year = filterYear
  if (filterStatus) filters.status = filterStatus
  if (filterTenant) filters.tenantId = filterTenant

  const { data: bills, isLoading } = useBills(filters)
  const { data: rates } = useRates({ isActive: 'true' })
  const { data: tenants } = useTenants()
  const generateBills = useGenerateBills()
  const updateBill = useUpdateBill()
  const deleteBill = useDeleteBill()
  const createPayment = useCreatePayment()

  const handleGenerate = async () => {
    setGenError('')
    setGenSuccess('')

    if (!genRateId || !genDueDate) {
      setGenError('Rate and due date are required')
      return
    }

    try {
      const result = await generateBills.mutateAsync({
        billingMonth: genMonth,
        billingYear: genYear,
        rateId: genRateId,
        dueDate: genDueDate,
      })

      if (Array.isArray(result)) {
        setGenSuccess(`Generated ${result.length} bill(s) successfully`)
        setTimeout(() => { setShowGenerate(false); setGenSuccess('') }, 2000)
      } else {
        const skipLines = (result?.skipped || [])
          .map((s) => `${s.meterNo} (${s.tenant || 'no tenant'}): ${s.reason}`)
          .join(' · ')

        if ((result?.created || []).length > 0) {
          setGenSuccess(`Generated ${result.created.length} bill(s) successfully` + (skipLines ? ` · Skipped — ${skipLines}` : ''))
          setTimeout(() => { setShowGenerate(false); setGenSuccess('') }, 2000)
        } else {
          // Nothing was billed: keep the modal open so the skip reasons stay visible
          setGenSuccess('No new bills generated. ' + (skipLines ? `Skipped — ${skipLines}` : (result?.message || '')))
        }
      }
    } catch (err: unknown) {
      setGenError((err as { message?: string })?.message || 'Failed to generate bills')
    }
  }

  const openPayment = (bill: WaterBill) => {
    if (bill.status === 'PAID') return
    setPayBillId(bill.id)
    setPayAmount(String(bill.balance))
    setPayDate(new Date().toISOString().split('T')[0])
    setPayMethod('CASH')
    setPayRef('')
    setPayError('')
    setShowPayment(true)
  }

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault()
    setPayError('')

    if (!payAmount || parseFloat(payAmount) <= 0) {
      setPayError('Amount must be greater than 0')
      return
    }

    try {
      await createPayment.mutateAsync({
        billId: payBillId,
        amount: parseFloat(payAmount),
        paymentDate: payDate,
        paymentMethod: payMethod,
        referenceNo: payRef || undefined,
      })
      setShowPayment(false)
      setSelectedBill(null)
    } catch (err: unknown) {
      setPayError((err as { message?: string })?.message || 'Failed to record payment')
    }
  }

  const handleVoid = async (id: string) => {
    if (!confirm('Void this bill? This will reverse the journal entry.')) return
    try {
      await updateBill.mutateAsync({ id, data: { status: 'VOID' } as Partial<WaterBill> })
    } catch (err: unknown) {
      alert((err as { message?: string })?.message || 'Failed to void bill')
    }
  }

  const handleDelete = async (bill: WaterBill) => {
    if (!confirm(`Delete bill ${bill.billNo}?`)) return
    try {
      await deleteBill.mutateAsync(bill.id)
    } catch (err: unknown) {
      alert((err as { message?: string })?.message || 'Failed to delete bill')
    }
  }

  const getStatusBadge = (status: string) => {
    const darkStyles: Record<string, string> = {
      DRAFT: 'dark:bg-gray-800 dark:text-gray-400',
      UNPAID: 'dark:bg-yellow-900/30 dark:text-yellow-400',
      PAID: 'dark:bg-green-900/30 dark:text-green-400',
      PARTIAL: 'dark:bg-blue-900/30 dark:text-blue-400',
      OVERDUE: 'dark:bg-red-900/30 dark:text-red-400',
      VOID: 'dark:bg-gray-800 dark:text-gray-400',
      WRITTEN_OFF: 'dark:bg-red-900/20 dark:text-red-400',
    }
    const styles: Record<string, string> = {
      DRAFT: 'bg-gray-100 text-gray-600',
      UNPAID: 'bg-yellow-100 text-yellow-700',
      PAID: 'bg-green-100 text-green-700',
      PARTIAL: 'bg-blue-100 text-blue-700',
      OVERDUE: 'bg-red-100 text-red-700',
      VOID: 'bg-gray-100 text-gray-500',
      WRITTEN_OFF: 'bg-red-50 text-red-500',
    }
    return `${styles[status] || 'bg-gray-100 text-gray-600'} ${darkStyles[status] || 'dark:bg-gray-800 dark:text-gray-400'}`
  }

  const filteredBills = bills?.filter((b) => {
    if (!searchTerm) return true
    const term = searchTerm.toLowerCase()
    return (
      b.billNo.toLowerCase().includes(term) ||
      (b.tenant?.fullName || '').toLowerCase().includes(term) ||
      (b.meter?.meterNo || '').toLowerCase().includes(term)
    )
  })

  const totalAmount = (filteredBills || []).reduce((sum, b) => sum + b.totalAmount, 0)
  const totalPaid = (filteredBills || []).reduce((sum, b) => sum + b.amountPaid, 0)
  const totalBalance = (filteredBills || []).reduce((sum, b) => sum + b.balance, 0)

  const getPeriodLabel = (bill: WaterBill): string => {
    return `${MONTHS[bill.billingMonth - 1]} ${bill.billingYear}`
  }

  const getReadingDateLabel = (bill: WaterBill): string => {
    if (!bill.reading?.readingDate) return ''
    return format(new Date(bill.reading.readingDate), 'MMM dd, yyyy')
  }

  const getSortedPayments = (bill: WaterBill) => {
    return [...(bill.payments || [])].sort(
      (a, b) => new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
    )
  }

  const getPaymentDatesLabel = (bill: WaterBill): string => {
    const pays = getSortedPayments(bill)
    if (pays.length === 0) return ''
    return pays.map((p) => format(new Date(p.paymentDate), 'MMM dd, yyyy')).join('; ')
  }

  const getPaymentModesLabel = (bill: WaterBill): string => {
    const pays = getSortedPayments(bill)
    if (pays.length === 0) return ''
    return pays.map((p) => p.paymentMethod).join('; ')
  }

  const getPaymentRefsLabel = (bill: WaterBill): string => {
    const pays = getSortedPayments(bill)
    if (pays.length === 0) return ''
    return pays.map((p) => p.referenceNo || '-').join('; ')
  }

  const getFilterLabel = (): string => {
    const parts: string[] = []
    if (filterMonth) parts.push(MONTHS[parseInt(filterMonth) - 1])
    if (filterYear) parts.push(filterYear)
    if (filterStatus) parts.push(filterStatus)
    if (searchTerm) parts.push(`Search: ${searchTerm}`)
    return parts.length > 0 ? parts.join(' | ') : 'All Billing'
  }

  const handleExportExcel = () => {
    const rows = filteredBills || []
    if (rows.length === 0) {
      alert('No bills to export')
      return
    }
    try {
      const data = rows.map((b) => ({
        'Bill No.': b.billNo,
        Tenant: b.tenant?.fullName || '',
        Meter: b.meter?.meterNo || '',
        Period: getPeriodLabel(b),
        'Reading Date': getReadingDateLabel(b),
        Consumption: b.consumption,
        Amount: b.totalAmount,
        Paid: b.amountPaid,
        Balance: b.balance,
        'Payment Date': getPaymentDatesLabel(b),
        Mode: getPaymentModesLabel(b),
        Reference: getPaymentRefsLabel(b),
        Status: b.status,
        'Due Date': format(new Date(b.dueDate), 'yyyy-MM-dd'),
      }))
      data.push({
        'Bill No.': 'TOTAL',
        Tenant: `${rows.length} bill(s)`,
        Meter: '',
        Period: '',
        'Reading Date': '',
        Consumption: rows.reduce((s, b) => s + b.consumption, 0),
        Amount: totalAmount,
        Paid: totalPaid,
        Balance: totalBalance,
        'Payment Date': '',
        Mode: '',
        Reference: '',
        Status: '',
        'Due Date': '',
      })
      const ws = XLSX.utils.json_to_sheet(data)
      ws['!cols'] = [
        { wch: 18 },
        { wch: 28 },
        { wch: 14 },
        { wch: 12 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 22 },
        { wch: 18 },
        { wch: 20 },
        { wch: 12 },
        { wch: 12 },
      ]
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Water Bills')
      XLSX.writeFile(wb, `Water_Bills_${format(new Date(), 'yyyy-MM-dd')}.xlsx`)
    } catch (err) {
      console.error('Error exporting excel:', err)
      alert('Failed to export Excel file')
    }
  }

  const handleExportPDF = () => {
    const rows = filteredBills || []
    if (rows.length === 0) {
      alert('No bills to print')
      return
    }
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'legal' })
    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    let yPos = 12

    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.text('Water Bills', pageWidth / 2, yPos, { align: 'center' })
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text(getFilterLabel(), pageWidth / 2, yPos + 6, { align: 'center' })
    doc.setFontSize(8)
    doc.text(`Generated: ${format(new Date(), 'MMM dd, yyyy')}`, pageWidth / 2, yPos + 11, { align: 'center' })

    yPos = 26
    const headers = ['No.', 'Bill No.', 'Tenant', 'Period', 'Read Date', 'Cons.', 'Amount', 'Paid', 'Balance', 'Pay Date', 'Mode', 'Ref', 'Status']
    const colWidths = [8, 26, 42, 20, 24, 14, 24, 24, 24, 32, 22, 32, 22]
    let xPos = 10

    const fitText = (text: string, maxWidth: number): string => {
      const avail = maxWidth - 2
      if (doc.getTextWidth(text) <= avail) return text
      let t = text
      while (t.length > 0 && doc.getTextWidth(t + '...') > avail) t = t.slice(0, -1)
      return t ? t + '...' : ''
    }

    const drawHeader = () => {
      doc.setFillColor(30, 64, 175)
      doc.rect(8, yPos, pageWidth - 16, 8, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      xPos = 10
      headers.forEach((h, i) => {
        const colW = colWidths[i]
        const isNumeric = [5, 6, 7, 8].includes(i)
        const isCenter = [0].includes(i)
        if (isCenter) {
          doc.text(h, xPos + colW / 2, yPos + 5.5, { align: 'center' })
        } else if (isNumeric) {
          doc.text(h, xPos + colW - 1.5, yPos + 5.5, { align: 'right' })
        } else {
          doc.text(fitText(h, colW), xPos + 1, yPos + 5.5)
        }
        xPos += colW
      })
      doc.setTextColor(0, 0, 0)
      yPos += 8
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
    }

    const formatNum = (n: number): string => {
      return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }

    drawHeader()

    rows.forEach((b, index) => {
      if (yPos > pageHeight - 20) {
        doc.addPage('legal', 'landscape')
        yPos = 12
        drawHeader()
      }
      if (index % 2 === 0) {
        doc.setFillColor(240, 245, 250)
        doc.rect(8, yPos, pageWidth - 16, 6, 'F')
      }
      xPos = 10
      doc.text(String(index + 1), xPos + colWidths[0] / 2, yPos + 4.2, { align: 'center' })
      xPos += colWidths[0]
      doc.text(fitText(b.billNo, colWidths[1]), xPos + 1, yPos + 4.2)
      xPos += colWidths[1]
      doc.text(fitText(b.tenant?.fullName || '-', colWidths[2]), xPos + 1, yPos + 4.2)
      xPos += colWidths[2]
      doc.text(getPeriodLabel(b), xPos + 1, yPos + 4.2)
      xPos += colWidths[3]
      doc.text(getReadingDateLabel(b) || '-', xPos + 1, yPos + 4.2)
      xPos += colWidths[4]
      doc.text(`${b.consumption.toFixed(1)}`, xPos + colWidths[5] - 1.5, yPos + 4.2, { align: 'right' })
      xPos += colWidths[5]
      doc.text(formatNum(b.totalAmount), xPos + colWidths[6] - 1.5, yPos + 4.2, { align: 'right' })
      xPos += colWidths[6]
      doc.text(formatNum(b.amountPaid), xPos + colWidths[7] - 1.5, yPos + 4.2, { align: 'right' })
      xPos += colWidths[7]
      doc.text(formatNum(b.balance), xPos + colWidths[8] - 1.5, yPos + 4.2, { align: 'right' })
      xPos += colWidths[8]
      doc.text(fitText(getPaymentDatesLabel(b) || '-', colWidths[9]), xPos + 1, yPos + 4.2)
      xPos += colWidths[9]
      doc.text(fitText(getPaymentModesLabel(b) || '-', colWidths[10]), xPos + 1, yPos + 4.2)
      xPos += colWidths[10]
      doc.text(fitText(getPaymentRefsLabel(b) || '-', colWidths[11]), xPos + 1, yPos + 4.2)
      xPos += colWidths[11]
      doc.text(fitText(b.status, colWidths[12]), xPos + 1, yPos + 4.2)
      yPos += 6
    })

    if (yPos > pageHeight - 20) {
      doc.addPage('legal', 'landscape')
      yPos = 12
    }
    doc.setFont('helvetica', 'bold')
    xPos = 10
    doc.text(`TOTAL (${rows.length})`, xPos + 1, yPos + 4.2)
    xPos += colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4] + colWidths[5]
    doc.text(formatNum(totalAmount), xPos + colWidths[6] - 1.5, yPos + 4.2, { align: 'right' })
    xPos += colWidths[6]
    doc.text(formatNum(totalPaid), xPos + colWidths[7] - 1.5, yPos + 4.2, { align: 'right' })
    xPos += colWidths[7]
    doc.text(formatNum(totalBalance), xPos + colWidths[8] - 1.5, yPos + 4.2, { align: 'right' })

    doc.save(`Water_Bills_${format(new Date(), 'yyyy-MM-dd')}.pdf`)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold dark:text-white">Water Bills</h1>
        <div className="flex gap-2">
          <button
            onClick={handleExportExcel}
            disabled={isLoading || !filteredBills || filteredBills.length === 0}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            title="Export filtered bills to Excel"
          >
            <FileSpreadsheet className="w-4 h-4" /> Excel
          </button>
          <button
            onClick={handleExportPDF}
            disabled={isLoading || !filteredBills || filteredBills.length === 0}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            title="Download filtered bills table as PDF"
          >
            <FileDown className="w-4 h-4" /> PDF
          </button>
          <button
            onClick={() => {
              setGenMonth(currentMonth)
              setGenYear(currentYear)
              setGenRateId('')
              setGenDueDate('')
              setGenError('')
              setGenSuccess('')
              setShowGenerate(true)
            }}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <FileText className="w-4 h-4" /> Generate Bills
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500" />
          <input
            type="text"
            placeholder="Search bills..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600"
          />
        </div>
        <select value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)} className="px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600">
          <option value="">All Months</option>
          {MONTHS.map((m, i) => (
            <option key={i + 1} value={i + 1}>{m}</option>
          ))}
        </select>
        <select value={filterYear} onChange={(e) => setFilterYear(e.target.value)} className="px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600">
          <option value="">All Years</option>
          {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600">
          <option value="">All Status</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partial</option>
          <option value="OVERDUE">Overdue</option>
          <option value="DRAFT">Draft</option>
          <option value="VOID">Void</option>
        </select>
        <select value={filterTenant} onChange={(e) => setFilterTenant(e.target.value)} className="px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600">
          <option value="">All Tenants</option>
          {(tenants || []).map((t) => (
            <option key={t.id} value={t.id}>{t.fullName}</option>
          ))}
        </select>
      </div>

      {!isLoading && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
          <span className="font-medium dark:text-gray-300">
            {(filteredBills || []).length} bill(s)
            {!filterMonth && !filterYear ? ' — All Billing' : ''}
          </span>
          <span>
            Total: <span className="font-mono font-medium dark:text-white">₱{totalAmount.toFixed(2)}</span>
          </span>
          <span>
            Paid: <span className="font-mono font-medium text-green-600 dark:text-green-400">₱{totalPaid.toFixed(2)}</span>
          </span>
          <span>
            Balance: <span className="font-mono font-medium text-red-600 dark:text-red-400">₱{totalBalance.toFixed(2)}</span>
          </span>
        </div>
      )}

      {isLoading ? (
        <p className="text-gray-500 dark:text-gray-400">Loading...</p>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border overflow-hidden dark:bg-gray-900 dark:border-gray-700">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[1250px]">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-800">
                <th className="text-left px-4 py-3 font-medium text-sm dark:text-gray-300">Bill No.</th>
                <th className="text-left px-4 py-3 font-medium text-sm dark:text-gray-300">Tenant</th>
                <th className="text-center px-4 py-3 font-medium text-sm dark:text-gray-300">Period</th>
                <th className="text-right px-4 py-3 font-medium text-sm dark:text-gray-300">Consumption</th>
                <th className="text-right px-4 py-3 font-medium text-sm dark:text-gray-300">Amount</th>
                <th className="text-right px-4 py-3 font-medium text-sm dark:text-gray-300">Paid</th>
                <th className="text-right px-4 py-3 font-medium text-sm dark:text-gray-300">Balance</th>
                <th className="text-left px-4 py-3 font-medium text-sm dark:text-gray-300">Payment Date</th>
                <th className="text-left px-4 py-3 font-medium text-sm dark:text-gray-300">Mode</th>
                <th className="text-left px-4 py-3 font-medium text-sm dark:text-gray-300">Reference</th>
                <th className="text-center px-4 py-3 font-medium text-sm dark:text-gray-300">Status</th>
                <th className="text-right px-4 py-3 font-medium text-sm dark:text-gray-300">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y dark:divide-gray-700">
              {(filteredBills || []).map((bill) => (
                <tr
                  key={bill.id}
                  className="hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
                  onClick={() => setSelectedBill(bill)}
                >
                  <td className="px-4 py-3 font-mono text-sm font-medium dark:text-white">{bill.billNo}</td>
                  <td className="px-4 py-3 dark:text-gray-300">{bill.tenant?.fullName || '—'}</td>
                  <td className="px-4 py-3 text-center text-sm dark:text-gray-300">
                    <div className="font-medium dark:text-white">
                      {MONTHS[bill.billingMonth - 1]} {bill.billingYear}
                    </div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">
                      {bill.reading?.readingDate
                        ? `Read: ${format(new Date(bill.reading.readingDate), 'MMM dd, yyyy')}`
                        : '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono dark:text-gray-300">{bill.consumption.toFixed(1)} m³</td>
                  <td className="px-4 py-3 text-right font-mono font-medium dark:text-white">₱{bill.totalAmount.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right font-mono dark:text-gray-300">₱{bill.amountPaid.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold dark:text-white">₱{bill.balance.toFixed(2)}</td>
                  <td className="px-4 py-3 text-sm dark:text-gray-300">
                    {getSortedPayments(bill).length === 0 ? (
                      '—'
                    ) : (
                      getSortedPayments(bill).map((p) => (
                        <div key={p.id} className="whitespace-nowrap">
                          {format(new Date(p.paymentDate), 'MMM dd, yyyy')}
                        </div>
                      ))
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm dark:text-gray-300">
                    {getSortedPayments(bill).length === 0 ? (
                      '—'
                    ) : (
                      getSortedPayments(bill).map((p) => (
                        <div key={p.id} className="whitespace-nowrap">
                          {p.paymentMethod}
                        </div>
                      ))
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm dark:text-gray-300">
                    {getSortedPayments(bill).length === 0 ? (
                      '—'
                    ) : (
                      getSortedPayments(bill).map((p) => (
                        <div key={p.id} className="whitespace-nowrap font-mono text-xs">
                          {p.referenceNo || '—'}
                        </div>
                      ))
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusBadge(bill.status)}`}>
                      {bill.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={(e) => { e.stopPropagation(); openPayment(bill) }}
                      disabled={bill.status === 'PAID' || bill.status === 'VOID'}
                      className={`p-1.5 rounded-lg ${bill.status === 'PAID' || bill.status === 'VOID' ? 'text-gray-300 cursor-not-allowed dark:text-gray-600' : 'text-green-600 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-900/30'}`}
                      title="Record Payment"
                    >
                      <DollarSign className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); window.open(`/water/bills/${bill.id}/print`, '_blank') }}
                      className="p-1.5 text-gray-600 hover:bg-gray-50 rounded-lg dark:text-gray-400 dark:hover:bg-gray-800"
                      title="Print Bill"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                    {(bill.status === 'DRAFT' || bill.status === 'UNPAID') && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(bill) }}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg dark:text-red-400 dark:hover:bg-red-900/30"
                        title="Delete Bill"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {(!filteredBills || filteredBills.length === 0) && (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center text-gray-500 dark:text-gray-400">No bills found</td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Generate Bills Modal */}
      {showGenerate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl my-8 dark:bg-gray-900">
            <div className="p-6 border-b flex justify-between items-center bg-blue-600 text-white rounded-t-xl dark:border-gray-700">
              <h2 className="text-xl font-bold">Generate Water Bills</h2>
              <button onClick={() => setShowGenerate(false)}><XCircle className="w-6 h-6" /></button>
            </div>
            <div className="p-6 space-y-4">
              {genError && <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm dark:bg-red-900/30 dark:border-red-800 dark:text-red-400">{genError}</div>}
              {genSuccess && <div className="p-3 bg-green-50 border border-green-200 text-green-700 rounded-lg text-sm dark:bg-green-900/30 dark:border-green-800 dark:text-green-400">{genSuccess}</div>}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Month</label>
                  <select value={genMonth} onChange={(e) => setGenMonth(parseInt(e.target.value))} className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600">
                    {MONTHS.map((m, i) => (
                      <option key={i + 1} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Year</label>
                  <select value={genYear} onChange={(e) => setGenYear(parseInt(e.target.value))} className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600">
                    {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Rate *</label>
                <select value={genRateId} onChange={(e) => setGenRateId(e.target.value)} className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600">
                  <option value="">Select rate...</option>
                  {(rates || []).map((r) => (
                    <option key={r.id} value={r.id}>{r.name} ({r.rateType})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Due Date *</label>
                <input type="date" value={genDueDate} onChange={(e) => setGenDueDate(e.target.value)} className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600" />
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Bills will be generated for all active meters with readings in the selected period. Already-billed meters will be skipped.
              </p>
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setShowGenerate(false)} className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800">Cancel</button>
                <button onClick={handleGenerate} disabled={generateBills.isPending} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {generateBills.isPending ? 'Generating...' : 'Generate'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bill Detail Modal */}
      {selectedBill && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-xl w-full max-w-2xl shadow-xl my-8 dark:bg-gray-900">
            <div className="p-6 border-b flex justify-between items-center bg-blue-600 text-white rounded-t-xl dark:border-gray-700">
              <h2 className="text-xl font-bold">Bill {selectedBill.billNo}</h2>
              <button onClick={() => setSelectedBill(null)}><XCircle className="w-6 h-6" /></button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <h3 className="text-sm font-medium text-gray-500 mb-1 dark:text-gray-400">Tenant</h3>
                  <p className="font-medium dark:text-white">{selectedBill.tenant?.fullName || '—'}</p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{selectedBill.tenant?.unitNo || ''}</p>
                </div>
                <div className="text-right">
                  <h3 className="text-sm font-medium text-gray-500 mb-1 dark:text-gray-400">Status</h3>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusBadge(selectedBill.status)}`}>
                    {selectedBill.status}
                  </span>
                </div>
              </div>

              <div className="border-t pt-4 dark:border-gray-700">
                <h3 className="text-sm font-medium text-gray-500 mb-2 dark:text-gray-400">Reading Details</h3>
                <div className="grid grid-cols-4 gap-4 text-center">
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Previous</p>
                    <p className="font-mono font-bold dark:text-white">{selectedBill.previousReading.toFixed(1)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Current</p>
                    <p className="font-mono font-bold dark:text-white">{selectedBill.currentReading.toFixed(1)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Consumption</p>
                    <p className="font-mono font-bold text-blue-600 dark:text-blue-400">{selectedBill.consumption.toFixed(1)} m³</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Meter</p>
                    <p className="font-mono dark:text-gray-300">{selectedBill.meter?.meterNo || '—'}</p>
                  </div>
                </div>
              </div>

              <div className="border-t pt-4 dark:border-gray-700">
                <h3 className="text-sm font-medium text-gray-500 mb-2 dark:text-gray-400">Bill Summary</h3>
                <div className="space-y-2">
                  <div className="flex justify-between dark:text-gray-300">
                    <span>Billing Period</span>
                    <span>{MONTHS[selectedBill.billingMonth - 1]} {selectedBill.billingYear}</span>
                  </div>
                  <div className="flex justify-between dark:text-gray-300">
                    <span>Due Date</span>
                    <span>{format(new Date(selectedBill.dueDate), 'MMM dd, yyyy')}</span>
                  </div>
                  <div className="border-t pt-2 flex justify-between text-lg font-bold dark:border-gray-700 dark:text-white">
                    <span>Total Amount</span>
                    <span>₱{selectedBill.totalAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-green-600 dark:text-green-400">
                    <span>Paid</span>
                    <span>₱{selectedBill.amountPaid.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-xl font-bold dark:text-white">
                    <span>Balance</span>
                    <span className={selectedBill.balance > 0 ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}>
                      ₱{selectedBill.balance.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {selectedBill.payments && selectedBill.payments.length > 0 && (
                <div className="border-t pt-4 dark:border-gray-700">
                  <h3 className="text-sm font-medium text-gray-500 mb-2 dark:text-gray-400">Payment History</h3>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 dark:bg-gray-800">
                        <th className="text-left px-2 py-1 dark:text-gray-300">Date</th>
                        <th className="text-right px-2 py-1 dark:text-gray-300">Amount</th>
                        <th className="text-left px-2 py-1 dark:text-gray-300">Method</th>
                        <th className="text-left px-2 py-1 dark:text-gray-300">Reference</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedBill.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-2 py-1 dark:text-gray-300">{format(new Date(p.paymentDate), 'MMM dd, yyyy')}</td>
                          <td className="px-2 py-1 text-right font-mono dark:text-gray-300">₱{p.amount.toFixed(2)}</td>
                          <td className="px-2 py-1 dark:text-gray-300">{p.paymentMethod}</td>
                          <td className="px-2 py-1 dark:text-gray-300">{p.referenceNo || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex gap-3 pt-4 border-t dark:border-gray-700">
                {selectedBill.status !== 'PAID' && selectedBill.status !== 'VOID' && (
                  <button
                    onClick={() => { setSelectedBill(null); openPayment(selectedBill) }}
                    className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                  >
                    Record Payment
                  </button>
                )}
                <button
                  onClick={() => { window.open(`/water/bills/${selectedBill.id}/print`, '_blank') }}
                  className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50 flex items-center justify-center gap-2 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <Printer className="w-4 h-4" /> Print
                </button>
                {(selectedBill.status === 'DRAFT' || selectedBill.status === 'UNPAID') && (
                  <button onClick={() => handleVoid(selectedBill.id)} className="px-4 py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/30">
                    Void
                  </button>
                )}
                {(selectedBill.status === 'DRAFT' || selectedBill.status === 'UNPAID') && (
                  <button onClick={() => handleDelete(selectedBill)} className="px-4 py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/30">
                    Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {showPayment && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl my-8 dark:bg-gray-900">
            <div className="p-6 border-b flex justify-between items-center bg-green-600 text-white rounded-t-xl dark:border-gray-700">
              <h2 className="text-xl font-bold">Record Payment</h2>
              <button onClick={() => setShowPayment(false)}><XCircle className="w-6 h-6" /></button>
            </div>
            <form onSubmit={handlePayment} className="p-6 space-y-4">
              {payError && <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm dark:bg-red-900/30 dark:border-red-800 dark:text-red-400">{payError}</div>}
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Amount *</label>
                <input
                  type="number"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-lg font-bold dark:bg-gray-800 dark:text-white dark:border-gray-600"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Payment Date *</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Payment Method</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600">
                  <option value="CASH">Cash</option>
                  <option value="CHECK">Check</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Reference No.</label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:text-white dark:border-gray-600"
                  placeholder="Check #, OR #, etc."
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setShowPayment(false)} className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800">
                  Cancel
                </button>
                <button type="submit" disabled={createPayment.isPending} className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                  {createPayment.isPending ? 'Processing...' : 'Pay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
