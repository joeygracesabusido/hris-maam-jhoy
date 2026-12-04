'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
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

interface ThirteenthMonthRow {
  employeeId: string;
  employeeNumber: number | null;
  fullName: string;
  basicSalaryEarned: number;
  thirteenthMonthPay: number;
}

export default function ThirteenthMonthPayPage() {
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, index) => currentYear - index);
  const [year, setYear] = useState(currentYear);
  const [rows, setRows] = useState<ThirteenthMonthRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadRows() {
      setLoading(true);
      setError('');

      try {
        const data = await api.get<ThirteenthMonthRow[]>('/api/payroll/13th-month', {
          params: { year: String(year) },
        });
        if (!cancelled) setRows(data);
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
                {rows.map((row) => (
                  <TableRow key={row.employeeId}>
                    <TableCell>
                      <div className="font-medium">{row.fullName}</div>
                      <div className="text-sm text-muted-foreground">
                        {row.employeeNumber ?? '—'}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCurrency(row.basicSalaryEarned)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatCurrency(row.thirteenthMonthPay)}
                    </TableCell>
                  </TableRow>
                ))}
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
