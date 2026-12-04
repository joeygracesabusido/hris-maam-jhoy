'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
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
