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
  LabelList,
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
  Users,
  AlertCircle,
  Award,
  Ban,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { AppData, ProfitLossIncomeEntry, SpendEntry, Student } from '../../types';
import {
  calculateCourseFeeSummary,
  calculateMonthlyLedger,
  downloadCsvFile,
  formatINR,
  formatMonthKey,
  formatReadableDate,
  getAdmissionMonthKey,
  getEffectivePaidUpToMonth,
  getLastCompletedMonthKey,
  getMonthKey,
  getMonthsBetween,
  getStatusChangeMonth,
  getTodayISO,
  isRegularStudentPaidForMonth,
  isStudentActiveInMonth,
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

  // Clickable Student Payment & Status Summary filter
  type StudentSummaryGroup = 'all' | 'paid' | 'due' | 'completed' | 'inactive';
  const [selectedStudentGroup, setSelectedStudentGroup] = useState<StudentSummaryGroup | null>(null);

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
    data.students.forEach((st) => {
      if (st.admissionDate?.length >= 4) set.add(st.admissionDate.slice(0, 4));
      if (st.paidUpToMonth && st.paidUpToMonth.length >= 4) set.add(st.paidUpToMonth.slice(0, 4));
      if (Array.isArray(st.paidMonths)) {
        st.paidMonths.forEach((m) => {
          if (m.length >= 4) set.add(m.slice(0, 4));
        });
      }
      if (Array.isArray(st.feeHistory)) {
        st.feeHistory.forEach((p) => {
          if (p.paidDate?.length >= 4) set.add(p.paidDate.slice(0, 4));
        });
      }
    });
    return Array.from(set).sort().reverse();
  }, [data.incomeEntries, data.spendEntries, data.students]);

  // Strict month-by-month ledger computation:
  //  - Monthly View: exact calculation for selectedMonthKey (M)
  //  - Yearly View: exact sum of all 12 monthly calculations (Jan through Dec of selectedYear)
  const periodSummary = useMemo(() => {
    if (viewMode === 'monthly') {
      const m = calculateMonthlyLedger(data, selectedMonthKey);
      return {
        periodIncome: m.incomeEntries,
        periodSpend: m.spendEntries,
        kpis: {
          courseIncome: m.courseIncome,
          regularIncome: m.regularIncome,
          cafeIncome: m.cafeIncome,
          totalIncome: m.totalIncome,
          totalSpend: m.totalSpend,
          netProfit: m.netProfit,
        },
      };
    }

    const monthlyResults = MONTH_SHORT_NAMES.map((_, idx) =>
      calculateMonthlyLedger(data, `${selectedYear}-${String(idx + 1).padStart(2, '0')}`)
    );

    const periodIncome: ProfitLossIncomeEntry[] = [];
    const periodSpend: SpendEntry[] = [];
    let courseIncome = 0;
    let regularIncome = 0;
    let cafeIncome = 0;
    let totalSpend = 0;

    monthlyResults.forEach((m) => {
      periodIncome.push(...m.incomeEntries);
      periodSpend.push(...m.spendEntries);
      courseIncome += m.courseIncome;
      regularIncome += m.regularIncome;
      cafeIncome += m.cafeIncome;
      totalSpend += m.totalSpend;
    });

    periodIncome.sort((a, b) => b.date.localeCompare(a.date) || a.label.localeCompare(b.label));
    periodSpend.sort((a, b) => b.date.localeCompare(a.date));

    const totalIncome = courseIncome + regularIncome + cafeIncome;
    const netProfit = totalIncome - totalSpend;

    return {
      periodIncome,
      periodSpend,
      kpis: {
        courseIncome,
        regularIncome,
        cafeIncome,
        totalIncome,
        totalSpend,
        netProfit,
      },
    };
  }, [data, viewMode, selectedMonthKey, selectedYear]);

  const { periodIncome, periodSpend, kpis } = periodSummary;

  // Period-aware Student Payment & Status Summary (linked to Monthly / Yearly toggle)
  interface StudentStatusRow {
    student: Student;
    bucket: 'paid' | 'due' | 'completed' | 'inactive' | 'all';
    feeAmount: number;
    feeHint: string;
    statusLabel: string;
  }

  const studentStatusSummary = useMemo(() => {
    const periodEndKey = viewMode === 'monthly' ? selectedMonthKey : `${selectedYear}-12`;
    const periodStartKey = viewMode === 'monthly' ? selectedMonthKey : `${selectedYear}-01`;
    const periodLabel =
      viewMode === 'monthly' ? formatMonthKey(selectedMonthKey) : `Year ${selectedYear}`;

    const enrolled = data.students.filter((st) => {
      if (st.approvalStatus !== 'Approved') return false;
      if (!st.admissionDate) return true;
      return getAdmissionMonthKey(st.admissionDate) <= periodEndKey;
    });

    const paid: StudentStatusRow[] = [];
    const due: StudentStatusRow[] = [];
    const completed: StudentStatusRow[] = [];
    const inactive: StudentStatusRow[] = [];
    const all: StudentStatusRow[] = [];

    enrolled.forEach((st) => {
      const admKey = getAdmissionMonthKey(st.admissionDate);
      let row: StudentStatusRow;

      const completedCutoff =
        st.courseStatus === 'Completed' ? getStatusChangeMonth(st) : undefined;
      if (
        st.courseStatus === 'Completed' &&
        (viewMode === 'monthly'
          ? !isStudentActiveInMonth(st, selectedMonthKey)
          : !completedCutoff || completedCutoff <= periodStartKey)
      ) {
        const feeAmount =
          st.studentType === 'Course'
            ? calculateCourseFeeSummary(st).totalCourseFee
            : Math.max(0, Number(st.monthlyFee) || 0);
        row = {
          student: st,
          bucket: 'completed',
          feeAmount,
          feeHint:
            st.certificateNo ||
            (completedCutoff
              ? `Completed ${formatMonthKey(completedCutoff)}`
              : st.studentType === 'Regular'
                ? 'per month'
                : 'course fee'),
          statusLabel: 'Completed',
        };
        completed.push(row);
      } else if (
        st.courseStatus === 'Inactive' &&
        (viewMode === 'monthly'
          ? !isStudentActiveInMonth(st, selectedMonthKey)
          : !st.inactiveFromMonth || st.inactiveFromMonth <= periodStartKey)
      ) {
        const feeAmount =
          st.studentType === 'Course'
            ? calculateCourseFeeSummary(st).totalCourseFee
            : Math.max(0, Number(st.monthlyFee) || 0);
        row = {
          student: st,
          bucket: 'inactive',
          feeAmount,
          feeHint: st.inactiveFromMonth
            ? `Inactive from ${formatMonthKey(st.inactiveFromMonth)}`
            : st.studentType === 'Regular'
              ? 'per month'
              : 'course fee',
          statusLabel: 'Inactive',
        };
        inactive.push(row);
      } else if (st.studentType === 'Course') {
        const cs = calculateCourseFeeSummary(st);
        const paymentsInPeriod = cs.payments.filter((p) => {
          const d = p.paidDate || '';
          return viewMode === 'monthly'
            ? d.startsWith(`${selectedMonthKey}-`) || d.slice(0, 7) === selectedMonthKey
            : d.startsWith(`${selectedYear}-`);
        });
        const paidInPeriodSum = paymentsInPeriod.reduce(
          (sum, p) => sum + Math.max(0, Number(p.amountPaid) || 0),
          0
        );
        const fullyCleared = cs.totalCourseFee > 0 && cs.dueBalance <= 0;
        const paidInPeriod =
          viewMode === 'monthly'
            ? fullyCleared || paymentsInPeriod.length > 0
            : fullyCleared;

        if (paidInPeriod) {
          row = {
            student: st,
            bucket: 'paid',
            feeAmount: fullyCleared ? cs.totalPaid : paidInPeriodSum,
            feeHint: fullyCleared
              ? 'Total paid · Cleared'
              : `Paid in ${formatMonthKey(selectedMonthKey)}`,
            statusLabel: fullyCleared ? 'Paid' : 'Paid (Month)',
          };
          paid.push(row);
        } else {
          row = {
            student: st,
            bucket: 'due',
            feeAmount: Math.max(0, cs.dueBalance),
            feeHint:
              paidInPeriodSum > 0
                ? `${formatINR(paidInPeriodSum)} paid in ${selectedYear} · of ${formatINR(cs.totalCourseFee)}`
                : cs.totalCourseFee > 0
                  ? `of ${formatINR(cs.totalCourseFee)} total`
                  : 'Fee pending',
            statusLabel: 'Due',
          };
          due.push(row);
        }
      } else {
        // Active Regular student — EXACT same isRegularStudentPaidForMonth predicate as Profit & Loss Ledger
        // and strict completed-month cutoff (never count today's ongoing month as Due)
        const monthlyFee = Math.max(0, Number(st.monthlyFee) || 0);
        const lastCompletedMonth = getLastCompletedMonthKey();
        const effectivePaidUpTo = getEffectivePaidUpToMonth(st);
        if (viewMode === 'monthly') {
          const isPaid = isRegularStudentPaidForMonth(st, selectedMonthKey);
          const isOngoingOrFuture = !isPaid && selectedMonthKey > lastCompletedMonth;
          row = {
            student: st,
            bucket: isPaid ? 'paid' : isOngoingOrFuture ? 'all' : 'due',
            feeAmount: monthlyFee,
            feeHint: effectivePaidUpTo
              ? `Paid up to ${formatMonthKey(effectivePaidUpTo)}`
              : isPaid
                ? `Paid for ${formatMonthKey(selectedMonthKey)}`
                : isOngoingOrFuture
                  ? `${formatMonthKey(selectedMonthKey)} not due yet`
                  : `Unpaid for ${formatMonthKey(selectedMonthKey)}`,
            statusLabel: isPaid ? 'Paid' : isOngoingOrFuture ? 'Not Due Yet' : 'Due',
          };
          if (isPaid) paid.push(row);
          else if (!isOngoingOrFuture) due.push(row);
        } else {
          // Yearly View: evaluate eligible months in selectedYear (Jan..Dec), stopping before inactiveFromMonth
          // Only completed months (<= lastCompletedMonth) count as Due.
          const effectiveStart = admKey > periodStartKey ? admKey : periodStartKey;
          const yearMonths = getMonthsBetween(effectiveStart, periodEndKey).filter((mKey) =>
            isStudentActiveInMonth(st, mKey)
          );
          const paidMonthsInYear = yearMonths.filter((mKey) =>
            isRegularStudentPaidForMonth(st, mKey)
          );
          const unpaidMonthsInYear = yearMonths.filter(
            (mKey) =>
              mKey <= lastCompletedMonth && !isRegularStudentPaidForMonth(st, mKey)
          );

          if (unpaidMonthsInYear.length === 0) {
            row = {
              student: st,
              bucket: 'paid',
              feeAmount: paidMonthsInYear.length * monthlyFee,
              feeHint:
                paidMonthsInYear.length > 0
                  ? `${paidMonthsInYear.length} ${paidMonthsInYear.length === 1 ? 'month' : 'months'} paid (${formatINR(monthlyFee)}/mo)`
                  : '0 Due · Up to Date',
              statusLabel: 'Paid',
            };
            paid.push(row);
          } else {
            const paidNote =
              paidMonthsInYear.length > 0
                ? ` · ${paidMonthsInYear.length} paid (${formatINR(paidMonthsInYear.length * monthlyFee)})`
                : '';
            row = {
              student: st,
              bucket: 'due',
              feeAmount: unpaidMonthsInYear.length * monthlyFee,
              feeHint: `${unpaidMonthsInYear.length} due (${formatINR(monthlyFee)}/mo)${paidNote}`,
              statusLabel: 'Due',
            };
            due.push(row);
          }
        }
      }
      all.push(row);
    });

    const sortByName = (list: StudentStatusRow[]) =>
      list.sort((a, b) => a.student.name.localeCompare(b.student.name));

    return {
      periodLabel,
      all: sortByName(all),
      paid: sortByName(paid),
      due: sortByName(due),
      completed: sortByName(completed),
      inactive: sortByName(inactive),
    };
  }, [data.students, viewMode, selectedMonthKey, selectedYear]);

  const activeGroupRows = useMemo(() => {
    if (!selectedStudentGroup) return [];
    return studentStatusSummary[selectedStudentGroup];
  }, [selectedStudentGroup, studentStatusSummary]);

  const GROUP_META: Record<
    StudentSummaryGroup,
    { title: string; badgeClass: string }
  > = {
    all: {
      title: 'All Enrolled Students',
      badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    },
    paid: {
      title: 'Paid Students',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    due: {
      title: 'Due / Unpaid Students',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
    },
    completed: {
      title: 'Completed Students',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    inactive: {
      title: 'Inactive Students',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    },
  };

  const toggleStudentGroup = (group: StudentSummaryGroup) => {
    setSelectedStudentGroup((prev) => (prev === group ? null : group));
  };

  // Recharts Year-long Month-by-Month Data (3 Separate Bars) — uses exact calculateMonthlyLedger per month
  const chartYear = viewMode === 'monthly' ? selectedMonthKey.slice(0, 4) : selectedYear;
  const monthlyChartData = useMemo(() => {
    return MONTH_SHORT_NAMES.map((label, idx) => {
      const mKey = `${chartYear}-${String(idx + 1).padStart(2, '0')}`;
      const m = calculateMonthlyLedger(data, mKey);
      return {
        month: label,
        'Student Income': m.courseIncome + m.regularIncome,
        'Cyber Café Income': m.cafeIncome,
        Spend: m.totalSpend,
      };
    });
  }, [data, chartYear]);

  const formatYAxisTick = (val: number): string => {
    if (val <= 0) return '₹0';
    if (val >= 1000) {
      const k = Math.round((val / 1000) * 100) / 100;
      return `₹${k}k`;
    }
    return `₹${Math.round(val)}`;
  };

  const renderBarAmountLabel = (color: string) => (props: {
    x?: number | string;
    y?: number | string;
    width?: number | string;
    value?: unknown;
  }) => {
    const num = Number(props.value) || 0;
    if (num <= 0) return <g />;
    const x = Number(props.x) || 0;
    const y = Number(props.y) || 0;
    const width = Number(props.width) || 0;
    return (
      <text
        x={x + width / 2}
        y={y - 6}
        fill={color}
        textAnchor="middle"
        fontSize={9}
        fontWeight={700}
      >
        {formatINR(num)}
      </text>
    );
  };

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
            Strict month-by-month calculation: Regular fees count only for paid months (Join Month to Paid Up To). Course fees match exact payment dates.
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

      {/* Student Payment & Status Summary (Linked to Monthly / Yearly Toggle) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Student Payment &amp; Status Summary
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing status for{' '}
              <strong className="text-slate-700">{studentStatusSummary.periodLabel}</strong> — click any card to view the student list
            </p>
          </div>
          {selectedStudentGroup && (
            <button
              type="button"
              onClick={() => setSelectedStudentGroup(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Close List
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Total Students */}
          <button
            type="button"
            onClick={() => toggleStudentGroup('all')}
            aria-pressed={selectedStudentGroup === 'all'}
            className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
              selectedStudentGroup === 'all'
                ? 'bg-slate-100 border-[#1E3A8A] ring-2 ring-[#1E3A8A]/20'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600">Total Students</span>
              <Users className="w-4 h-4 text-[#1E3A8A] shrink-0" />
            </div>
            <div className="flex items-end justify-between mt-2">
              <span className="font-mono-num text-2xl font-bold text-[#0F172A]">
                {studentStatusSummary.all.length}
              </span>
              {selectedStudentGroup === 'all' ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </div>
          </button>

          {/* Paid Students */}
          <button
            type="button"
            onClick={() => toggleStudentGroup('paid')}
            aria-pressed={selectedStudentGroup === 'paid'}
            className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
              selectedStudentGroup === 'paid'
                ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20'
                : 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-emerald-800">Paid Students</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="flex items-end justify-between mt-2">
              <span className="font-mono-num text-2xl font-bold text-emerald-700">
                {studentStatusSummary.paid.length}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                View
                {selectedStudentGroup === 'paid' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </span>
            </div>
          </button>

          {/* Due / Unpaid Students */}
          <button
            type="button"
            onClick={() => toggleStudentGroup('due')}
            aria-pressed={selectedStudentGroup === 'due'}
            className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
              selectedStudentGroup === 'due'
                ? 'bg-red-50 border-red-500 ring-2 ring-red-500/20'
                : 'bg-red-50/60 border-red-200 hover:border-red-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-red-800">Due / Unpaid</span>
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            </div>
            <div className="flex items-end justify-between mt-2">
              <span className="font-mono-num text-2xl font-bold text-red-700">
                {studentStatusSummary.due.length}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-100 text-red-800">
                View
                {selectedStudentGroup === 'due' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </span>
            </div>
          </button>

          {/* Completed Students */}
          <button
            type="button"
            onClick={() => toggleStudentGroup('completed')}
            aria-pressed={selectedStudentGroup === 'completed'}
            className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
              selectedStudentGroup === 'completed'
                ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/20'
                : 'bg-blue-50/40 border-amber-200 hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#1E3A8A]">Completed</span>
              <Award className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <div className="flex items-end justify-between mt-2">
              <span className="font-mono-num text-2xl font-bold text-amber-700">
                {studentStatusSummary.completed.length}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                View
                {selectedStudentGroup === 'completed' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </span>
            </div>
          </button>

          {/* Inactive Students */}
          <button
            type="button"
            onClick={() => toggleStudentGroup('inactive')}
            aria-pressed={selectedStudentGroup === 'inactive'}
            className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
              selectedStudentGroup === 'inactive'
                ? 'bg-slate-200/80 border-slate-500 ring-2 ring-slate-400/30'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600">Inactive</span>
              <Ban className="w-4 h-4 text-slate-500 shrink-0" />
            </div>
            <div className="flex items-end justify-between mt-2">
              <span className="font-mono-num text-2xl font-bold text-slate-700">
                {studentStatusSummary.inactive.length}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700">
                View
                {selectedStudentGroup === 'inactive' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </span>
            </div>
          </button>
        </div>

        {/* Clickable Quick List Table */}
        {selectedStudentGroup && (
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#0F172A]">
                  {GROUP_META[selectedStudentGroup].title}
                </span>
                <span
                  className={`font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-full border ${GROUP_META[selectedStudentGroup].badgeClass}`}
                >
                  {activeGroupRows.length} · {studentStatusSummary.periodLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentGroup(null)}
                aria-label="Close filtered student list"
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeGroupRows.length === 0 ? (
              <p className="py-6 px-4 text-center text-xs sm:text-sm text-slate-500">
                No students in this group for {studentStatusSummary.periodLabel}.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-white z-10">
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Student Name</th>
                      <th className="py-2.5 px-4">Contact Number</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4 text-right">Fee Amount (₹)</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {activeGroupRows.map(({ student: st, bucket, feeAmount, feeHint, statusLabel }) => (
                      <tr key={st.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-4 font-semibold text-[#0F172A] whitespace-nowrap">
                          {st.name}
                        </td>
                        <td className="py-2.5 px-4 font-mono-num text-slate-700 whitespace-nowrap">
                          {st.phone}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                              st.studentType === 'Regular'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-blue-50 text-[#1E3A8A] border-blue-200'
                            }`}
                          >
                            {st.studentType || 'Course'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <span className="font-mono-num font-bold text-[#0F172A]">
                            {formatINR(feeAmount)}
                          </span>
                          {feeHint && (
                            <span className="block text-[10px] text-slate-500">{feeHint}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              bucket === 'paid'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : bucket === 'due'
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : bucket === 'completed'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-300'
                            }`}
                          >
                            {statusLabel}
                          </span>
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
          <div className="h-72 sm:h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyChartData}
                margin={{ top: 26, right: 12, left: 4, bottom: 0 }}
                barGap={2}
                barCategoryGap="18%"
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => formatYAxisTick(Number(v) || 0)}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatINR(Number(value) || 0),
                    String(name ?? ''),
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  dataKey="Student Income"
                  fill="#1e3a8a"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                >
                  <LabelList
                    dataKey="Student Income"
                    position="top"
                    content={renderBarAmountLabel('#1e3a8a')}
                  />
                </Bar>
                <Bar
                  dataKey="Cyber Café Income"
                  fill="#0d9488"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                >
                  <LabelList
                    dataKey="Cyber Café Income"
                    position="top"
                    content={renderBarAmountLabel('#0f766e')}
                  />
                </Bar>
                <Bar
                  dataKey="Spend"
                  fill="#dc2626"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                >
                  <LabelList
                    dataKey="Spend"
                    position="top"
                    content={renderBarAmountLabel('#dc2626')}
                  />
                </Bar>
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
