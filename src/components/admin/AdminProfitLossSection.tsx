import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  IndianRupee,
  Download,
  Plus,
  Pencil,
  Trash2,
  Search,
  Laptop,
  Receipt,
  CheckCircle2,
  Calendar,
  X,
} from 'lucide-react';
import { AppData, ProfitLossIncomeEntry, SpendEntry } from '../../types';
import {
  downloadCsvFile,
  formatINR,
  formatMonthKey,
  formatReadableDate,
  getMonthKey,
  getTodayISO,
} from '../../utils/helpers';

interface AdminProfitLossSectionProps {
  data: AppData;
  onSaveCyberCafeIncome: (payload: {
    id?: string;
    monthKey: string;
    date: string;
    amount: number;
    note: string;
  }) => void;
  onDeleteIncomeEntry: (entryId: string) => void;
  onSaveSpendEntry: (payload: {
    id?: string;
    date: string;
    purpose: string;
    amount: number;
    note: string;
  }) => void;
  onDeleteSpendEntry: (spendId: string) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, description?: string) => void;
}

const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const AdminProfitLossSection: React.FC<AdminProfitLossSectionProps> = ({
  data,
  onSaveCyberCafeIncome,
  onDeleteIncomeEntry,
  onSaveSpendEntry,
  onDeleteSpendEntry,
  onNotify,
}) => {
  const now = new Date();
  const currentMonthKey = getMonthKey(now);
  const currentYear = String(now.getFullYear());

  // Period View Toggle
  const [viewMode, setViewMode] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(currentMonthKey);
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);

  // Cyber Café Income Form
  const [cafeEditId, setCafeEditId] = useState<string | null>(null);
  const [cafeMonthKey, setCafeMonthKey] = useState<string>(currentMonthKey);
  const [cafeDate, setCafeDate] = useState<string>('');
  const [cafeAmount, setCafeAmount] = useState<string>('');
  const [cafeNote, setCafeNote] = useState<string>('');

  // Spend / Expense Form (100% manual plain text purpose — NO dropdown)
  const [spendEditId, setSpendEditId] = useState<string | null>(null);
  const [spendDate, setSpendDate] = useState<string>(getTodayISO());
  const [spendPurpose, setSpendPurpose] = useState<string>('');
  const [spendAmount, setSpendAmount] = useState<string>('');
  const [spendNote, setSpendNote] = useState<string>('');

  // Custom Date-Range & Purpose Search Filter (Particular Item Expense Checker)
  const firstDayOfMonth = `${currentMonthKey}-01`;
  const [filterFromDate, setFilterFromDate] = useState<string>(firstDayOfMonth);
  const [filterToDate, setFilterToDate] = useState<string>(getTodayISO());
  const [filterSearchTerm, setFilterSearchTerm] = useState<string>('');

  // Active Ledger Sub-view
  const [ledgerTab, setLedgerTab] = useState<'spend' | 'income' | 'cafe'>('spend');

  // Available years dynamically computed from data + surrounding years
  const yearOptions = useMemo(() => {
    const set = new Set<string>([
      String(now.getFullYear() - 1),
      String(now.getFullYear()),
      String(now.getFullYear() + 1),
    ]);
    data.incomeEntries.forEach((e) => {
      if (e.monthKey?.length >= 4) set.add(e.monthKey.slice(0, 4));
    });
    data.spendEntries.forEach((s) => {
      if (s.date?.length >= 4) set.add(s.date.slice(0, 4));
    });
    return Array.from(set).sort().reverse();
  }, [data.incomeEntries, data.spendEntries]);

  // Period-filtered income & spend
  const periodIncome = useMemo(
    () =>
      data.incomeEntries.filter((e) =>
        viewMode === 'monthly' ? e.monthKey === selectedMonthKey : e.monthKey.startsWith(`${selectedYear}-`)
      ),
    [data.incomeEntries, viewMode, selectedMonthKey, selectedYear]
  );

  const periodSpend = useMemo(
    () =>
      data.spendEntries.filter((s) =>
        viewMode === 'monthly' ? s.monthKey === selectedMonthKey : s.monthKey.startsWith(`${selectedYear}-`)
      ),
    [data.spendEntries, viewMode, selectedMonthKey, selectedYear]
  );

  const kpis = useMemo(() => {
    let courseIncome = 0;
    let regularIncome = 0;
    let cafeIncome = 0;
    periodIncome.forEach((e) => {
      if (e.category === 'Course') courseIncome += e.amount;
      else if (e.category === 'Regular') regularIncome += e.amount;
      else if (e.category === 'Cyber Café') cafeIncome += e.amount;
    });
    const totalIncome = courseIncome + regularIncome + cafeIncome;
    const totalSpend = periodSpend.reduce((acc, s) => acc + s.amount, 0);
    const netProfit = totalIncome - totalSpend;
    return { courseIncome, regularIncome, cafeIncome, totalIncome, totalSpend, netProfit };
  }, [periodIncome, periodSpend]);

  // Recharts Year-long Month-by-Month Data (Income vs. Spend)
  const chartYear = viewMode === 'monthly' ? selectedMonthKey.slice(0, 4) : selectedYear;
  const monthlyChartData = useMemo(() => {
    return MONTH_SHORT_NAMES.map((label, idx) => {
      const mKey = `${chartYear}-${String(idx + 1).padStart(2, '0')}`;
      let course = 0;
      let regular = 0;
      let cafe = 0;
      data.incomeEntries.forEach((e) => {
        if (e.monthKey !== mKey) return;
        if (e.category === 'Course') course += e.amount;
        else if (e.category === 'Regular') regular += e.amount;
        else cafe += e.amount;
      });
      const spend = data.spendEntries
        .filter((s) => s.monthKey === mKey)
        .reduce((acc, s) => acc + s.amount, 0);
      return {
        month: label,
        Income: course + regular + cafe,
        Spend: spend,
        Course: course,
        Regular: regular,
        'Cyber Café': cafe,
      };
    });
  }, [data.incomeEntries, data.spendEntries, chartYear]);

  // Category Breakdown for selected period
  const categoryBreakdownData = useMemo(
    () => [
      { name: 'Course', Amount: kpis.courseIncome },
      { name: 'Regular', Amount: kpis.regularIncome },
      { name: 'Cyber Café', Amount: kpis.cafeIncome },
      { name: 'Spend', Amount: kpis.totalSpend },
    ],
    [kpis]
  );

  // Spend Custom Date-Range & Purpose Search Checker
  const filteredSpendRecords = useMemo(() => {
    const q = filterSearchTerm.trim().toLowerCase();
    return [...data.spendEntries]
      .filter((s) => {
        if (filterFromDate && s.date < filterFromDate) return false;
        if (filterToDate && s.date > filterToDate) return false;
        if (q) {
          const hay = `${s.purpose} ${s.note || ''}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.spendEntries, filterFromDate, filterToDate, filterSearchTerm]);

  const filteredSpendTotal = useMemo(
    () => filteredSpendRecords.reduce((acc, s) => acc + s.amount, 0),
    [filteredSpendRecords]
  );

  // Cyber Café entries list
  const cyberCafeEntries = useMemo(
    () =>
      [...data.incomeEntries]
        .filter((e) => e.category === 'Cyber Café')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [data.incomeEntries]
  );

  // Quick date presets for Spend checker
  const applySpendPreset = (preset: 'this_month' | 'last_3_months' | 'this_year' | 'all_time') => {
    const today = getTodayISO();
    const d = new Date();
    if (preset === 'this_month') {
      setFilterFromDate(`${getMonthKey(d)}-01`);
      setFilterToDate(today);
    } else if (preset === 'last_3_months') {
      const start = new Date(d.getFullYear(), d.getMonth() - 2, 1);
      setFilterFromDate(`${getMonthKey(start)}-01`);
      setFilterToDate(today);
    } else if (preset === 'this_year') {
      setFilterFromDate(`${d.getFullYear()}-01-01`);
      setFilterToDate(`${d.getFullYear()}-12-31`);
    } else {
      setFilterFromDate('');
      setFilterToDate('');
    }
  };

  // Cyber Café Form submit
  const handleCafeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Math.max(0, Number(cafeAmount) || 0);
    if (amountNum <= 0) {
      onNotify('warning', 'Enter Valid Amount', 'Cyber Café income amount must be greater than ₹0.');
      return;
    }
    const derivedMonthKey =
      cafeDate && /^\d{4}-\d{2}-\d{2}$/.test(cafeDate)
        ? cafeDate.slice(0, 7)
        : cafeMonthKey || currentMonthKey;
    const derivedDate = cafeDate || `${derivedMonthKey}-01`;

    onSaveCyberCafeIncome({
      id: cafeEditId || undefined,
      monthKey: derivedMonthKey,
      date: derivedDate,
      amount: amountNum,
      note: cafeNote.trim(),
    });

    setCafeEditId(null);
    setCafeDate('');
    setCafeAmount('');
    setCafeNote('');
  };

  const handleEditCafe = (entry: ProfitLossIncomeEntry) => {
    setCafeEditId(entry.id);
    setCafeMonthKey(entry.monthKey);
    setCafeDate(entry.date);
    setCafeAmount(String(entry.amount));
    setCafeNote(entry.note || '');
    setLedgerTab('cafe');
  };

  // Spend Form submit
  const handleSpendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPurpose = spendPurpose.trim();
    const amountNum = Math.max(0, Number(spendAmount) || 0);
    if (!cleanPurpose) {
      onNotify('warning', 'Enter Spend Purpose', 'Type what this expense was spent on.');
      return;
    }
    if (amountNum <= 0) {
      onNotify('warning', 'Enter Valid Amount', 'Expense amount must be greater than ₹0.');
      return;
    }

    onSaveSpendEntry({
      id: spendEditId || undefined,
      date: spendDate || getTodayISO(),
      purpose: cleanPurpose,
      amount: amountNum,
      note: spendNote.trim(),
    });

    setSpendEditId(null);
    setSpendPurpose('');
    setSpendAmount('');
    setSpendNote('');
    setSpendDate(getTodayISO());
  };

  const handleEditSpend = (entry: SpendEntry) => {
    setSpendEditId(entry.id);
    setSpendDate(entry.date);
    setSpendPurpose(entry.purpose);
    setSpendAmount(String(entry.amount));
    setSpendNote(entry.note || '');
    setLedgerTab('spend');
  };

  // Export CSV / Excel
  const handleExportCsv = () => {
    const periodLabel =
      viewMode === 'monthly' ? formatMonthKey(selectedMonthKey) : `Year ${selectedYear}`;
    const fileLabel =
      viewMode === 'monthly' ? selectedMonthKey : selectedYear;

    const rows: (string | number)[][] = [
      ['JIT COMPUTER TRAINING INSTITUTE - PROFIT & LOSS REPORT'],
      ['Period', periodLabel],
      [],
      ['SUMMARY METRIC', 'AMOUNT (INR)'],
      ['Course Income', kpis.courseIncome],
      ['Regular Income', kpis.regularIncome],
      ['Cyber Café Income', kpis.cafeIncome],
      ['Total Income', kpis.totalIncome],
      ['Total Spend', kpis.totalSpend],
      ['Net Profit / Loss', kpis.netProfit],
      [],
      ['INCOME DETAILS'],
      ['Date', 'Month', 'Category', 'Description', 'Amount (INR)', 'Source', 'Note'],
      ...periodIncome
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((e) => [
          e.date,
          formatMonthKey(e.monthKey),
          e.category,
          e.label,
          e.amount,
          e.isAutoSynced ? 'Auto-Synced (Student)' : 'Manual Entry',
          e.note || '',
        ]),
      [],
      ['SPEND / EXPENSE DETAILS'],
      ['Date', 'Month', 'Spent For / Purpose', 'Amount (INR)', 'Note'],
      ...periodSpend
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((s) => [s.date, formatMonthKey(s.monthKey), s.purpose, s.amount, s.note || '']),
    ];

    downloadCsvFile(`JIT_Profit_Loss_${fileLabel}.csv`, rows);
    onNotify('success', 'CSV / Excel Report Exported', `Downloaded JIT_Profit_Loss_${fileLabel}.csv`);
  };

  const rangeDisplay =
    filterFromDate || filterToDate
      ? `${filterFromDate ? formatReadableDate(filterFromDate) : 'Beginning'} to ${
          filterToDate ? formatReadableDate(filterToDate) : 'Today'
        }`
      : 'All Time';

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Period Toggle + Export CSV */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0F172A]">Profit &amp; Loss Ledger</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Course &amp; Regular student fees auto-sync when marked Paid. Add Cyber Café income and Expenses manually below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Monthly / Yearly Toggle */}
          <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('monthly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'monthly'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('yearly')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'yearly'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yearly View
            </button>
          </div>

          {viewMode === 'monthly' ? (
            <input
              type="month"
              value={selectedMonthKey}
              onChange={(e) => setSelectedMonthKey(e.target.value || currentMonthKey)}
              aria-label="Select Month and Year"
              className="px-3 py-1.5 text-xs sm:text-sm font-mono-num border border-slate-300 rounded-lg bg-white text-slate-900"
            />
          ) : (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Select Year"
              className="px-3 py-1.5 text-xs sm:text-sm font-mono-num border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV / Excel
          </button>
        </div>
      </section>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Course Income
          </p>
          <p className="font-mono-num text-xl font-bold text-[#1E3A8A] mt-1.5">
            {formatINR(kpis.courseIncome)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Regular Income
          </p>
          <p className="font-mono-num text-xl font-bold text-indigo-700 mt-1.5">
            {formatINR(kpis.regularIncome)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Cyber Café
          </p>
          <p className="font-mono-num text-xl font-bold text-sky-700 mt-1.5">
            {formatINR(kpis.cafeIncome)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              Total Income
            </p>
            <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <p className="font-mono-num text-xl font-bold text-emerald-700 mt-1.5">
            {formatINR(kpis.totalIncome)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Total Spend
          </p>
          <p className="font-mono-num text-xl font-bold text-red-700 mt-1.5">
            {formatINR(kpis.totalSpend)}
          </p>
        </div>
        <div
          className={`border rounded-xl p-4 shadow-xs ${
            kpis.netProfit >= 0
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-red-50 border-red-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <p
              className={`text-[11px] font-bold uppercase tracking-wide ${
                kpis.netProfit >= 0 ? 'text-emerald-800' : 'text-red-800'
              }`}
            >
              {kpis.netProfit >= 0 ? 'Net Profit' : 'Net Loss'}
            </p>
            {kpis.netProfit >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-700" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-700" />
            )}
          </div>
          <p
            className={`font-mono-num text-xl font-extrabold mt-1.5 ${
              kpis.netProfit >= 0 ? 'text-emerald-800' : 'text-red-700'
            }`}
          >
            {kpis.netProfit < 0 ? '-' : ''}
            {formatINR(Math.abs(kpis.netProfit))}
          </p>
        </div>
      </div>

      {/* Responsive Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Month-by-Month Income vs. Spend Bar Chart */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Income vs. Spend ({chartYear})
              </h3>
              <p className="text-xs text-slate-500">
                Month-by-month comparison across all 12 months
              </p>
            </div>
          </div>
          <div className="h-64 sm:h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`}
                />
                <Tooltip
                  formatter={(value: unknown) => formatINR(Number(value) || 0)}
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Income" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Spend" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Category Breakdown Bar Chart */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Category Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              {viewMode === 'monthly' ? formatMonthKey(selectedMonthKey) : `Full Year ${selectedYear}`}
            </p>
          </div>
          <div className="h-56 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryBreakdownData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`}
                />
                <Tooltip
                  formatter={(value: unknown) => formatINR(Number(value) || 0)}
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Amount" fill="#0F766E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Entry Forms Row: Add Spend / Expense & Cyber Café Income */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* SPEND / EXPENSE FORM (100% Manual Plain Text Purpose — NO Dropdown) */}
        <form
          onSubmit={handleSpendSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-red-600" />
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  {spendEditId ? 'Edit Spend / Expense' : 'Add Spend / Expense'}
                </h3>
                <p className="text-xs text-slate-500">Type the exact expense purpose manually</p>
              </div>
            </div>
            {spendEditId && (
              <button
                type="button"
                onClick={() => {
                  setSpendEditId(null);
                  setSpendPurpose('');
                  setSpendAmount('');
                  setSpendNote('');
                }}
                className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date <span className="text-red-600">*</span>
              </label>
              <input
                type="date"
                required
                value={spendDate}
                onChange={(e) => setSpendDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (₹) <span className="text-red-600">*</span>
              </label>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={spendAmount}
                onChange={(e) => setSpendAmount(e.target.value)}
                placeholder="e.g. 2500"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Spent For / Purpose <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              autoComplete="off"
              value={spendPurpose}
              onChange={(e) => setSpendPurpose(e.target.value)}
              placeholder="e.g. House Rent, Electric Bill, Printer Ink..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Note <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              value={spendNote}
              onChange={(e) => setSpendNote(e.target.value)}
              placeholder="Bill number or extra details"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {spendEditId ? 'Update Expense Entry' : 'Add Expense Entry'}
          </button>
        </form>

        {/* CYBER CAFÉ INCOME FORM (Manual Entry) */}
        <form
          onSubmit={handleCafeSubmit}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Laptop className="w-5 h-5 text-sky-700" />
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  {cafeEditId ? 'Edit Cyber Café Income' : 'Cyber Café Income'}
                </h3>
                <p className="text-xs text-slate-500">Manual monthly or daily Cyber Café earnings</p>
              </div>
            </div>
            {cafeEditId && (
              <button
                type="button"
                onClick={() => {
                  setCafeEditId(null);
                  setCafeDate('');
                  setCafeAmount('');
                  setCafeNote('');
                }}
                className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Month &amp; Year <span className="text-red-600">*</span>
              </label>
              <input
                type="month"
                required
                value={cafeMonthKey}
                onChange={(e) => {
                  setCafeMonthKey(e.target.value);
                  if (cafeDate && !cafeDate.startsWith(e.target.value)) {
                    setCafeDate('');
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Exact Date <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="date"
                value={cafeDate}
                onChange={(e) => {
                  setCafeDate(e.target.value);
                  if (e.target.value.length >= 7) {
                    setCafeMonthKey(e.target.value.slice(0, 7));
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Amount (₹) <span className="text-red-600">*</span>
            </label>
            <input
              type="number"
              required
              min={1}
              step="any"
              value={cafeAmount}
              onChange={(e) => setCafeAmount(e.target.value)}
              placeholder="e.g. 8500"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Note <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              type="text"
              value={cafeNote}
              onChange={(e) => setCafeNote(e.target.value)}
              placeholder="e.g. Print, Xerox, Online Form Fill"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {cafeEditId ? 'Update Cyber Café Entry' : 'Add Cyber Café Income'}
          </button>
        </form>
      </div>

      {/* Ledger Sub-Tabs: Particular Item Spend Checker | Auto-Synced Income | Cyber Café History */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setLedgerTab('spend')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                ledgerTab === 'spend'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Spend Checker ({data.spendEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('income')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                ledgerTab === 'income'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Period Income ({periodIncome.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('cafe')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                ledgerTab === 'cafe'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cyber Café Log ({cyberCafeEntries.length})
            </button>
          </div>
        </div>

        {/* TAB 1: SPEND CUSTOM DATE-RANGE & PURPOSE SEARCH CHECKER */}
        {ledgerTab === 'spend' && (
          <div className="p-5 sm:p-6 space-y-5">
            {/* Filter Controls */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 mr-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> Quick Range:
                </span>
                {[
                  { id: 'this_month' as const, label: 'This Month' },
                  { id: 'last_3_months' as const, label: 'Last 3 Months' },
                  { id: 'this_year' as const, label: 'This Year' },
                  { id: 'all_time' as const, label: 'All Time' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applySpendPreset(p.id)}
                    className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={filterFromDate}
                    onChange={(e) => setFilterFromDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg font-mono-num"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={filterToDate}
                    onChange={(e) => setFilterToDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg font-mono-num"
                  />
                </div>
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Search by Purpose / Item
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={filterSearchTerm}
                      onChange={(e) => setFilterSearchTerm(e.target.value)}
                      placeholder="e.g. Electric Bill, Rent, Ink..."
                      className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Prominent Filtered Summary Banner */}
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-semibold text-red-900">
                {filterSearchTerm.trim()
                  ? `Total Spent on "${filterSearchTerm.trim()}" (${rangeDisplay}):`
                  : `Total Spent (${rangeDisplay}):`}
              </p>
              <span className="font-mono-num text-lg sm:text-xl font-extrabold text-red-700">
                {formatINR(filteredSpendTotal)}
              </span>
            </div>

            {/* Matching Spend Records */}
            {filteredSpendRecords.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No spend entries found for the selected date range and purpose.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Spent For / Purpose</th>
                      <th className="py-2.5 px-4">Note</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredSpendRecords.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                          {formatReadableDate(s.date)}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#0F172A]">{s.purpose}</td>
                        <td className="py-3 px-4 text-xs text-slate-500">{s.note || '—'}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-red-700 whitespace-nowrap">
                          {formatINR(s.amount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditSpend(s)}
                              aria-label={`Edit ${s.purpose}`}
                              className="p-1.5 text-slate-500 hover:text-[#1E3A8A] hover:bg-blue-50 rounded-lg"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSpendEntry(s.id)}
                              aria-label={`Delete ${s.purpose}`}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PERIOD INCOME LEDGER (Auto-Synced Student Fees + Cyber Café) */}
        {ledgerTab === 'income' && (
          <div className="p-5 sm:p-6">
            {periodIncome.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No income entries recorded for{' '}
                {viewMode === 'monthly' ? formatMonthKey(selectedMonthKey) : selectedYear}. Tick a student fee as Paid in Students Details or add Cyber Café income above.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Description</th>
                      <th className="py-2.5 px-4">Source</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {[...periodIncome]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((e) => (
                        <tr key={e.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                            {formatReadableDate(e.date)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${
                                e.category === 'Course'
                                  ? 'bg-blue-50 text-[#1E3A8A] border-blue-200'
                                  : e.category === 'Regular'
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              {e.category}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-medium text-[#0F172A]">{e.label}</td>
                          <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                            {e.isAutoSynced ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Auto-Synced
                              </span>
                            ) : (
                              'Manual'
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                            {formatINR(e.amount)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CYBER CAFÉ HISTORY (EDIT / DELETE) */}
        {ledgerTab === 'cafe' && (
          <div className="p-5 sm:p-6">
            {cyberCafeEntries.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No Cyber Café income entries added yet. Use the form above to record monthly or daily earnings.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Month / Date</th>
                      <th className="py-2.5 px-4">Note</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {cyberCafeEntries.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="font-semibold text-[#0F172A]">{formatMonthKey(e.monthKey)}</p>
                          <p className="font-mono-num text-[11px] text-slate-500">
                            {formatReadableDate(e.date)}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{e.note || '—'}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-sky-700 whitespace-nowrap">
                          {formatINR(e.amount)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditCafe(e)}
                              aria-label="Edit Cyber Café entry"
                              className="p-1.5 text-slate-500 hover:text-[#1E3A8A] hover:bg-blue-50 rounded-lg"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteIncomeEntry(e.id)}
                              aria-label="Delete Cyber Café entry"
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
