/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useState, useEffect } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Plus, Trash2, Scale, FileText, Search, Edit, Download, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import * as XLSX from 'xlsx';
import { api } from '@/lib/api-client';
import { useBranch } from '@/lib/branch-context';
import { BranchSelector } from '@/components/branch-selector';

interface JournalLine {
  accountId: string;
  accountName: string;
  subsidiaryLedgerId: string;
  debit: number | string;
  credit: number | string;
  memo: string;
}

interface JournalEntry {
  id: string;
  date: string;
  description: string;
  reference: string | null;
  branchId?: string | null;
  lines: any[];
}

interface JournalListResponse {
  entries: JournalEntry[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

// Centralized query keys so invalidations stay in sync if the keys are ever renamed.
const journalKeys = {
  all: ['journal'] as const,
  list: (branchId: string | null, page: number, search: string) =>
    ['journal', 'list', branchId, page, search] as const,
  accounts: (branchId: string | null) => ['journal', 'accounts', branchId] as const,
  subsidiaries: (branchId: string | null) => ['journal', 'subsidiaries', branchId] as const,
};

// Stored timestamps represent Manila wall time in UTC. Format in the Manila
// timezone so the date never shifts by a day in non-Philippine browser timezones.
function formatManilaDate(iso: string | Date): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-US', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function JournalPage() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [viewEntry, setViewEntry] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    description: '',
    reference: '',
    lines: [
      { accountId: '', accountName: '', subsidiaryLedgerId: '', debit: '', credit: '', memo: '' },
      { accountId: '', accountName: '', subsidiaryLedgerId: '', debit: '', credit: '', memo: '' },
    ],
  });
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();
  const branchId = selectedBranch?.id ?? null;

  // Reset to page 1 whenever the user changes branches (keep UI state, not server state).
  useEffect(() => {
    setPage(1);
  }, [branchId]);

  // Debounce the search input so we don't hammer the API on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // --- Queries ---
  const entriesQuery = useQuery({
    queryKey: journalKeys.list(branchId, page, debouncedSearch),
    queryFn: async ({ signal }): Promise<JournalListResponse> => {
      const params: Record<string, string> = {};
      if (branchId) params.branchId = branchId;
      params.page = page.toString();
      params.pageSize = pageSize.toString();
      if (debouncedSearch) params.search = debouncedSearch;
      return api.get('/api/accounting/journal', { params, signal });
    },
    // Keep the previous page visible while the next one loads (no blank table).
    placeholderData: keepPreviousData,
  });

  const accountsQuery = useQuery<any[]>({
    queryKey: journalKeys.accounts(branchId),
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (branchId) params.branchId = branchId;
      return api.get<any[]>('/api/accounting/accounts', { params, signal });
    },
  });

  const subsidiariesQuery = useQuery<any[]>({
    queryKey: journalKeys.subsidiaries(branchId),
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (branchId) params.branchId = branchId;
      return api.get<any[]>('/api/accounting/subsidiary-ledgers', { params, signal });
    },
  });

  // Convenience derivations — keeps the JSX below identical to the original.
  const entries = entriesQuery.data?.entries ?? [];
  const total = entriesQuery.data?.pagination?.total ?? 0;
  const totalPages = entriesQuery.data?.pagination?.totalPages ?? 1;
  const accounts: any[] = [...(accountsQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const subsidiaryLedgers: any[] = subsidiariesQuery.data ?? [];
  // The table only needs the entries query; accounts/subsidiaries feed the form.
  const loading = entriesQuery.isPending;

  // Clamp the page when the result set shrinks (deletes, filters, another user's edits).
  useEffect(() => {
    if (!entriesQuery.isPending && !entriesQuery.isPlaceholderData && page > totalPages) {
      setPage(totalPages || 1);
    }
  }, [page, totalPages, entriesQuery.isPending, entriesQuery.isPlaceholderData]);

  // --- Row selection & Excel export ---
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      const allSelectedOnPage = entries.length > 0 && entries.every(e => next.has(e.id));
      if (allSelectedOnPage) {
        entries.forEach(e => next.delete(e.id));
      } else {
        entries.forEach(e => next.add(e.id));
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  // Fetch every journal entry matching the current filters (branch + search) across all pages.
  async function fetchAllMatching(): Promise<JournalEntry[]> {
    const all: JournalEntry[] = [];
    const exportPageSize = 100;
    const baseParams: Record<string, string> = {};
    if (branchId) baseParams.branchId = branchId;
    if (debouncedSearch) baseParams.search = debouncedSearch;
    baseParams.pageSize = exportPageSize.toString();

    const firstPage = await api.get<JournalListResponse>('/api/accounting/journal', {
      params: { ...baseParams, page: '1' },
    });
    all.push(...firstPage.entries);
    for (let p = 2; p <= firstPage.pagination.totalPages; p++) {
      const pageRes = await api.get<JournalListResponse>('/api/accounting/journal', {
        params: { ...baseParams, page: p.toString() },
      });
      all.push(...pageRes.entries);
    }
    return all;
  }

  // Select every entry matching the current filters (across all pages).
  const selectAllMatching = async () => {
    try {
      const all = await fetchAllMatching();
      setSelectedIds(new Set(all.map(e => e.id)));
      toast.success(`Selected ${all.length} journal entries`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to select all records');
    }
  };

  async function exportToExcel() {
    try {
      // If rows are selected, export exactly those; otherwise export everything matching the filters.
      let rowsToExport: JournalEntry[];
      if (selectedIds.size > 0) {
        const all = await fetchAllMatching();
        rowsToExport = all.filter(e => selectedIds.has(e.id));
      } else {
        rowsToExport = await fetchAllMatching();
      }

      if (rowsToExport.length === 0) {
        toast.error('No journal entries to export');
        return;
      }

      // General Journal format: one row per journal line.
      const data: Record<string, string | number>[] = [];
      for (const entry of rowsToExport) {
        const entryLines = (entry.lines || []) as any[];
        const lines = entryLines.length > 0
          ? entryLines
          : [{ account: null, subsidiaryLedger: null, debit: 0, credit: 0, memo: '' }];
        for (const line of lines) {
          data.push({
            Date: formatManilaDate(entry.date),
            Reference: entry.reference || '',
            Description: entry.description,
            Account: line.account ? `${line.account.code} - ${line.account.name}` : 'Unknown Account',
            Subsidiary: line.subsidiaryLedger ? line.subsidiaryLedger.entityName : '',
            Memo: line.memo || '',
            Debit: line.debit || 0,
            Credit: line.credit || 0,
          });
        }
      }

      const ws = XLSX.utils.json_to_sheet(data);
      ws['!cols'] = [
        { wch: 12 }, // Date
        { wch: 18 }, // Reference
        { wch: 40 }, // Description
        { wch: 40 }, // Account
        { wch: 24 }, // Subsidiary
        { wch: 24 }, // Memo
        { wch: 16 }, // Debit
        { wch: 16 }, // Credit
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'General Journal');
      XLSX.writeFile(wb, `journal_${new Date().toISOString().split('T')[0]}.xlsx`);
      toast.success(`Exported ${rowsToExport.length} journal entr${rowsToExport.length === 1 ? 'y' : 'ies'} to Excel`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to export journal');
    }
  }

  // --- Mutations ---
  const saveEntry = useMutation({
    mutationFn: async (vars: { id: string | null; body: any }) => {
      if (vars.id) {
        return api.patch('/api/accounting/journal', { ...vars.body, id: vars.id, branchId });
      }
      return api.post('/api/accounting/journal', { ...vars.body, branchId });
    },
    onSuccess: (_, vars) => {
      toast.success(vars.id ? 'Journal entry updated' : 'Journal entry posted');
      setIsDialogOpen(false);
      setEditingId(null);
      setFormData({
        date: new Date().toISOString().split('T')[0],
        description: '',
        reference: '',
        lines: [
          { accountId: '', accountName: '', subsidiaryLedgerId: '', debit: '', credit: '', memo: '' },
          { accountId: '', accountName: '', subsidiaryLedgerId: '', debit: '', credit: '', memo: '' },
        ],
      });
      // Invalidate any list that might be affected (current branch and any other branch view).
      queryClient.invalidateQueries({ queryKey: journalKeys.all });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save journal entry');
    },
  });

  // On query error, surface it in the console the same way the original did.
  useEffect(() => {
    if (entriesQuery.error) console.error('Error fetching data:', entriesQuery.error);
  }, [entriesQuery.error]);

  const addLine = () => {
    setFormData({
      ...formData,
      lines: [...formData.lines, { accountId: '', accountName: '', subsidiaryLedgerId: '', debit: '', credit: '', memo: '' }],
    });
  };

  const removeLine = (index: number) => {
    const newLines = formData.lines.filter((_, i) => i !== index);
    setFormData({ ...formData, lines: newLines });
  };

  const updateLine = (index: number, field: keyof JournalLine, value: any) => {
    const newLines = [...formData.lines];
    newLines[index] = { ...newLines[index], [field]: value };

    // Update account name if accountId changed
    if (field === 'accountId') {
      const account = accounts.find(a => a.id === value);
      newLines[index].accountName = account ? account.name : '';
      // Clear subsidiary if account doesn't have it
      if (!account?.hasSubsidiaryLedger) {
        newLines[index].subsidiaryLedgerId = '';
      }
    }

    setFormData({ ...formData, lines: newLines });
    };

    const handleEdit = (entry: any) => {
    setEditingId(entry.id);
    setFormData({
      date: new Date(entry.date).toISOString().split('T')[0],
      description: entry.description,
      reference: entry.reference || '',
      lines: entry.lines.map((l: any) => ({
        accountId: l.accountId,
        accountName: l.account?.name || '',
        subsidiaryLedgerId: l.subsidiaryLedgerId || '',
        debit: l.debit || '',
        credit: l.credit || '',
        memo: l.memo || '',
      })),
    });
    setIsDialogOpen(true);
    };

    async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const hasDebitOrCredit = formData.lines.some(l => l.debit || l.credit);
    if (!hasDebitOrCredit) {
      toast.error('Please enter at least one debit or credit amount');
      return;
    }

    // Validation errors and success side effects are handled inside the mutation
    // (toast, form reset, cache invalidation). The mutation's onSuccess also
    // closes the dialog and clears editingId.
    saveEntry.mutate({ id: editingId, body: formData });
    }


  const totalDebit = formData.lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0);
  const totalCredit = formData.lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;
  const hasAnyValue = formData.lines.some(l => l.debit || l.credit);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Journal Entries</h1>
          <p className="text-muted-foreground">Record and manage your double-entry transactions</p>
        </div>
        <div className="flex items-center gap-2">
          <BranchSelector />
          <Dialog open={isDialogOpen} onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) {
            setEditingId(null);
            setFormData({
              date: new Date().toISOString().split('T')[0],
              description: '',
              reference: '',
              lines: [
                { accountId: '', accountName: '', subsidiaryLedgerId: '', debit: '', credit: '', memo: '' },
                { accountId: '', accountName: '', subsidiaryLedgerId: '', debit: '', credit: '', memo: '' },
              ],
            });
          }
        }}>
          <DialogTrigger asChild>
            <Button className="flex items-center gap-2" onClick={() => setEditingId(null)}>
              <Plus className="w-4 h-4" />
              New Entry
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-6xl max-h-[90vh] flex flex-col p-0">
            <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
              <DialogTitle>{editingId ? 'Edit Journal Entry' : 'Post Journal Entry'}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-lg">
              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
                <div className="grid grid-cols-3 gap-6">
                <div className="space-y-2">
                  <Label className="text-base">Date</Label>
                  <Input type="date" className="h-11 text-base" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} required />
                </div>
                <div className="space-y-2 col-span-2">
                  <Label className="text-base">Description</Label>
                  <Input placeholder="Reason for transaction" className="h-11 text-base" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} required />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="text-base">Reference #</Label>
                  <Input placeholder="Invoice # or Bill #" className="h-11 text-base" value={formData.reference} onChange={e => setFormData({...formData, reference: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <Label className="text-base">Balance Check</Label>
                  <div className={`flex items-center gap-2 p-2.5 rounded-md border ${isBalanced ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
                    <Scale className="w-5 h-5" />
                    <span className="text-base font-bold">
                      {isBalanced ? 'Balanced' : `Out of Balance: ₱${(totalDebit - totalCredit).toFixed(2)}`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <Label className="text-lg font-bold">Transaction Lines</Label>
                  <Button type="button" variant="outline" size="sm" onClick={addLine} className="flex items-center gap-2 h-10 px-4">
                    <Plus className="w-4 h-4" /> Add Line
                  </Button>
                </div>
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-[300px] text-base font-bold">Account</TableHead>
                        <TableHead className="w-[280px] text-base font-bold">Subsidiary</TableHead>
                        <TableHead className="w-[160px] text-base font-bold">Debit</TableHead>
                        <TableHead className="w-[160px] text-base font-bold">Credit</TableHead>
                        <TableHead className="text-base font-bold">Memo</TableHead>
                        <TableHead className="w-12"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {formData.lines.map((line, index) => {
                        const selectedAccount = accounts.find(a => a.id === line.accountId);
                        const filteredSubsidiaries = subsidiaryLedgers.filter(sl => 
                          sl.accountId === line.accountId || (selectedAccount?.subsidiaryType && sl.entityType === selectedAccount.subsidiaryType)
                        );

                        return (
                          <TableRow key={index} className="hover:bg-muted/30">
                            <TableCell>
                              <select
                                className="w-full h-11 rounded-md border border-input bg-background px-3 py-1 text-base focus:ring-2 focus:ring-primary"
                                value={line.accountId}
                                onChange={e => updateLine(index, 'accountId', e.target.value)}
                                required
                              >
                                <option value="">Select Account...</option>
                                {accounts.map(acc => (
                                  <option key={acc.id} value={acc.id}>{acc.code} - {acc.name}</option>
                                ))}
                              </select>
                            </TableCell>
                            <TableCell>
                              {selectedAccount?.hasSubsidiaryLedger ? (
                                <select
                                  className="w-full h-11 rounded-md border border-input bg-background px-3 py-1 text-base focus:ring-2 focus:ring-primary"
                                  value={line.subsidiaryLedgerId}
                                  onChange={e => updateLine(index, 'subsidiaryLedgerId', e.target.value)}
                                  required
                                >
                                  <option value="">Select Subsidiary...</option>
                                  {filteredSubsidiaries.map(sl => (
                                    <option key={sl.id} value={sl.id}>{sl.entityCode} - {sl.entityName}</option>
                                  ))}
                                </select>
                              ) : (
                                <div className="text-sm text-muted-foreground px-3 italic">Not required</div>
                              )}
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                className="h-11 text-base font-semibold text-primary"
                                value={line.debit}
                                onChange={e => updateLine(index, 'debit', e.target.value)}
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                className="h-11 text-base font-semibold text-primary"
                                value={line.credit}
                                onChange={e => updateLine(index, 'credit', e.target.value)}
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                placeholder="Optional note"
                                className="h-11 text-base"
                                value={line.memo}
                                onChange={e => updateLine(index, 'memo', e.target.value)}
                              />
                            </TableCell>
                            <TableCell>
                              <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => removeLine(index)} disabled={formData.lines.length <= 2}>
                                <Trash2 className="w-5 h-5 text-muted-foreground hover:text-destructive" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
              </div>

              <DialogFooter className="gap-4 border-t px-6 py-4 shrink-0 bg-background">
                <Button variant="outline" className="h-11 px-8 text-base" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                <Button type="submit" className="h-11 px-8 text-base font-bold" disabled={!isBalanced || !hasAnyValue || saveEntry.isPending}>
                  {saveEntry.isPending ? 'Saving…' : (editingId ? 'Update Transaction' : 'Post Transaction')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      </div>

      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-6xl">
          <DialogHeader>
            <DialogTitle className="text-2xl">View Journal Entry</DialogTitle>
          </DialogHeader>
          {viewEntry && (
            <div className="space-y-6 pt-4">
              <div className="grid grid-cols-3 gap-6 bg-muted/50 p-6 rounded-lg">
                <div>
                  <p className="text-base text-muted-foreground mb-1">Date</p>
                  <p className="text-lg font-bold">{formatManilaDate(viewEntry.date)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-base text-muted-foreground mb-1">Description</p>
                  <p className="text-lg font-bold">{viewEntry.description}</p>
                </div>
                <div>
                  <p className="text-base text-muted-foreground mb-1">Reference #</p>
                  <p className="text-lg font-bold font-mono">{viewEntry.reference || 'N/A'}</p>
                </div>
              </div>

              <div className="border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="text-base font-bold">Account</TableHead>
                      <TableHead className="text-base font-bold">Subsidiary</TableHead>
                      <TableHead className="text-base font-bold">Memo</TableHead>
                      <TableHead className="text-right text-base font-bold">Debit</TableHead>
                      <TableHead className="text-right text-base font-bold">Credit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(viewEntry.lines || []).map((line: any, idx: number) => (
                      <TableRow key={idx} className="hover:bg-muted/10">
                        <TableCell className="font-bold text-base py-4">
                          {line.account?.name || 'Unknown Account'} {line.account?.code ? `(${line.account.code})` : ''}
                        </TableCell>
                        <TableCell>
                          {line.subsidiaryLedger ? (
                            <div className="text-base">
                              <span className="font-bold text-primary">{line.subsidiaryLedger.entityName}</span>
                              <span className="text-muted-foreground ml-1 text-sm">({line.subsidiaryLedger.entityCode})</span>
                            </div>
                          ) : '-'}
                        </TableCell>
                        <TableCell className="text-base">{line.memo || '-'}</TableCell>
                        <TableCell className="text-right text-lg font-bold text-primary">{line.debit > 0 ? `₱${line.debit.toLocaleString()}` : '-'}</TableCell>
                        <TableCell className="text-right text-lg font-bold text-primary">{line.credit > 0 ? `₱${line.credit.toLocaleString()}` : '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex justify-end gap-12 px-6 py-4 bg-muted/20 rounded-md font-bold text-xl">
                <span>Total:</span>
                <span className="w-32 text-right">₱{(viewEntry.lines || []).reduce((sum: number, l: any) => sum + (l.debit || 0), 0).toLocaleString()}</span>
                <span className="w-32 text-right">₱{(viewEntry.lines || []).reduce((sum: number, l: any) => sum + (l.credit || 0), 0).toLocaleString()}</span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button className="h-11 px-8 text-base font-bold" onClick={() => setIsViewDialogOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div className="flex items-center gap-3">
            <CardTitle>Journal History</CardTitle>
            {entriesQuery.isFetching && !entriesQuery.isPending && (
              <span className="text-xs text-muted-foreground">Refreshing…</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="relative w-72">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by description or ref..."
                className="pl-8"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <Button variant="outline" className="flex items-center gap-2" onClick={exportToExcel}>
              <Download className="w-4 h-4" />
              Export Excel
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {entriesQuery.isError && (
            <div className="mb-4 flex items-center justify-between rounded-md border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">
              <span>Failed to load journal entries.</span>
              <Button variant="link" size="sm" className="text-destructive" onClick={() => entriesQuery.refetch()}>
                Retry
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-gray-300 cursor-pointer"
                    checked={entries.length > 0 && entries.every(e => selectedIds.has(e.id))}
                    onChange={toggleSelectPage}
                    title="Select all on this page"
                  />
                </TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Total Debit/Credit</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8">Loading entries...</TableCell>
                </TableRow>
              ) : entries.length === 0 ? (
                entriesQuery.isError ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-destructive">
                      Could not load entries — use Retry above.
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No journal entries found.
                    </TableCell>
                  </TableRow>
                )
              ) : (
                entries.map(entry => {
                  const totalDebit = (entry.lines || []).reduce((sum: number, l: any) => sum + (l.debit || 0), 0);
                  const totalCredit = (entry.lines || []).reduce((sum: number, l: any) => sum + (l.credit || 0), 0);
                  const isSelected = selectedIds.has(entry.id);
                  return (
                    <TableRow key={entry.id} className={isSelected ? 'bg-muted/50' : ''}>
                      <TableCell>
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-gray-300 cursor-pointer"
                          checked={isSelected}
                          onChange={() => toggleSelect(entry.id)}
                        />
                      </TableCell>
                      <TableCell>{formatManilaDate(entry.date)}</TableCell>
                      <TableCell className="font-mono text-sm">{entry.reference || '-'}</TableCell>
                      <TableCell>{entry.description}</TableCell>
                      <TableCell className="text-right font-medium">
                      <span className={Math.abs(totalDebit - totalCredit) < 0.01 ? 'text-green-600' : 'text-red-600'}>
                        ₱{totalDebit.toLocaleString()} / ₱{totalCredit.toLocaleString()}
                      </span>
                    </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="flex items-center gap-2"
                            onClick={() => {
                              setViewEntry(entry);
                              setIsViewDialogOpen(true);
                            }}
                          >
                            <FileText className="w-4 h-4" /> View
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="flex items-center gap-2 text-blue-600 hover:text-blue-700"
                            onClick={() => handleEdit(entry)}
                          >
                            <Edit className="w-4 h-4" /> Edit
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {!loading && total > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-md border bg-muted/30 px-4 py-2">
            <div className="flex items-center gap-3 text-sm">
              <span className={selectedIds.size > 0 ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
                {selectedIds.size > 0 ? `${selectedIds.size} selected` : 'No rows selected'}
              </span>
              <Button variant="link" size="sm" className="px-0" onClick={selectAllMatching}>
                Select all {total} records
              </Button>
              {selectedIds.size > 0 && (
                <Button variant="link" size="sm" className="px-0 text-destructive" onClick={clearSelection}>
                  Clear selection
                </Button>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              Export exports {selectedIds.size > 0 ? 'only the selected rows' : 'all records matching the current filters'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total} entries
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setPage(1)}
                disabled={page === 1}
              >
                <ChevronsLeft className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setPage(p => p - 1)}
                disabled={page === 1}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum: number;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (page <= 3) {
                  pageNum = i + 1;
                } else if (page >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = page - 2 + i;
                }
                return (
                  <Button
                    key={pageNum}
                    variant={page === pageNum ? 'default' : 'outline'}
                    size="icon"
                    onClick={() => setPage(pageNum)}
                    className={page === pageNum ? 'bg-primary text-primary-foreground' : ''}
                  >
                    {pageNum}
                  </Button>
                );
              })}
              <Button
                variant="outline"
                size="icon"
                onClick={() => setPage(p => p + 1)}
                disabled={page === totalPages}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setPage(totalPages)}
                disabled={page === totalPages}
              >
                <ChevronsRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
