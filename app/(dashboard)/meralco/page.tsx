'use client'

import { useState } from 'react'
import { FileText, XCircle, Trash2, FileSpreadsheet, FileDown, Search, DollarSign, X } from 'lucide-react'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import { format } from 'date-fns'
import {
  useMeralcoBills,
  useCreateMeralcoBill,
  useUpdateMeralcoBill,
  useDeleteMeralcoBill,
  useCreateMeralcoPayment,
} from '@/hooks/use-meralco'
import type { MeralcoBill } from '@/hooks/use-meralco'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const formatCurrency = (value: number): string =>
  `₱${(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const inputClass =
  'w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 dark:border-gray-700 dark:text-white text-sm'

export default function MeralcoBillsPage() {
  const currentDate = new Date()
  const [filterMonth, setFilterMonth] = useState('')
  const [filterYear, setFilterYear] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [searchTerm, setSearchTerm] = useState('')

  const [showCreate, setShowCreate] = useState(false)
  const [formAccount, setFormAccount] = useState('')
  const [formMonth, setFormMonth] = useState(currentDate.getUTCMonth() + 1)
  const [formYear, setFormYear] = useState(currentDate.getUTCFullYear())
  const [formKwh, setFormKwh] = useState('')
  const [formAmount, setFormAmount] = useState('')
  const [formDueDate, setFormDueDate] = useState('')
  const [formStatementDate, setFormStatementDate] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [formError, setFormError] = useState('')

  const [paymentBill, setPaymentBill] = useState<MeralcoBill | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payDate, setPayDate] = useState(currentDate.toISOString().split('T')[0])
  const [payMethod, setPayMethod] = useState('CASH')
  const [payRef, setPayRef] = useState('')
  const [payError, setPayError] = useState('')

  const filters: Record<string, string> = {}
  if (filterMonth) filters.month = filterMonth
  if (filterYear) filters.year = filterYear
  if (filterStatus) filters.status = filterStatus

  const { data: bills, isLoading } = useMeralcoBills(filters)
  const createBill = useCreateMeralcoBill()
  const updateBill = useUpdateMeralcoBill()
  const deleteBill = useDeleteMeralcoBill()
  const createPayment = useCreateMeralcoPayment()

  const filteredBills = bills?.filter((bill) => {
    if (!searchTerm) return true
    const term = searchTerm.toLowerCase()
    return bill.billNo.toLowerCase().includes(term) || bill.accountNo.toLowerCase().includes(term)
  })

  const totalAmount = (filteredBills || []).reduce((sum, bill) => sum + bill.totalAmount, 0)
  const totalPaid = (filteredBills || []).reduce((sum, bill) => sum + bill.amountPaid, 0)
  const totalBalance = (filteredBills || []).reduce((sum, bill) => sum + bill.balance, 0)

  const getPeriodLabel = (bill: MeralcoBill): string =>
    `${MONTHS[bill.billingMonth - 1] || ''} ${bill.billingYear}`.trim()

  const getSortedPayments = (bill: MeralcoBill) =>
    [...(bill.payments || [])].sort(
      (a, b) => new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
    )

  const getPaymentLabel = (bill: MeralcoBill, field: 'date' | 'method' | 'reference'): string => {
    const payments = getSortedPayments(bill)
    if (payments.length === 0) return ''
    return payments
      .map((payment) => {
        if (field === 'date') return format(new Date(payment.paymentDate), 'MMM dd, yyyy')
        if (field === 'method') return payment.paymentMethod
        return payment.referenceNo || '-'
      })
      .join('; ')
  }

  const getFilterLabel = (): string => {
    const parts: string[] = []
    if (filterMonth) parts.push(MONTHS[parseInt(filterMonth, 10) - 1] || filterMonth)
    if (filterYear) parts.push(filterYear)
    if (filterStatus) parts.push(filterStatus)
    if (searchTerm) parts.push(`Search: ${searchTerm}`)
    return parts.length > 0 ? parts.join(' | ') : 'All Billing'
  }

  const getStatusClass = (status: string): string => {
    const classes: Record<string, string> = {
      UNPAID: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
      PARTIAL: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
      PAID: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
      VOID: 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
    }
    return classes[status] || 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
  }

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    setFormError('')
    if (!formAccount.trim() || !formAmount || parseFloat(formAmount) <= 0 || !formDueDate) {
      setFormError('Account, amount greater than 0, and due date are required')
      return
    }
    try {
      await createBill.mutateAsync({
        accountNo: formAccount.trim(),
        billingMonth: formMonth,
        billingYear: formYear,
        kwh: formKwh ? parseFloat(formKwh) : 0,
        totalAmount: parseFloat(formAmount),
        dueDate: formDueDate,
        statementDate: formStatementDate || undefined,
        notes: formNotes || undefined,
      })
      setShowCreate(false)
      setFormAccount('')
      setFormKwh('')
      setFormAmount('')
      setFormNotes('')
    } catch (error: unknown) {
      setFormError((error as { message?: string })?.message || 'Failed to create bill')
    }
  }

  const openPayment = (bill: MeralcoBill) => {
    if (bill.status === 'PAID' || bill.status === 'VOID') return
    setPaymentBill(bill)
    setPayAmount(String(bill.balance))
    setPayDate(new Date().toISOString().split('T')[0])
    setPayMethod('CASH')
    setPayRef('')
    setPayError('')
  }

  const handlePayment = async (event: React.FormEvent) => {
    event.preventDefault()
    setPayError('')
    if (!paymentBill || !payAmount || parseFloat(payAmount) <= 0) {
      setPayError('Amount must be greater than 0')
      return
    }
    try {
      await createPayment.mutateAsync({
        billId: paymentBill.id,
        amount: parseFloat(payAmount),
        paymentDate: payDate,
        paymentMethod: payMethod,
        referenceNo: payRef || undefined,
      })
      setPaymentBill(null)
    } catch (error: unknown) {
      setPayError((error as { message?: string })?.message || 'Failed to record payment')
    }
  }

  const handleVoid = async (bill: MeralcoBill) => {
    if (!confirm(`Void bill ${bill.billNo}? A reversing journal entry will be posted.`)) return
    try {
      await updateBill.mutateAsync({ id: bill.id, data: { status: 'VOID' } })
    } catch (error: unknown) {
      alert((error as { message?: string })?.message || 'Failed to void bill')
    }
  }

  const handleDelete = async (bill: MeralcoBill) => {
    if (!confirm(`Delete bill ${bill.billNo}? This also deletes its journal entry.`)) return
    try {
      await deleteBill.mutateAsync(bill.id)
    } catch (error: unknown) {
      alert((error as { message?: string })?.message || 'Failed to delete bill')
    }
  }

  const handleExportExcel = () => {
    const rows = filteredBills || []
    if (rows.length === 0) {
      alert('No bills to export')
      return
    }
    const data = rows.map((bill) => ({
      'Bill No.': bill.billNo,
      'Account No.': bill.accountNo,
      Period: getPeriodLabel(bill),
      kWh: bill.kwh,
      Amount: bill.totalAmount,
      Paid: bill.amountPaid,
      Balance: bill.balance,
      'Payment Date': getPaymentLabel(bill, 'date'),
      Mode: getPaymentLabel(bill, 'method'),
      Reference: getPaymentLabel(bill, 'reference'),
      Status: bill.status,
      'Due Date': format(new Date(bill.dueDate), 'yyyy-MM-dd'),
    }))
    data.push({
      'Bill No.': 'TOTAL',
      'Account No.': `${rows.length} bill(s)`,
      Period: '',
      kWh: rows.reduce((sum, bill) => sum + bill.kwh, 0),
      Amount: totalAmount,
      Paid: totalPaid,
      Balance: totalBalance,
      'Payment Date': '',
      Mode: '',
      Reference: '',
      Status: '',
      'Due Date': '',
    })
    const worksheet = XLSX.utils.json_to_sheet(data)
    worksheet['!cols'] = [
      { wch: 18 },
      { wch: 20 },
      { wch: 12 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 26 },
      { wch: 18 },
      { wch: 24 },
      { wch: 12 },
      { wch: 12 },
    ]
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Meralco Bills')
    XLSX.writeFile(workbook, `Meralco_Bills_${format(new Date(), 'yyyy-MM-dd')}.xlsx`)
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
    doc.text('Meralco Bills', pageWidth / 2, yPos, { align: 'center' })
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text(getFilterLabel(), pageWidth / 2, yPos + 6, { align: 'center' })
    doc.setFontSize(8)
    doc.text(`Generated: ${format(new Date(), 'MMM dd, yyyy')}`, pageWidth / 2, yPos + 11, {
      align: 'center',
    })

    yPos = 26
    const headers = [
      'No.',
      'Bill No.',
      'Account',
      'Period',
      'kWh',
      'Amount',
      'Paid',
      'Balance',
      'Pay Date',
      'Mode',
      'Ref',
      'Status',
    ]
    const colWidths = [8, 30, 30, 18, 16, 24, 24, 24, 28, 20, 28, 20]
    let xPos = 10

    const fitText = (text: string, maxWidth: number): string => {
      const available = maxWidth - 2
      if (doc.getTextWidth(text) <= available) return text
      let shortened = text
      while (shortened.length > 0 && doc.getTextWidth(`${shortened}...`) > available) {
        shortened = shortened.slice(0, -1)
      }
      return shortened ? `${shortened}...` : ''
    }

    const drawHeader = () => {
      doc.setFillColor(30, 64, 175)
      doc.rect(8, yPos, pageWidth - 16, 8, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      xPos = 10
      headers.forEach((header, index) => {
        const width = colWidths[index]
        if (index === 0) {
          doc.text(header, xPos + width / 2, yPos + 5.5, { align: 'center' })
        } else if ([4, 5, 6, 7].includes(index)) {
          doc.text(header, xPos + width - 1.5, yPos + 5.5, { align: 'right' })
        } else {
          doc.text(fitText(header, width), xPos + 1, yPos + 5.5)
        }
        xPos += width
      })
      doc.setTextColor(0, 0, 0)
      yPos += 8
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
    }

    const formatNum = (value: number): string =>
      value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

    drawHeader()
    rows.forEach((bill, index) => {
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
      const values = [
        String(index + 1),
        bill.billNo,
        bill.accountNo,
        getPeriodLabel(bill),
        bill.kwh.toFixed(1),
        formatNum(bill.totalAmount),
        formatNum(bill.amountPaid),
        formatNum(bill.balance),
        getPaymentLabel(bill, 'date') || '-',
        getPaymentLabel(bill, 'method') || '-',
        getPaymentLabel(bill, 'reference') || '-',
        bill.status,
      ]
      values.forEach((value, columnIndex) => {
        const width = colWidths[columnIndex]
        if (columnIndex === 0) doc.text(value, xPos + width / 2, yPos + 4.2, { align: 'center' })
        else if ([4, 5, 6, 7].includes(columnIndex))
          doc.text(value, xPos + width - 1.5, yPos + 4.2, { align: 'right' })
        else doc.text(fitText(value, width), xPos + 1, yPos + 4.2)
        xPos += width
      })
      yPos += 6
    })

    if (yPos > pageHeight - 20) {
      doc.addPage('legal', 'landscape')
      yPos = 12
    }
    doc.setFont('helvetica', 'bold')
    xPos = 10
    doc.text(`TOTAL (${rows.length})`, xPos + 1, yPos + 4.2)
    xPos += colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4]
    doc.text(formatNum(totalAmount), xPos + colWidths[5] - 1.5, yPos + 4.2, { align: 'right' })
    xPos += colWidths[5]
    doc.text(formatNum(totalPaid), xPos + colWidths[6] - 1.5, yPos + 4.2, { align: 'right' })
    xPos += colWidths[6]
    doc.text(formatNum(totalBalance), xPos + colWidths[7] - 1.5, yPos + 4.2, { align: 'right' })

    doc.save(`Meralco_Bills_${format(new Date(), 'yyyy-MM-dd')}.pdf`)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold dark:text-white">Meralco Bills</h1>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportExcel}
            disabled={isLoading || !filteredBills?.length}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-50 dark:text-white dark:border-gray-700 dark:hover:bg-gray-800"
          >
            <FileSpreadsheet className="w-4 h-4" /> Excel
          </button>
          <button
            onClick={handleExportPDF}
            disabled={isLoading || !filteredBills?.length}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-50 dark:text-white dark:border-gray-700 dark:hover:bg-gray-800"
          >
            <FileDown className="w-4 h-4" /> PDF
          </button>
          <button
            onClick={() => {
              setFormError('')
              setShowCreate(true)
            }}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <FileText className="w-4 h-4" /> Add Bill
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
          <input
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Search bill or account"
            className="pl-9 pr-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 dark:text-white text-sm"
          />
        </div>
        <select value={filterMonth} onChange={(event) => setFilterMonth(event.target.value)} className={inputClass}>
          <option value="">All Months</option>
          {MONTHS.map((month, index) => (
            <option key={month} value={index + 1}>
              {month}
            </option>
          ))}
        </select>
        <input
          type="number"
          value={filterYear}
          onChange={(event) => setFilterYear(event.target.value)}
          placeholder="All Years"
          className={`${inputClass} w-32`}
        />
        <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)} className={inputClass}>
          <option value="">All Status</option>
          <option value="UNPAID">Unpaid</option>
          <option value="PARTIAL">Partial</option>
          <option value="PAID">Paid</option>
          <option value="VOID">Void</option>
        </select>
      </div>

      <div className="flex flex-wrap gap-6 p-4 bg-white dark:bg-gray-900 border rounded-xl dark:border-gray-700">
        <span className="font-medium dark:text-white">
          {(filteredBills || []).length} bill(s) <span className="text-gray-400">— {getFilterLabel()}</span>
        </span>
        <span className="dark:text-white">Total: {formatCurrency(totalAmount)}</span>
        <span className="dark:text-white">Paid: {formatCurrency(totalPaid)}</span>
        <span className="dark:text-white">Balance: {formatCurrency(totalBalance)}</span>
      </div>

      <div className="bg-white dark:bg-gray-900 border rounded-xl overflow-hidden dark:border-gray-700">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1200px] text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
              <tr>
                <th className="text-left px-3 py-3">Bill No.</th>
                <th className="text-left px-3 py-3">Account</th>
                <th className="text-left px-3 py-3">Period</th>
                <th className="text-right px-3 py-3">kWh</th>
                <th className="text-right px-3 py-3">Amount</th>
                <th className="text-right px-3 py-3">Paid</th>
                <th className="text-right px-3 py-3">Balance</th>
                <th className="text-left px-3 py-3">Payment Date</th>
                <th className="text-left px-3 py-3">Mode</th>
                <th className="text-left px-3 py-3">Reference</th>
                <th className="text-center px-3 py-3">Status</th>
                <th className="text-center px-3 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="dark:text-white">
              {isLoading ? (
                <tr>
                  <td colSpan={12} className="px-3 py-6 text-center text-gray-500">
                    Loading...
                  </td>
                </tr>
              ) : !filteredBills?.length ? (
                <tr>
                  <td colSpan={12} className="px-3 py-6 text-center text-gray-500">
                    No Meralco bills found.
                  </td>
                </tr>
              ) : (
                filteredBills.map((bill) => (
                  <tr key={bill.id} className="border-t dark:border-gray-700">
                    <td className="px-3 py-3 font-medium">{bill.billNo}</td>
                    <td className="px-3 py-3">{bill.accountNo}</td>
                    <td className="px-3 py-3">{getPeriodLabel(bill)}</td>
                    <td className="px-3 py-3 text-right">{bill.kwh.toFixed(1)}</td>
                    <td className="px-3 py-3 text-right">{formatCurrency(bill.totalAmount)}</td>
                    <td className="px-3 py-3 text-right">{formatCurrency(bill.amountPaid)}</td>
                    <td className="px-3 py-3 text-right">{formatCurrency(bill.balance)}</td>
                    <td className="px-3 py-3">{getPaymentLabel(bill, 'date') || '—'}</td>
                    <td className="px-3 py-3">{getPaymentLabel(bill, 'method') || '—'}</td>
                    <td className="px-3 py-3">{getPaymentLabel(bill, 'reference') || '—'}</td>
                    <td className="px-3 py-3 text-center">
                      <span className={`px-2 py-1 rounded text-xs ${getStatusClass(bill.status)}`}>
                        {bill.status}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-center gap-2">
                        <button
                          onClick={() => openPayment(bill)}
                          disabled={bill.status === 'PAID' || bill.status === 'VOID'}
                          title="Record payment"
                          className="text-green-600 disabled:opacity-30"
                        >
                          <DollarSign className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleVoid(bill)}
                          disabled={bill.status === 'VOID'}
                          title="Void bill"
                          className="text-amber-600 disabled:opacity-30"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDelete(bill)} title="Delete bill" className="text-red-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg space-y-3 rounded-xl bg-white p-6 dark:bg-gray-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold dark:text-white">Add Meralco Bill</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="dark:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              className={inputClass}
              placeholder="Meralco account number"
              value={formAccount}
              onChange={(event) => setFormAccount(event.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                className={inputClass}
                value={formMonth}
                onChange={(event) => setFormMonth(parseInt(event.target.value, 10))}
              >
                {MONTHS.map((month, index) => (
                  <option key={month} value={index + 1}>
                    {month}
                  </option>
                ))}
              </select>
              <input
                className={inputClass}
                type="number"
                value={formYear}
                onChange={(event) => setFormYear(parseInt(event.target.value, 10) || currentDate.getUTCFullYear())}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                className={inputClass}
                type="number"
                step="0.01"
                placeholder="kWh (optional)"
                value={formKwh}
                onChange={(event) => setFormKwh(event.target.value)}
              />
              <input
                className={inputClass}
                type="number"
                step="0.01"
                placeholder="Total amount"
                value={formAmount}
                onChange={(event) => setFormAmount(event.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm dark:text-white">
                Due date
                <input
                  className={inputClass}
                  type="date"
                  value={formDueDate}
                  onChange={(event) => setFormDueDate(event.target.value)}
                />
              </label>
              <label className="text-sm dark:text-white">
                Statement date
                <input
                  className={inputClass}
                  type="date"
                  value={formStatementDate}
                  onChange={(event) => setFormStatementDate(event.target.value)}
                />
              </label>
            </div>
            <textarea
              className={inputClass}
              placeholder="Notes (optional)"
              value={formNotes}
              onChange={(event) => setFormNotes(event.target.value)}
            />
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <button type="submit" className="w-full py-2 bg-blue-600 text-white rounded-lg">
              Save Bill
            </button>
          </form>
        </div>
      )}

      {paymentBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handlePayment}
            className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 dark:bg-gray-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold dark:text-white">Pay {paymentBill.billNo}</h2>
              <button type="button" onClick={() => setPaymentBill(null)} className="dark:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-500">Balance: {formatCurrency(paymentBill.balance)}</p>
            <input
              className={inputClass}
              type="number"
              step="0.01"
              value={payAmount}
              onChange={(event) => setPayAmount(event.target.value)}
            />
            <input
              className={inputClass}
              type="date"
              value={payDate}
              onChange={(event) => setPayDate(event.target.value)}
            />
            <select className={inputClass} value={payMethod} onChange={(event) => setPayMethod(event.target.value)}>
              <option value="CASH">Cash</option>
              <option value="CHECK">Check</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="ONLINE">Online</option>
            </select>
            <input
              className={inputClass}
              placeholder="Reference no. (optional)"
              value={payRef}
              onChange={(event) => setPayRef(event.target.value)}
            />
            {payError && <p className="text-sm text-red-600">{payError}</p>}
            <button type="submit" className="w-full py-2 bg-green-600 text-white rounded-lg">
              Record Payment
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
