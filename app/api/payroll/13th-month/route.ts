import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getRequestSession } from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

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

export async function GET(request: Request) {
  try {
    const { userRole } = await getRequestSession(request);

    if (userRole !== 'ADMIN' && userRole !== 'HR') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const parsedYear = searchParams.get('year')
      ? Number.parseInt(searchParams.get('year') as string, 10)
      : Number.NaN;
    const year = Number.isInteger(parsedYear) ? parsedYear : new Date().getFullYear();

    const payrolls = await prisma.payroll.findMany({
      where: { year },
      select: {
        employeeId: true,
        month: true,
        basicSalary: true,
        lateDeduction: true,
      },
    });

    const employeeIds = [...new Set(payrolls.map((payroll) => payroll.employeeId))];
    const employees = await prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: {
        id: true,
        fullName: true,
        employeeNumber: true,
      },
    });
    const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));

    const monthlyByEmployee = new Map<string, Map<number, number>>();
    for (const payroll of payrolls) {
      if (!monthlyByEmployee.has(payroll.employeeId)) {
        monthlyByEmployee.set(payroll.employeeId, new Map());
      }
      const months = monthlyByEmployee.get(payroll.employeeId)!;
      // Late = unpaid time (no work, no pay), so the 13th-month base is the basic
      // salary ACTUALLY EARNED: basicSalary minus the late deduction (PD 851 / DOLE).
      const earned = (payroll.basicSalary ?? 0) - (payroll.lateDeduction ?? 0);
      months.set(payroll.month, (months.get(payroll.month) ?? 0) + earned);
    }

    const rows: ThirteenthMonthRow[] = [...monthlyByEmployee.entries()]
      .map(([employeeId, months]) => {
        const employee = employeeMap.get(employeeId);
        const monthly: ThirteenthMonthMonth[] = Array.from({ length: 12 }, (_, index) => ({
          month: index + 1,
          basicSalary: months.get(index + 1) ?? 0,
        }));
        const basicSalaryEarned = monthly.reduce((sum, entry) => sum + entry.basicSalary, 0);

        return {
          employeeId,
          employeeNumber: employee?.employeeNumber ?? null,
          fullName: employee?.fullName ?? 'Unknown',
          monthly,
          monthsEarned: monthly.filter((entry) => entry.basicSalary > 0).length,
          basicSalaryEarned,
          thirteenthMonthPay: Math.round((basicSalaryEarned / 12) * 100) / 100,
        };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    return NextResponse.json(rows);
  } catch (error) {
    console.error('13th month pay error:', error);
    return NextResponse.json({ error: 'Failed to compute 13th month pay' }, { status: 500 });
  }
}
