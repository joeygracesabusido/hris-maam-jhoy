import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getRequestSession } from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

interface ThirteenthMonthRow {
  employeeId: string;
  employeeNumber: number | null;
  fullName: string;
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

    const grouped = await prisma.payroll.groupBy({
      by: ['employeeId'],
      where: { year },
      _sum: { basicSalary: true },
    });

    const employeeIds = grouped.map((row) => row.employeeId);
    const employees = await prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: {
        id: true,
        fullName: true,
        employeeNumber: true,
      },
    });
    const employeeMap = new Map(employees.map((employee) => [employee.id, employee]));

    const rows: ThirteenthMonthRow[] = grouped
      .map((row) => {
        const employee = employeeMap.get(row.employeeId);
        const basicSalaryEarned = row._sum.basicSalary ?? 0;
        return {
          employeeId: row.employeeId,
          employeeNumber: employee?.employeeNumber ?? null,
          fullName: employee?.fullName ?? 'Unknown',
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
