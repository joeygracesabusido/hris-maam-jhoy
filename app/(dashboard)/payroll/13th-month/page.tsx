'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, FileDown, FileSpreadsheet, Loader2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api-client';

interface ThirteenthMonthMonth {
  month: number;
  basicSalary: number;
}

interface ThirteenthMonthRow {
  employeeId: string;
  employeeNumber: number | null;
  fullName: string;
  monthly: ThirteenthMonthMonth[];
  monthsEarned: number;
  basicSalaryEarned: number;
  thirteenthMonthPay: number;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export default function ThirteenthMonthPayPage() {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, index) => currentYear - index);
  const [year, setYear] = useState(currentYear);
  const [rows, setRows] = useState<ThirteenthMonthRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedEmployeeId, setExpandedEmployeeId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadRows() {
      setLoading(true);
      setError('');

      try {
        const data = await api.get<ThirteenthMonthRow[]>('/api/payroll/13th-month', {
          params: { year: String(year) },
        });
        if (!cancelled) {
          setRows(data);
          setExpandedEmployeeId(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load 13th month pay');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadRows();

    return () => {
      cancelled = true;
    };
  }, [year]);

  const totalBasicSalary = rows.reduce((sum, row) => sum + row.basicSalaryEarned, 0);
  const totalThirteenthMonthPay = rows.reduce((sum, row) => sum + row.thirteenthMonthPay, 0);
  const selectedRow = rows.find((row) => row.employeeId === expandedEmployeeId) ?? null;

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(amount);

  const exportExcel = () => {
    if (rows.length === 0) return;

    try {
      const summaryRows: Array<{
        'No.': number | string;
        'Employee No.': number | string;
        'Employee Name': string;
        'Basic Salary Earned': number;
        '13th Month Pay': number;
      }> = rows.map((row, index) => ({
        'No.': index + 1,
        'Employee No.': row.employeeNumber ?? '',
        'Employee Name': row.fullName,
        'Basic Salary Earned': row.basicSalaryEarned,
        '13th Month Pay': row.thirteenthMonthPay,
      }));
      summaryRows.push({
        'No.': '',
        'Employee No.': '',
        'Employee Name': 'TOTAL',
        'Basic Salary Earned': totalBasicSalary,
        '13th Month Pay': totalThirteenthMonthPay,
      });
      const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
      summarySheet['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 35 }, { wch: 20 }, { wch: 18 }];

      const monthlyRows = rows.flatMap((row) =>
        row.monthly.map((entry) => ({
          'Employee No.': row.employeeNumber ?? '',
          'Employee Name': row.fullName,
          Month: MONTH_NAMES[entry.month - 1],
          'Basic Salary Earned': entry.basicSalary,
          '13th Month Share': entry.basicSalary / 12,
        }))
      );
      const monthlySheet = XLSX.utils.json_to_sheet(monthlyRows);
      monthlySheet['!cols'] = [{ wch: 12 }, { wch: 35 }, { wch: 10 }, { wch: 20 }, { wch: 18 }];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, summarySheet, '13th Month Pay');
      XLSX.utils.book_append_sheet(workbook, monthlySheet, 'Monthly Breakdown');
      XLSX.writeFile(workbook, `13th_Month_Pay_${year}.xlsx`);
    } catch (err) {
      console.error('Error exporting excel:', err);
    }
  };

  const exportPdf = () => {
    if (rows.length === 0) return;

    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'legal' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const fmt = (amount: number) =>
        amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('13th Month Pay Report', 10, 14);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(120, 120, 120);
      doc.text(
        `Year: ${year}    Generated: ${new Date().toLocaleDateString('en-PH', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })}`,
        10,
        20
      );
      doc.setTextColor(0, 0, 0);

      const headers = ['No.', 'Employee No.', 'Employee Name', 'Basic Salary Earned', '13th Month Pay'];
      const colWidths = [12, 26, 82, 42, 42];
      const numericCols = [3, 4];

      const fitText = (text: string, maxWidth: number): string => {
        const available = maxWidth - 2;
        if (doc.getTextWidth(text) <= available) return text;
        let truncated = text;
        while (truncated.length > 0 && doc.getTextWidth(truncated + '...') > available) {
          truncated = truncated.slice(0, -1);
        }
        return truncated ? `${truncated}...` : '';
      };

      let yPos = 26;

      const drawTableHeader = () => {
        doc.setFillColor(240, 240, 240);
        doc.rect(10, yPos, pageWidth - 20, 7, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        let xPos = 10;
        headers.forEach((header, colIndex) => {
          if (numericCols.includes(colIndex)) {
            doc.text(header, xPos + colWidths[colIndex] - 1.5, yPos + 5, { align: 'right' });
          } else {
            doc.text(header, xPos + 1, yPos + 5);
          }
          xPos += colWidths[colIndex];
        });
        doc.setFont('helvetica', 'normal');
        yPos += 7;
      };

      const drawRow = (cells: string[]) => {
        let xPos = 10;
        cells.forEach((cell, colIndex) => {
          if (numericCols.includes(colIndex)) {
            doc.text(cell, xPos + colWidths[colIndex] - 1.5, yPos + 5, { align: 'right' });
          } else {
            doc.text(fitText(cell, colWidths[colIndex]), xPos + 1, yPos + 5);
          }
          xPos += colWidths[colIndex];
        });
        yPos += 6;
      };

      drawTableHeader();

      rows.forEach((row, index) => {
        if (yPos > pageHeight - 20) {
          doc.addPage('legal', 'portrait');
          yPos = 12;
          drawTableHeader();
        }
        drawRow([
          String(index + 1),
          row.employeeNumber === null ? '—' : String(row.employeeNumber),
          row.fullName,
          fmt(row.basicSalaryEarned),
          fmt(row.thirteenthMonthPay),
        ]);
      });

      if (yPos > pageHeight - 20) {
        doc.addPage('legal', 'portrait');
        yPos = 12;
        drawTableHeader();
      }
      doc.setFont('helvetica', 'bold');
      drawRow(['', '', 'TOTAL', fmt(totalBasicSalary), fmt(totalThirteenthMonthPay)]);

      doc.save(`13th_Month_Pay_${year}.pdf`);
    } catch (err) {
      console.error('Error exporting pdf:', err);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>13th Month Pay</CardTitle>
          <CardDescription>
            Basic salary only, excluding overtime, holiday pay, and allowances.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <label htmlFor="year" className="text-sm font-medium">
              Year
            </label>
            <select
              id="year"
              value={year}
              onChange={(event) => setYear(Number(event.target.value))}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              {years.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <button
              onClick={exportExcel}
              disabled={loading || rows.length === 0}
              className="flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel
            </button>
            <button
              onClick={exportPdf}
              disabled={loading || rows.length === 0}
              className="flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileDown className="h-4 w-4" />
              PDF
            </button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payroll records found for this year.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead className="text-right">Basic Salary Earned</TableHead>
                  <TableHead className="text-right">13th Month Pay</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const isExpanded = expandedEmployeeId === row.employeeId;

                  return (
                    <TableRow
                      key={row.employeeId}
                      className="cursor-pointer"
                      onClick={() => setExpandedEmployeeId(isExpanded ? null : row.employeeId)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          )}
                          <div>
                            <div className="font-medium">{row.fullName}</div>
                            <div className="text-sm text-muted-foreground">
                              {row.employeeNumber ?? '—'}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {formatCurrency(row.basicSalaryEarned)}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(row.thirteenthMonthPay)}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {selectedRow && (
                  <TableRow>
                    <TableCell colSpan={3} className="bg-muted/30">
                      <div className="rounded-md border bg-background p-4">
                        <div className="mb-3 text-sm text-muted-foreground">
                          13th month pay = total basic salary earned ÷ 12
                        </div>
                        <div className="mb-2 text-sm">
                          <span className="font-medium">Total basic salary earned:</span>{' '}
                          {formatCurrency(selectedRow.basicSalaryEarned)}
                        </div>
                        <div className="mb-4 text-sm">
                          <span className="font-medium">13th month pay:</span>{' '}
                          {formatCurrency(selectedRow.basicSalaryEarned)} ÷ 12 ={' '}
                          {formatCurrency(selectedRow.thirteenthMonthPay)}
                        </div>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Month</TableHead>
                              <TableHead className="text-right">Basic Salary Earned</TableHead>
                              <TableHead className="text-right">13th Month Share</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {selectedRow.monthly.map((entry) => (
                              <TableRow key={entry.month}>
                                <TableCell>{MONTH_NAMES[entry.month - 1]}</TableCell>
                                <TableCell className="text-right">
                                  {formatCurrency(entry.basicSalary)}
                                </TableCell>
                                <TableCell className="text-right">
                                  {formatCurrency(entry.basicSalary / 12)}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                        <div className="mt-3 text-sm text-muted-foreground">
                          Months earned: {selectedRow.monthsEarned}
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right">{formatCurrency(totalBasicSalary)}</TableCell>
                  <TableCell className="text-right font-semibold">
                    {formatCurrency(totalThirteenthMonthPay)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
