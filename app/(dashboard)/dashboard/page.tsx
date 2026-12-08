'use client';

import { useState, useEffect } from 'react';
import { useDashboardStats } from '@/hooks/use-dashboard';
import { useTenants, useBills } from '@/hooks/use-water';
import type { WaterBill } from '@/hooks/use-water';
import { Users, DollarSign, Clock, TrendingUp, UserMinus, CheckCircle, AlertCircle, FileSpreadsheet, FileDown, Droplets } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { format } from 'date-fns';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface Stats {
  totalEmployees: number;
  presentToday: number;
  onLeaveToday: number;
  absentPerDepartment: {
    name: string;
    absent: number;
    total: number;
  }[];
  personalStats?: {
    isPresent: boolean;
    isOnLeave: boolean;
    employeeName: string | undefined;
    department: string | undefined;
  };
}

export default function DashboardPage() {
  const { data: stats, isLoading } = useDashboardStats();
  const [userRole, setUserRole] = useState('');

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const cookies = document.cookie.split(';').reduce((acc, cookie) => {
      const [key, value] = cookie.trim().split('=');
      acc[key] = value;
      return acc;
    }, {} as Record<string, string>);
    setUserRole(cookies.userRole || '');
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
      </div>
    );
  }

  // EMPLOYEE role view
  if (userRole === 'EMPLOYEE' && stats?.personalStats) {
    const { isPresent, isOnLeave, employeeName, department } = stats.personalStats;
    
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Dashboard</h1>
          <p className="text-gray-500">Welcome back, {employeeName}!</p>
        </div>

        {/* Personal Status Card */}
        <Card className="shadow-sm border">
          <CardHeader className="p-6 border-b">
            <CardTitle className="text-lg font-semibold">Today&apos;s Status</CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <div className="flex items-center justify-between p-6 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-lg">
              <div className="flex items-center gap-4">
                {isPresent ? (
                  <div className="p-3 bg-green-500 rounded-full">
                    <CheckCircle className="w-8 h-8 text-white" />
                  </div>
                ) : isOnLeave ? (
                  <div className="p-3 bg-orange-500 rounded-full">
                    <DollarSign className="w-8 h-8 text-white" />
                  </div>
                ) : (
                  <div className="p-3 bg-red-500 rounded-full">
                    <AlertCircle className="w-8 h-8 text-white" />
                  </div>
                )}
                <div>
                  <p className="text-2xl font-bold text-gray-900">
                    {isPresent ? 'Present Today' : isOnLeave ? 'On Leave' : 'Not Yet Clocked In'}
                  </p>
                  <p className="text-sm text-gray-500">{department || 'Unassigned Department'}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Admin roles view
  const summaryStats = [
    { label: 'Total Employees', value: stats?.totalEmployees.toString() || '0', icon: Users, color: 'bg-blue-500' },
    { label: 'Present Today', value: stats?.presentToday.toString() || '0', icon: Clock, color: 'bg-green-500' },
    { label: 'On Leave Today', value: stats?.onLeaveToday.toString() || '0', icon: UserMinus, color: 'bg-orange-500' },
    { label: 'Total Absents', value: (stats?.totalEmployees || 0) - (stats?.presentToday || 0) + '', icon: TrendingUp, color: 'bg-purple-500' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500">Welcome back! Here&apos;s what&apos;s happening today.</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {summaryStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="bg-white rounded-xl p-6 shadow-sm border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{stat.label}</p>
                  <p className="text-2xl font-bold mt-1">{stat.value}</p>
                </div>
                <div className={`p-3 rounded-lg ${stat.color}`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <TenantBillsCard />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Absent per Department */}
        <Card className="shadow-sm border">
          <CardHeader className="p-6 border-b">
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <UserMinus className="w-5 h-5 text-red-500" />
              Employee Absent per Department
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <div className="space-y-4">
              {stats?.absentPerDepartment.map((dept) => (
                <div key={dept.name} className="flex flex-col gap-1">
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-medium text-gray-700">{dept.name}</span>
                    <span className="text-gray-500">
                      {dept.absent} / {dept.total} absent
                    </span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-500 ${
                        (dept.absent / dept.total) > 0.5 ? 'bg-red-500' : 
                        (dept.absent / dept.total) > 0.2 ? 'bg-yellow-500' : 'bg-green-500'
                      }`}
                      style={{ width: `${(dept.absent / dept.total) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
              {stats?.absentPerDepartment.length === 0 && (
                <p className="text-center text-gray-500 py-4">No department data available.</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Legend / Breakdown */}
        <Card className="shadow-sm border">
          <CardHeader className="p-6 border-b">
            <CardTitle className="text-lg font-semibold">Attendance Overview</CardTitle>
          </CardHeader>
          <CardContent className="p-6">
             <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between p-4 bg-green-50 border border-green-100 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded-full bg-green-500" />
                    <span className="text-sm font-medium text-green-900">Present</span>
                  </div>
                  <span className="text-xl font-bold text-green-900">{stats?.presentToday}</span>
                </div>
                
                <div className="flex items-center justify-between p-4 bg-orange-50 border border-orange-100 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded-full bg-orange-500" />
                    <span className="text-sm font-medium text-orange-900">On Leave (Approved)</span>
                  </div>
                  <span className="text-xl font-bold text-orange-900">{stats?.onLeaveToday}</span>
                </div>

                <div className="flex items-center justify-between p-4 bg-red-50 border border-red-100 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded-full bg-red-500" />
                    <span className="text-sm font-medium text-red-900">Unaccounted (No log)</span>
                  </div>
                  <span className="text-xl font-bold text-red-900">
                    {Math.max(0, (stats?.totalEmployees || 0) - (stats?.presentToday || 0) - (stats?.onLeaveToday || 0))}
                  </span>
                </div>
              </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function TenantBillsCard() {
  const [tenantId, setTenantId] = useState('');
  const { data: tenants } = useTenants();
  const { data: bills, isLoading } = useBills(tenantId ? { tenantId } : undefined);

  const rows = bills || [];
  const selectedTenant = tenants?.find((t) => t.id === tenantId);
  const totalAmount = rows.reduce((sum, b) => sum + b.totalAmount, 0);
  const totalPaid = rows.reduce((sum, b) => sum + b.amountPaid, 0);
  const totalBalance = rows.reduce((sum, b) => sum + b.balance, 0);

  const periodLabel = (b: WaterBill) => `${MONTHS[b.billingMonth - 1]} ${b.billingYear}`;
  const money = (n: number) => n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const filterLabel = selectedTenant ? selectedTenant.fullName : 'All Tenants';
  const fileBase = `Tenant_Water_Bills_${selectedTenant ? selectedTenant.fullName.replace(/[^\w]+/g, '_') : 'All'}_${format(new Date(), 'yyyy-MM-dd')}`;

  const handleExportExcel = () => {
    if (rows.length === 0) return alert('No bills to export');
    try {
      const data = rows.map((b) => ({
        'Bill No.': b.billNo,
        Tenant: b.tenant?.fullName || '',
        Meter: b.meter?.meterNo || '',
        Period: periodLabel(b),
        Consumption: b.consumption,
        Amount: b.totalAmount,
        Paid: b.amountPaid,
        Balance: b.balance,
        Status: b.status,
        'Due Date': b.dueDate ? format(new Date(b.dueDate), 'yyyy-MM-dd') : '',
      }));
      data.push({
        'Bill No.': 'TOTAL',
        Tenant: `${rows.length} bill(s)`,
        Meter: '',
        Period: '',
        Consumption: rows.reduce((sum, b) => sum + b.consumption, 0),
        Amount: totalAmount,
        Paid: totalPaid,
        Balance: totalBalance,
        Status: '',
        'Due Date': '',
      });
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Tenant Bills');
      XLSX.writeFile(wb, `${fileBase}.xlsx`);
    } catch (err) {
      console.error('Error exporting excel:', err);
      alert('Failed to export Excel file');
    }
  };

  const handlePrintPDF = () => {
    if (rows.length === 0) return alert('No bills to print');
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'legal' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const headers = ['No.', 'Bill No.', 'Tenant', 'Period', 'Cons.', 'Amount', 'Paid', 'Balance', 'Status'];
    const colWidths = [10, 34, 86, 26, 22, 38, 38, 38, 28];
    const marginX = 10;
    const rowHeight = 6;
    let y = 12;

    const fitText = (text: string, maxWidth: number): string => {
      const avail = maxWidth - 2;
      if (doc.getTextWidth(text) <= avail) return text;
      let t = text;
      while (t.length > 0 && doc.getTextWidth(t + '...') > avail) t = t.slice(0, -1);
      return t ? t + '...' : '';
    };

    const drawHeader = () => {
      doc.setFillColor(30, 64, 175);
      doc.rect(marginX - 2, y, pageWidth - 2 * (marginX - 2), 8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      let x = marginX;
      headers.forEach((h, i) => {
        if (i === 0) doc.text(h, x + colWidths[i] / 2, y + 5.5, { align: 'center' });
        else if ([4, 5, 6, 7].includes(i)) doc.text(h, x + colWidths[i] - 1.5, y + 5.5, { align: 'right' });
        else doc.text(h, x + 1, y + 5.5);
        x += colWidths[i];
      });
      doc.setTextColor(0, 0, 0);
      y += 8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
    };

    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Tenant Water Bills', pageWidth / 2, y, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(filterLabel, pageWidth / 2, y + 6, { align: 'center' });
    doc.setFontSize(8);
    doc.text(`Generated: ${format(new Date(), 'MMM dd, yyyy HH:mm')}`, pageWidth / 2, y + 11, { align: 'center' });
    y = 26;

    drawHeader();

    rows.forEach((b, index) => {
      if (y > pageHeight - 20) {
        doc.addPage('legal', 'landscape');
        y = 12;
        drawHeader();
      }
      if (index % 2 === 0) {
        doc.setFillColor(240, 245, 250);
        doc.rect(marginX - 2, y, pageWidth - 2 * (marginX - 2), rowHeight, 'F');
      }
      let x = marginX;
      doc.text(String(index + 1), x + colWidths[0] / 2, y + 4.2, { align: 'center' });
      x += colWidths[0];
      doc.text(fitText(b.billNo, colWidths[1]), x + 1, y + 4.2);
      x += colWidths[1];
      doc.text(fitText(b.tenant?.fullName || '-', colWidths[2]), x + 1, y + 4.2);
      x += colWidths[2];
      doc.text(periodLabel(b), x + 1, y + 4.2);
      x += colWidths[3];
      doc.text(b.consumption.toFixed(1), x + colWidths[4] - 1.5, y + 4.2, { align: 'right' });
      x += colWidths[4];
      doc.text(money(b.totalAmount), x + colWidths[5] - 1.5, y + 4.2, { align: 'right' });
      x += colWidths[5];
      doc.text(money(b.amountPaid), x + colWidths[6] - 1.5, y + 4.2, { align: 'right' });
      x += colWidths[6];
      doc.text(money(b.balance), x + colWidths[7] - 1.5, y + 4.2, { align: 'right' });
      x += colWidths[7];
      doc.text(fitText(b.status, colWidths[8]), x + 1, y + 4.2);
      y += rowHeight;
    });

    if (y > pageHeight - 20) {
      doc.addPage('legal', 'landscape');
      y = 12;
    }
    doc.setFont('helvetica', 'bold');
    let x = marginX;
    doc.text(`TOTAL (${rows.length})`, x + 1, y + 4.2);
    x += colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4];
    doc.text(money(totalAmount), x + colWidths[5] - 1.5, y + 4.2, { align: 'right' });
    x += colWidths[5];
    doc.text(money(totalPaid), x + colWidths[6] - 1.5, y + 4.2, { align: 'right' });
    x += colWidths[6];
    doc.text(money(totalBalance), x + colWidths[7] - 1.5, y + 4.2, { align: 'right' });

    doc.autoPrint();
    window.open(String(doc.output('bloburl')), '_blank');
  };

  return (
    <Card className="shadow-sm border">
      <CardHeader className="p-6 border-b">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Droplets className="w-5 h-5 text-blue-500" />
            Tenant Water Bills
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className="px-3 py-2 border rounded-lg text-sm dark:bg-gray-800 dark:text-white dark:border-gray-600"
            >
              <option value="">All Tenants</option>
              {(tenants || []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}{t.unitNo ? ` (${t.unitNo})` : ''}
                </option>
              ))}
            </select>
            <button
              onClick={handleExportExcel}
              disabled={rows.length === 0}
              className="flex items-center gap-2 px-4 py-2 border rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
              title="Export displayed bills to Excel"
            >
              <FileSpreadsheet className="w-4 h-4" /> Excel
            </button>
            <button
              onClick={handlePrintPDF}
              disabled={rows.length === 0}
              className="flex items-center gap-2 px-4 py-2 border rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
              title="Print the displayed bills as PDF"
            >
              <FileDown className="w-4 h-4" /> PDF Print
            </button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <p className="p-6 text-gray-500">Loading bills...</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-center text-gray-500">No bills found for {filterLabel}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 dark:bg-gray-800">
                  <th className="text-left px-4 py-3 font-medium">Bill No.</th>
                  <th className="text-left px-4 py-3 font-medium">Tenant</th>
                  <th className="text-left px-4 py-3 font-medium">Period</th>
                  <th className="text-right px-4 py-3 font-medium">Consumption</th>
                  <th className="text-right px-4 py-3 font-medium">Amount</th>
                  <th className="text-right px-4 py-3 font-medium">Paid</th>
                  <th className="text-right px-4 py-3 font-medium">Balance</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id} className="border-t hover:bg-gray-50 dark:hover:bg-gray-800">
                    <td className="px-4 py-2 font-medium">{b.billNo}</td>
                    <td className="px-4 py-2">{b.tenant?.fullName || '-'}</td>
                    <td className="px-4 py-2">{periodLabel(b)}</td>
                    <td className="px-4 py-2 text-right">{b.consumption.toFixed(1)}</td>
                    <td className="px-4 py-2 text-right">{money(b.totalAmount)}</td>
                    <td className="px-4 py-2 text-right">{money(b.amountPaid)}</td>
                    <td className="px-4 py-2 text-right">{money(b.balance)}</td>
                    <td className="px-4 py-2">{b.status}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-gray-50 font-semibold dark:bg-gray-800">
                  <td className="px-4 py-3" colSpan={4}>TOTAL ({rows.length} bills)</td>
                  <td className="px-4 py-3 text-right">{money(totalAmount)}</td>
                  <td className="px-4 py-3 text-right">{money(totalPaid)}</td>
                  <td className="px-4 py-3 text-right">{money(totalBalance)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
