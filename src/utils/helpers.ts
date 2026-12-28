import {
  AppData,
  CustomQuestion,
  DayOfWeek,
  FeePayment,
  ProfitLossIncomeEntry,
  SpendEntry,
  Student,
} from '../types';
import { INITIAL_APP_DATA } from '../data/seedData';

const STORAGE_KEY = 'jit_institute_portal_prod_v2';
const LEGACY_STORAGE_KEY = 'jit_computer_institute_portal_v1';
const BACKUP_STORAGE_KEY = 'jit_institute_portal_backup_v1';
const DELETED_STUDENT_IDS_KEY = 'jit_deleted_student_ids_v1';
const LEGACY_DEMO_STUDENT_IDS = new Set([
  'stu-1',
  'stu-2',
  'stu-3',
  'stu-4',
  'stu-5',
  'stu-6',
  'stu-7',
]);

export function normalizeStudent(raw: Student): Student {
  const courseStatus =
    raw.courseStatus === 'Inactive' || raw.courseStatus === 'Completed'
      ? raw.courseStatus
      : 'Active';
  const paidMonths = Array.isArray(raw.paidMonths)
    ? Array.from(new Set(raw.paidMonths.filter((m) => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)))).sort()
    : [];
  const trackedMonths = Array.isArray(raw.trackedMonths)
    ? Array.from(new Set(raw.trackedMonths.filter((m) => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)))).sort()
    : undefined;
  const monthlyFee = Number.isFinite(Number(raw.monthlyFee)) ? Math.max(0, Number(raw.monthlyFee)) : 0;
  const admissionFee = Number.isFinite(Number(raw.admissionFee)) ? Math.max(0, Number(raw.admissionFee)) : 0;
  const totalCourseFee = Number.isFinite(Number(raw.totalCourseFee))
    ? Math.max(0, Number(raw.totalCourseFee))
    : admissionFee;
  const studentType = raw.studentType === 'Regular' ? 'Regular' : 'Course';
  let feeHistory: FeePayment[] = Array.isArray(raw.feeHistory) ? raw.feeHistory : [];

  // Smooth one-time migration: legacy paid Course admission fee becomes a manual payment item
  if (
    studentType === 'Course' &&
    feeHistory.length === 0 &&
    Boolean(raw.admissionFeePaid) &&
    admissionFee > 0
  ) {
    feeHistory = [
      {
        id: `legacy-adm-${raw.id}`,
        receiptNo: raw.rollId || 'MANUAL',
        monthLabel: 'Admission / Course Fee',
        amountPaid: admissionFee,
        paidDate: raw.admissionFeePaidDate || raw.admissionDate || getTodayISO(),
        paymentMode: 'Cash',
        remarks: 'Admission / Course Fee',
      },
    ];
  }

  const rawPaidUpTo =
    typeof raw.paidUpTo === 'string' && /^\d{4}-\d{2}$/.test(raw.paidUpTo)
      ? raw.paidUpTo
      : typeof raw.paidUpToMonth === 'string' && /^\d{4}-\d{2}$/.test(raw.paidUpToMonth)
        ? raw.paidUpToMonth
        : undefined;
  const additionalPaidMonths = Array.isArray(raw.additionalPaidMonths)
    ? Array.from(
        new Set(
          raw.additionalPaidMonths.filter(
            (m) => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)
          )
        )
      ).sort()
    : undefined;
  const syncOnlyCurrentMonthToPnL = raw.syncOnlyCurrentMonthToPnL !== false;

  return {
    ...raw,
    email: raw.email || '',
    studentType,
    admissionFee,
    totalCourseFee,
    admissionFeePaid: Boolean(raw.admissionFeePaid),
    admissionFeePaidDate: raw.admissionFeePaidDate,
    monthlyFee,
    paidMonths,
    additionalPaidMonths,
    trackedMonths,
    paidMonthDates: raw.paidMonthDates && typeof raw.paidMonthDates === 'object' ? raw.paidMonthDates : {},
    paidUpTo: rawPaidUpTo,
    paidUpToMonth: rawPaidUpTo,
    syncOnlyCurrentMonthToPnL,
    courseStatus,
    inactiveFromMonth:
      typeof raw.inactiveFromMonth === 'string' && /^\d{4}-\d{2}$/.test(raw.inactiveFromMonth)
        ? raw.inactiveFromMonth
        : undefined,
    examLockActive:
      typeof raw.examLockActive === 'boolean' ? raw.examLockActive : undefined,
    lastMandatoryExamDate:
      typeof raw.lastMandatoryExamDate === 'string' && raw.lastMandatoryExamDate.trim().length > 0
        ? raw.lastMandatoryExamDate
        : undefined,
    nextMandatoryExamDate:
      typeof raw.nextMandatoryExamDate === 'string' && raw.nextMandatoryExamDate.trim().length > 0
        ? raw.nextMandatoryExamDate
        : undefined,
    scheduledDays: Array.isArray(raw.scheduledDays) ? raw.scheduledDays : [],
    attendance: Array.isArray(raw.attendance) ? raw.attendance : [],
    feeHistory,
    examHistory: Array.isArray(raw.examHistory) ? raw.examHistory : [],
    seenQuizHashes: Array.isArray(raw.seenQuizHashes)
      ? raw.seenQuizHashes.filter((h) => typeof h === 'string')
      : undefined,
    seenQuizSnippets: Array.isArray(raw.seenQuizSnippets)
      ? raw.seenQuizSnippets.filter((s) => typeof s === 'string')
      : undefined,
    seenQuestionIds: Array.isArray(raw.seenQuestionIds)
      ? Array.from(new Set(raw.seenQuestionIds.filter((id) => typeof id === 'string')))
      : undefined,
    completedSyllabusModules: Array.isArray(raw.completedSyllabusModules)
      ? Array.from(new Set(raw.completedSyllabusModules.filter((m) => typeof m === 'string')))
      : undefined,
    awardDownloads:
      raw.awardDownloads && typeof raw.awardDownloads === 'object'
        ? raw.awardDownloads
        : undefined,
    notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
  };
}

function readStoredSnapshot(key: string): Partial<AppData> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppData>;
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.students)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function readDeletedStudentIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_STUDENT_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function recordDeletedStudentId(studentId: string): void {
  try {
    const set = readDeletedStudentIds();
    set.add(studentId);
    localStorage.setItem(DELETED_STUDENT_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore storage errors
  }
}

export function clearDeletedStudentIds(idsToClear?: string[]): void {
  try {
    if (!idsToClear) {
      localStorage.removeItem(DELETED_STUDENT_IDS_KEY);
      return;
    }
    const set = readDeletedStudentIds();
    idsToClear.forEach((id) => set.delete(id));
    localStorage.setItem(DELETED_STUDENT_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore storage errors
  }
}

/**
 * Explicitly removes a permanently deleted student from every local cache key
 * (primary, backup mirror, and any legacy snapshot containing that exact ID)
 * so the deleted record never reappears on refresh. Called ONLY on manual Admin delete.
 */
export function purgeStudentFromAllLocalCaches(studentId: string): void {
  recordDeletedStudentId(studentId);
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && (k === STORAGE_KEY || k === BACKUP_STORAGE_KEY || k === LEGACY_STORAGE_KEY || /jit/i.test(k))) {
        if (k !== DELETED_STUDENT_IDS_KEY) keys.push(k);
      }
    }
    keys.forEach((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Partial<AppData>;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.students)) return;
        const hadStudent = parsed.students.some((s) => s && s.id === studentId);
        if (!hadStudent) return;
        const nextStudents = parsed.students.filter((s) => s && s.id !== studentId);
        const nextIncome = Array.isArray(parsed.incomeEntries)
          ? parsed.incomeEntries.filter(
              (entry) => !(entry && entry.isAutoSynced && entry.studentId === studentId)
            )
          : undefined;
        localStorage.setItem(
          key,
          JSON.stringify({
            ...parsed,
            students: nextStudents,
            ...(nextIncome !== undefined ? { incomeEntries: nextIncome } : {}),
          })
        );
      } catch {
        // leave unparseable keys untouched
      }
    });
  } catch {
    // ignore storage errors
  }
}

function mergeAppDataRecords(
  primary: Partial<AppData> | null,
  extras: Array<Partial<AppData> | null>,
  ignoreDeletedIds?: Set<string>
): AppData {
  const sources = [primary, ...extras].filter((s): s is Partial<AppData> => Boolean(s));
  const deletedIds = ignoreDeletedIds ?? readDeletedStudentIds();

  // Merge students cleanly (preserve primary record on ID collision, recover any missing non-deleted student)
  const studentById = new Map<string, Student>();
  sources.forEach((src) => {
    if (!Array.isArray(src.students)) return;
    src.students.forEach((raw) => {
      if (!raw || typeof raw !== 'object' || !raw.id || !raw.name) return;
      if (deletedIds.has(raw.id)) return;
      if (LEGACY_DEMO_STUDENT_IDS.has(raw.id) && src !== primary) return;
      if (!studentById.has(raw.id)) {
        studentById.set(raw.id, normalizeStudent(raw as Student));
      }
    });
  });

  // Merge courses cleanly
  const courseById = new Map(INITIAL_APP_DATA.courses.map((c) => [c.id, c]));
  sources.forEach((src) => {
    if (!Array.isArray(src.courses) || src.courses.length === 0) return;
    src.courses.forEach((c) => {
      if (c && c.id && c.name) courseById.set(c.id, c);
    });
  });

  // Merge questions cleanly
  const questionById = new Map(INITIAL_APP_DATA.questions.map((q) => [q.id, q]));
  sources.forEach((src) => {
    if (!Array.isArray(src.questions)) return;
    src.questions.forEach((q) => {
      if (q && q.id && q.question) questionById.set(q.id, q);
    });
  });

  // Merge Admin custom bilingual questions cleanly
  const customQuestionById = new Map<string, CustomQuestion>();
  sources.forEach((src) => {
    if (!Array.isArray(src.customQuestions)) return;
    src.customQuestions.forEach((q) => {
      if (q && q.id && q.questionEn && !customQuestionById.has(q.id)) {
        customQuestionById.set(q.id, q);
      }
    });
  });

  // Merge income entries cleanly by sourceKey/id without silently mutating/creating entries on load
  const incomeByKey = new Map<string, ProfitLossIncomeEntry>();
  sources.forEach((src) => {
    if (!Array.isArray(src.incomeEntries)) return;
    src.incomeEntries.forEach((e) => {
      if (!e || !e.id) return;
      const key = e.sourceKey || e.id;
      if (!incomeByKey.has(key)) incomeByKey.set(key, e);
    });
  });

  // Merge spend entries cleanly by id
  const spendById = new Map<string, SpendEntry>();
  sources.forEach((src) => {
    if (!Array.isArray(src.spendEntries)) return;
    src.spendEntries.forEach((s) => {
      if (!s || !s.id) return;
      if (!spendById.has(s.id)) spendById.set(s.id, s);
    });
  });

  const base = primary || sources[0] || INITIAL_APP_DATA;
  const mergedCertConfig = {
    ...INITIAL_APP_DATA.certificateConfig,
    ...(base.certificateConfig || {}),
    instituteName:
      base.certificateConfig?.instituteName === 'JHARNA INSTITUTE OF TECHNOLOGY (JIT)'
        ? INITIAL_APP_DATA.certificateConfig.instituteName
        : base.certificateConfig?.instituteName ||
          INITIAL_APP_DATA.certificateConfig.instituteName,
    isoLine:
      base.certificateConfig?.isoLine || INITIAL_APP_DATA.certificateConfig.isoLine,
    registerOffice:
      base.certificateConfig?.registerOffice ||
      INITIAL_APP_DATA.certificateConfig.registerOffice,
    qrTargetUrl:
      base.certificateConfig?.qrTargetUrl || INITIAL_APP_DATA.certificateConfig.qrTargetUrl,
    closingLine1:
      base.certificateConfig?.closingLine1 || INITIAL_APP_DATA.certificateConfig.closingLine1,
    closingLine2:
      base.certificateConfig?.closingLine2 || INITIAL_APP_DATA.certificateConfig.closingLine2,
    templateMode: 'official_jit' as const,
    customBackgroundDataUrl: undefined,
  };

  return {
    courses: Array.from(courseById.values()),
    students: Array.from(studentById.values()),
    questions: Array.from(questionById.values()),
    customQuestions: Array.from(customQuestionById.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    ),
    incomeEntries: Array.from(incomeByKey.values()).sort((a, b) => b.date.localeCompare(a.date)),
    spendEntries: Array.from(spendById.values()).sort((a, b) => b.date.localeCompare(a.date)),
    instituteContact: INITIAL_APP_DATA.instituteContact,
    certificateConfig: mergedCertConfig,
    globalMandatoryExamLock: Boolean(base.globalMandatoryExamLock),
    globalMandatoryExamLabel:
      base.globalMandatoryExamLabel || INITIAL_APP_DATA.globalMandatoryExamLabel,
    globalMandatoryExamTriggeredAt: base.globalMandatoryExamTriggeredAt,
  };
}

/**
 * Strictly READ-ONLY loader: never writes, deletes, resets, or mutates any localStorage key
 * or injects dummy student records on page load/refresh.
 */
export function loadAppData(): AppData {
  try {
    const primary = readStoredSnapshot(STORAGE_KEY);
    const legacy = readStoredSnapshot(LEGACY_STORAGE_KEY);
    const backup = readStoredSnapshot(BACKUP_STORAGE_KEY);

    const otherJitSnapshots: Array<Partial<AppData> | null> = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (
        k &&
        k !== STORAGE_KEY &&
        k !== LEGACY_STORAGE_KEY &&
        k !== BACKUP_STORAGE_KEY &&
        k !== DELETED_STUDENT_IDS_KEY &&
        /jit/i.test(k)
      ) {
        otherJitSnapshots.push(readStoredSnapshot(k));
      }
    }

    if (!primary && !legacy && !backup && otherJitSnapshots.every((x) => !x)) {
      return INITIAL_APP_DATA;
    }

    return mergeAppDataRecords(primary, [backup, legacy, ...otherJitSnapshots]);
  } catch {
    return INITIAL_APP_DATA;
  }
}

export function saveAppData(data: AppData, allowEmptyStudents = false): void {
  try {
    // Protect against accidental empty overwrite if local storage already holds student records
    if (data.students.length === 0 && !allowEmptyStudents) {
      const existing = readStoredSnapshot(STORAGE_KEY);
      if (existing && Array.isArray(existing.students) && existing.students.length > 0) {
        return;
      }
    }
    const serialized = JSON.stringify(data);
    localStorage.setItem(STORAGE_KEY, serialized);
    if (data.students.length > 0 || allowEmptyStudents) {
      localStorage.setItem(BACKUP_STORAGE_KEY, serialized);
    }
  } catch {
    // Handle storage quota gracefully without crashing
  }
}

export interface BackupStats {
  students: number;
  courses: number;
  questions: number;
  incomeEntries: number;
  spendEntries: number;
}

export function downloadJsonBackup(data: AppData): string {
  const today = getTodayISO();
  const filename = `JIT_Portal_Backup_${today}.json`;
  const payload = {
    app: 'JIT STUDENTS PORTAL',
    exportedAt: new Date().toISOString(),
    version: 2,
    data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function parseJsonBackup(
  rawText: string,
  currentData: AppData
): { data: AppData; stats: BackupStats } {
  const parsed = JSON.parse(rawText) as { data?: Partial<AppData> } & Partial<AppData>;
  const candidate: Partial<AppData> =
    parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

  if (!candidate || !Array.isArray(candidate.students)) {
    throw new Error('Invalid backup file: missing student records array.');
  }

  const merged = mergeAppDataRecords(candidate, [currentData], new Set());
  const stats: BackupStats = {
    students: merged.students.length,
    courses: merged.courses.length,
    questions: merged.questions.length,
    incomeEntries: merged.incomeEntries.length,
    spendEntries: merged.spendEntries.length,
  };
  return { data: merged, stats };
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthKey(key: string): string {
  const parts = key.split('-');
  if (parts.length !== 2) return key;
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  if (Number.isNaN(year) || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) return key;
  const dt = new Date(year, monthIdx, 1);
  return dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function getNextMonthKey(key: string): string {
  const [yStr, mStr] = key.split('-');
  let y = parseInt(yStr, 10);
  let m = parseInt(mStr, 10);
  if (Number.isNaN(y) || Number.isNaN(m)) return getMonthKey(new Date());
  m += 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function getPreviousMonthKey(key: string): string {
  const [yStr, mStr] = key.split('-');
  let y = parseInt(yStr, 10);
  let m = parseInt(mStr, 10);
  if (Number.isNaN(y) || Number.isNaN(m)) return getMonthKey(new Date());
  m -= 1;
  if (m < 1) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * Returns the latest fully completed month strictly BEFORE today's ongoing month.
 * Example: if today is 2026-12-20 (`2026-12`), returns `'2026-11'`.
 * On 2027-01-01 (`2027-01`), automatically returns `'2026-12'`.
 */
export function getLastCompletedMonthKey(today: Date = new Date()): string {
  return getPreviousMonthKey(getMonthKey(today));
}

export interface MonthOption {
  key: string;
  label: string;
  isFuture: boolean;
}

/**
 * Generates an ordered list of monthly fee periods starting from admissionDate month
 * through current month (plus any extra paid or explicitly included advance months).
 */
export function getMonthSequence(
  startDateISO: string,
  extraPaidKeys: string[] = [],
  extraFutureCount = 0
): MonthOption[] {
  const now = new Date();
  const currentKey = getMonthKey(now);

  let startKey = currentKey;
  if (startDateISO) {
    const parsed = new Date(`${startDateISO}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      startKey = getMonthKey(parsed);
    }
  }

  // Support up to 10 years back (120 months) so legacy joining dates like Jul 2023 never truncate
  const minDate = new Date(now.getFullYear(), now.getMonth() - 119, 1);
  const minKey = getMonthKey(minDate);
  if (startKey < minKey) startKey = minKey;

  let endKey = currentKey;
  for (let i = 0; i < extraFutureCount; i += 1) {
    endKey = getNextMonthKey(endKey);
  }
  if (startKey > endKey) {
    endKey = startKey;
  }

  const keys = new Set<string>();
  let cursor = startKey;
  let guard = 0;
  while (cursor <= endKey && guard < 120) {
    keys.add(cursor);
    cursor = getNextMonthKey(cursor);
    guard += 1;
  }

  extraPaidKeys.forEach((k) => {
    if (/^\d{4}-\d{2}$/.test(k)) {
      keys.add(k);
    }
  });

  return Array.from(keys)
    .sort()
    .map((key) => ({
      key,
      label: formatMonthKey(key),
      isFuture: key > currentKey,
    }));
}

export interface StudentPaymentSummary {
  allMonths: MonthOption[];
  paidMonthKeys: string[];
  paidMonthLabels: string[];
  dueMonthKeys: string[];
  dueMonthLabels: string[];
  dueCount: number;
  totalPaidAmount: number;
  totalDueAmount: number;
  paidUpToMonth?: string;
  paidUpToLabel?: string;
}

export interface CourseFeeSummary {
  totalCourseFee: number;
  totalPaid: number;
  dueBalance: number;
  payments: FeePayment[];
}

export function getAdmissionMonthKey(admissionDate?: string): string {
  if (admissionDate) {
    const parsed = new Date(`${admissionDate}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return getMonthKey(parsed);
    }
  }
  return getMonthKey(new Date());
}

export function getMonthsBetween(startKey: string, endKey: string): string[] {
  if (!/^\d{4}-\d{2}$/.test(startKey) || !/^\d{4}-\d{2}$/.test(endKey) || startKey > endKey) {
    return [];
  }
  const result: string[] = [];
  let cursor = startKey;
  let guard = 0;
  while (cursor <= endKey && guard < 120) {
    result.push(cursor);
    cursor = getNextMonthKey(cursor);
    guard += 1;
  }
  return result;
}

export function calculateCourseFeeSummary(student: Student): CourseFeeSummary {
  const totalCourseFee = Math.max(0, Number(student.totalCourseFee ?? student.admissionFee) || 0);
  const payments = Array.isArray(student.feeHistory) ? [...student.feeHistory] : [];
  payments.sort((a, b) => b.paidDate.localeCompare(a.paidDate));
  const totalPaid = payments.reduce((sum, p) => sum + Math.max(0, Number(p.amountPaid) || 0), 0);
  const dueBalance = totalCourseFee - totalPaid;
  return { totalCourseFee, totalPaid, dueBalance, payments };
}

/**
 * Returns the effective `paidUpTo` month (YYYY-MM) for a Regular student — single source of truth.
 * Explicit `paidUpTo` (or legacy `paidUpToMonth`) ALWAYS wins so stale `paidMonths` can never override it.
 * Falls back to the latest valid month in `paidMonths` ONLY if neither explicit field is present.
 */
export function getEffectivePaidUpToMonth(
  student: Pick<Student, 'studentType' | 'paidUpTo' | 'paidUpToMonth' | 'paidMonths'>
): string | undefined {
  if (student.studentType !== 'Regular') return undefined;
  if (typeof student.paidUpTo === 'string' && /^\d{4}-\d{2}$/.test(student.paidUpTo)) {
    return student.paidUpTo;
  }
  if (typeof student.paidUpToMonth === 'string' && /^\d{4}-\d{2}$/.test(student.paidUpToMonth)) {
    return student.paidUpToMonth;
  }
  let latest: string | undefined;
  if (Array.isArray(student.paidMonths)) {
    student.paidMonths.forEach((m) => {
      if (typeof m === 'string' && /^\d{4}-\d{2}$/.test(m)) {
        if (!latest || m > latest) latest = m;
      }
    });
  }
  return latest;
}

/**
 * Returns valid YYYY-MM extra paid months recorded beyond `paidUpTo` (deduplicated & sorted).
 */
export function getAdditionalPaidMonths(
  student: Pick<Student, 'studentType' | 'additionalPaidMonths' | 'admissionDate' | 'paidUpTo' | 'paidUpToMonth' | 'paidMonths'>
): string[] {
  if (student.studentType !== 'Regular' || !Array.isArray(student.additionalPaidMonths)) {
    return [];
  }
  const joinMonth = getAdmissionMonthKey(student.admissionDate);
  const paidUpTo = getEffectivePaidUpToMonth(student);
  return Array.from(
    new Set(
      student.additionalPaidMonths.filter(
        (m) =>
          typeof m === 'string' &&
          /^\d{4}-\d{2}$/.test(m) &&
          m >= joinMonth &&
          (!paidUpTo || m > paidUpTo)
      )
    )
  ).sort();
}

/**
 * Canonical builder for saving a Regular student's paid state:
 * - Auto-fills `paidMonths` with EVERY month from `joinMonth` through `paidUpTo` inclusive
 *   plus any valid `additionalPaidMonths` strictly beyond `paidUpTo`.
 * - Keeps `paidUpTo` and legacy `paidUpToMonth` 100% identical.
 */
export function buildCanonicalRegularPaymentFields(
  admissionDate: string,
  paidUpToInput?: string,
  additionalInput?: string[]
): {
  paidUpTo?: string;
  paidUpToMonth?: string;
  paidMonths: string[];
  additionalPaidMonths: string[];
} {
  const joinMonth = getAdmissionMonthKey(admissionDate);
  const cleanPaidUpTo =
    typeof paidUpToInput === 'string' && /^\d{4}-\d{2}$/.test(paidUpToInput)
      ? paidUpToInput
      : undefined;
  const cleanAdditional = Array.isArray(additionalInput)
    ? Array.from(
        new Set(
          additionalInput.filter(
            (m) =>
              typeof m === 'string' &&
              /^\d{4}-\d{2}$/.test(m) &&
              m >= joinMonth &&
              (!cleanPaidUpTo || m > cleanPaidUpTo)
          )
        )
      ).sort()
    : [];
  const rangeMonths =
    cleanPaidUpTo && cleanPaidUpTo >= joinMonth
      ? getMonthsBetween(joinMonth, cleanPaidUpTo)
      : [];
  const mergedPaidMonths = Array.from(new Set([...rangeMonths, ...cleanAdditional])).sort();
  return {
    paidUpTo: cleanPaidUpTo,
    paidUpToMonth: cleanPaidUpTo,
    paidMonths: mergedPaidMonths,
    additionalPaidMonths: cleanAdditional,
  };
}

/**
 * Returns the YYYY-MM month when a student was marked Inactive or Completed, if recorded.
 * - Inactive: uses `inactiveFromMonth` (YYYY-MM).
 * - Completed: uses `completionDate` (YYYY-MM-DD -> YYYY-MM).
 */
export function getStatusChangeMonth(student: Student): string | undefined {
  if (student.courseStatus === 'Inactive') {
    if (
      typeof student.inactiveFromMonth === 'string' &&
      /^\d{4}-\d{2}$/.test(student.inactiveFromMonth)
    ) {
      return student.inactiveFromMonth;
    }
    return undefined;
  }
  if (student.courseStatus === 'Completed') {
    if (
      typeof student.completionDate === 'string' &&
      /^\d{4}-\d{2}/.test(student.completionDate)
    ) {
      return student.completionDate.slice(0, 7);
    }
    return undefined;
  }
  return undefined;
}

/**
 * Exact completed-month due calculation for a Regular student.
 * A month M is counted as Due / Unpaid if and only if:
 *   paidUpTo < M <= lastCompletedMonth (and M >= joinMonth) AND M is not in additionalPaidMonths.
 * Never includes today's ongoing month.
 * Respects `statusChangeMonth` (`inactiveFromMonth` / `completionDate`) cutoff for Inactive/Completed students.
 */
export function getDueMonths(student: Student, today: Date = new Date()): string[] {
  if (student.studentType !== 'Regular') return [];

  let statusCutoffMonth: string | undefined;
  if (student.courseStatus === 'Inactive' || student.courseStatus === 'Completed') {
    statusCutoffMonth = getStatusChangeMonth(student);
    if (!statusCutoffMonth) return [];
  }

  const joinMonth = getAdmissionMonthKey(student.admissionDate);
  const lastCompletedMonth = getLastCompletedMonthKey(today);
  if (joinMonth > lastCompletedMonth) return [];

  const paidUpTo = getEffectivePaidUpToMonth(student);
  let startDueMonth = paidUpTo ? getNextMonthKey(paidUpTo) : joinMonth;
  if (startDueMonth < joinMonth) startDueMonth = joinMonth;

  if (startDueMonth > lastCompletedMonth) return [];

  let endDueMonth = lastCompletedMonth;
  if (statusCutoffMonth) {
    const lastActiveMonth = getPreviousMonthKey(statusCutoffMonth);
    if (lastActiveMonth < endDueMonth) endDueMonth = lastActiveMonth;
  }

  if (startDueMonth > endDueMonth) return [];

  const additionalSet = new Set(getAdditionalPaidMonths(student));
  return getMonthsBetween(startDueMonth, endDueMonth).filter((m) => !additionalSet.has(m));
}

/**
 * Strict month-by-month eligibility check for a Regular student.
 * Auto-fills the full paid range `joinMonth <= monthKey <= effectivePaidUpTo`
 * plus any explicitly ticked `additionalPaidMonths` (>= joinMonth).
 * Never uses today's date, save timestamp, or admissionFeePaid ("Adv Paid") flag.
 */
export function isRegularStudentPaidForMonth(student: Student, monthKey: string): boolean {
  if (student.studentType !== 'Regular') return false;
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return false;

  const admissionKey = getAdmissionMonthKey(student.admissionDate);
  if (monthKey < admissionKey) return false;

  const paidUpTo = getEffectivePaidUpToMonth(student);
  if (paidUpTo && monthKey <= paidUpTo) {
    return true;
  }

  if (
    Array.isArray(student.additionalPaidMonths) &&
    student.additionalPaidMonths.includes(monthKey)
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether an Approved student is considered Active in a specific month `M` (YYYY-MM).
 * - Before joining month (`M < joinMonth`): false.
 * - Active: true from joining month onward (`M >= joinMonth`).
 * - Inactive / Completed: if `statusChangeMonth` (`inactiveFromMonth` or `completionDate`) is set,
 *   true strictly for months BEFORE `statusChangeMonth` (`M < statusChangeMonth`) so historical
 *   summaries & Profit & Loss stay intact, and false from `statusChangeMonth` onward (`M >= statusChangeMonth`).
 *   Legacy records without a recorded cutoff month return false.
 */
export function isStudentActiveInMonth(student: Student, monthKey: string): boolean {
  if (student.approvalStatus !== 'Approved') return false;
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return false;

  const admissionKey = getAdmissionMonthKey(student.admissionDate);
  if (monthKey < admissionKey) return false;

  if (student.courseStatus === 'Inactive' || student.courseStatus === 'Completed') {
    const cutoffMonth = getStatusChangeMonth(student);
    if (!cutoffMonth) return false;
    return monthKey < cutoffMonth;
  }

  return true;
}

export interface MonthlyLedgerResult {
  monthKey: string;
  incomeEntries: ProfitLossIncomeEntry[];
  spendEntries: SpendEntry[];
  courseIncome: number;
  regularIncome: number;
  cafeIncome: number;
  totalIncome: number;
  totalSpend: number;
  netProfit: number;
}

/**
 * Single source of truth for Profit & Loss calculations for any month M (YYYY-MM).
 * Never uses today's date or record created/edited timestamps.
 * - Regular students: counted iff Approved, Active, Regular, and isRegularStudentPaidForMonth(st, M).
 *   Ignores stale auto-synced Regular snapshots so "Adv Paid" never leaks into unpaid/due months.
 * - Course students: counted strictly from feeHistory payments where paidDate belongs to month M.
 * - Manual (non-auto-synced) Course/Regular/Cyber Café entries & Spend entries are matched strictly by monthKey.
 */
export function calculateMonthlyLedger(data: AppData, monthKey: string): MonthlyLedgerResult {
  const incomeEntries: ProfitLossIncomeEntry[] = [];
  let courseIncome = 0;
  let regularIncome = 0;
  let cafeIncome = 0;

  if (/^\d{4}-\d{2}$/.test(monthKey)) {
    // 1. Live strict calculation for Approved students
    data.students.forEach((student) => {
      if (student.approvalStatus !== 'Approved') return;

      if (student.studentType === 'Regular') {
        if (!isStudentActiveInMonth(student, monthKey)) return;
        const monthlyFee = Math.max(0, Number(student.monthlyFee) || 0);
        if (monthlyFee <= 0) return;
        if (!isRegularStudentPaidForMonth(student, monthKey)) return;

        const recordedDate = student.paidMonthDates?.[monthKey] || `${monthKey}-01`;
        const entryDate = recordedDate.startsWith(monthKey) ? recordedDate : `${monthKey}-01`;
        const sourceKey = `stu:${student.id}:month:${monthKey}`;
        const effectivePaidUpTo = getEffectivePaidUpToMonth(student);
        incomeEntries.push({
          id: `inc-${sourceKey}`,
          sourceKey,
          category: 'Regular',
          studentId: student.id,
          studentName: student.name,
          label: `Monthly Fee (${formatMonthKey(monthKey)}) — ${student.name}`,
          amount: monthlyFee,
          monthKey,
          date: entryDate,
          note: effectivePaidUpTo
            ? `Paid up to ${formatMonthKey(effectivePaidUpTo)}`
            : `Marked Paid for ${formatMonthKey(monthKey)}`,
          isAutoSynced: true,
        });
        regularIncome += monthlyFee;
      } else {
        const payments = Array.isArray(student.feeHistory) ? student.feeHistory : [];
        payments.forEach((payment) => {
          const amount = Math.max(0, Number(payment.amountPaid) || 0);
          if (amount <= 0) return;
          const paidDate = payment.paidDate || '';
          if (!paidDate.startsWith(`${monthKey}-`) && paidDate.slice(0, 7) !== monthKey) return;
          const desc = (payment.remarks || payment.monthLabel || 'Course Payment').trim();
          const sourceKey = `stu:${student.id}:payment:${payment.id}`;
          incomeEntries.push({
            id: `inc-${sourceKey}`,
            sourceKey,
            category: 'Course',
            studentId: student.id,
            studentName: student.name,
            label: `${desc} — ${student.name}`,
            amount,
            monthKey,
            date: paidDate,
            note: `Payment from ${student.name} (${student.phone})`,
            isAutoSynced: true,
          });
          courseIncome += amount;
        });
      }
    });

    // 2. Manual (non-auto-synced) income entries (Cyber Café & any manual Course/Regular entries)
    data.incomeEntries.forEach((entry) => {
      if (entry.monthKey !== monthKey) return;
      if (entry.isAutoSynced) return;
      incomeEntries.push(entry);
      if (entry.category === 'Course') courseIncome += entry.amount;
      else if (entry.category === 'Regular') regularIncome += entry.amount;
      else cafeIncome += entry.amount;
    });
  }

  const spendEntries = data.spendEntries
    .filter((s) => s.monthKey === monthKey)
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalIncome = courseIncome + regularIncome + cafeIncome;
  const totalSpend = spendEntries.reduce((acc, s) => acc + s.amount, 0);
  const netProfit = totalIncome - totalSpend;

  incomeEntries.sort((a, b) => b.date.localeCompare(a.date) || a.label.localeCompare(b.label));

  return {
    monthKey,
    incomeEntries,
    spendEntries,
    courseIncome,
    regularIncome,
    cafeIncome,
    totalIncome,
    totalSpend,
    netProfit,
  };
}

export function calculateStudentPaymentSummary(
  student: Student,
  today: Date = new Date()
): StudentPaymentSummary {
  if (student.studentType === 'Course') {
    const courseSummary = calculateCourseFeeSummary(student);
    return {
      allMonths: [],
      paidMonthKeys: [],
      paidMonthLabels: [],
      dueMonthKeys: [],
      dueMonthLabels: [],
      dueCount: courseSummary.dueBalance > 0 ? 1 : 0,
      totalPaidAmount: courseSummary.totalPaid,
      totalDueAmount: Math.max(0, courseSummary.dueBalance),
    };
  }

  const paidUpToMonthRaw = getEffectivePaidUpToMonth(student);
  const joinMonth = getAdmissionMonthKey(student.admissionDate);
  const hasExplicitPaidUpTo =
    (typeof student.paidUpTo === 'string' && /^\d{4}-\d{2}$/.test(student.paidUpTo)) ||
    (typeof student.paidUpToMonth === 'string' && /^\d{4}-\d{2}$/.test(student.paidUpToMonth));
  const paidUpToMonth =
    paidUpToMonthRaw && (paidUpToMonthRaw >= joinMonth || hasExplicitPaidUpTo)
      ? paidUpToMonthRaw
      : undefined;
  const additionalPaid = getAdditionalPaidMonths(student);
  const extraKeys = [
    ...(Array.isArray(student.paidMonths) ? student.paidMonths : []),
    ...(Array.isArray(student.trackedMonths) ? student.trackedMonths : []),
    ...additionalPaid,
    ...(paidUpToMonth ? [paidUpToMonth] : []),
  ];
  const allMonths = getMonthSequence(student.admissionDate, extraKeys, 0);

  // Auto-fill paid range: EVERY month from joinMonth through effective paidUpTo + additionalPaidMonths
  const rangePaidKeys =
    paidUpToMonth && paidUpToMonth >= joinMonth
      ? getMonthsBetween(joinMonth, paidUpToMonth)
      : [];
  const paidMonthKeys = Array.from(new Set([...rangePaidKeys, ...additionalPaid])).sort();
  const paidMonthLabels = paidMonthKeys.map(formatMonthKey);

  // Exact completed-month due logic: paidUpTo < M <= lastCompletedMonth (never ongoing month)
  const dueMonthKeys = getDueMonths(student, today);
  const dueMonthLabels = dueMonthKeys.map(formatMonthKey);

  const monthlyFee = Math.max(0, Number(student.monthlyFee) || 0);
  return {
    allMonths,
    paidMonthKeys,
    paidMonthLabels,
    dueMonthKeys,
    dueMonthLabels,
    dueCount: dueMonthKeys.length,
    totalPaidAmount: paidMonthKeys.length * monthlyFee,
    totalDueAmount: dueMonthKeys.length * monthlyFee,
    paidUpToMonth,
    paidUpToLabel: paidUpToMonth ? formatMonthKey(paidUpToMonth) : undefined,
  };
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function getDayOfWeekFromDate(dateStr: string): DayOfWeek {
  const days: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return 'Mon';
  return days[parsed.getDay()];
}

export function formatReadableDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function generateRollId(existingStudents: Student[]): string {
  const year = new Date().getFullYear();
  const maxNum = existingStudents.reduce((acc, s) => {
    const parts = s.rollId.split('-');
    const num = parseInt(parts[parts.length - 1], 10);
    return Number.isNaN(num) ? acc : Math.max(acc, num);
  }, 100);
  return `JIT-${year}-${maxNum + 1}`;
}

export function generateReceiptNo(existingStudents: Student[]): string {
  const year = new Date().getFullYear();
  let count = 510;
  existingStudents.forEach((s) => {
    count += s.feeHistory.length;
  });
  return `JIT-RCP-${year}-${count + 1}`;
}

export function calculateAttendancePercentage(student: Student): number {
  if (!student.attendance.length) return 0;
  const present = student.attendance.filter((a) => a.status === 'Present').length;
  return Math.round((present / student.attendance.length) * 100);
}

const THREE_MONTHS_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Safely parses either a YYYY-MM-DD date string or a full ISO timestamp to epoch ms.
 */
export function parseFlexibleDateMs(dateStr?: string): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00`)
    : new Date(trimmed);
  const ms = parsed.getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Computes an ISO timestamp exactly 3 calendar months after the provided date.
 */
export function addThreeMonthsISO(baseDate: Date = new Date()): string {
  const next = new Date(baseDate.getTime());
  next.setMonth(next.getMonth() + 3);
  return next.toISOString();
}

/**
 * Checks whether an Active Approved student is locked by the 3-month mandatory exam policy.
 * Never locks Inactive, Completed, or Pending/Rejected students.
 * Never re-locks a student whose lastMandatoryExamDate / lastQuarterlyExamDate is within the last 3 months
 * (or whose nextMandatoryExamDate is in the future), unless an Admin explicitly re-triggers a lock afterwards.
 */
export function isStudentLockedByMandatoryExam(
  student: Student,
  globalLockEnabled = false,
  globalTriggeredAt?: string
): boolean {
  if (student.approvalStatus !== 'Approved' || student.courseStatus !== 'Active') {
    return false;
  }

  const now = Date.now();
  const candidateMs: number[] = [];
  const lastMandMs = parseFlexibleDateMs(student.lastMandatoryExamDate);
  if (lastMandMs !== null) candidateMs.push(lastMandMs);
  const lastQMs = parseFlexibleDateMs(student.lastQuarterlyExamDate);
  if (lastQMs !== null) candidateMs.push(lastQMs);
  if (Array.isArray(student.examHistory)) {
    student.examHistory.forEach((sub) => {
      if (sub && sub.isMandatoryQuarterly) {
        const subMs = parseFlexibleDateMs(sub.submittedAt);
        if (subMs !== null) candidateMs.push(subMs);
      }
    });
  }
  const latestMandatoryMs = candidateMs.length > 0 ? Math.max(...candidateMs) : null;
  const completedWithin3Months =
    latestMandatoryMs !== null && now - latestMandatoryMs < THREE_MONTHS_MS;
  const nextDueMs = parseFlexibleDateMs(student.nextMandatoryExamDate);
  const nextDueInFuture = nextDueMs !== null && nextDueMs > now;

  // 1. Global Mandatory Lock (only locks if student has not cleared this trigger)
  if (globalLockEnabled) {
    const triggerMs = parseFlexibleDateMs(globalTriggeredAt);
    const clearedByStamp =
      Boolean(globalTriggeredAt) &&
      student.mandatoryExamClearedGlobalAt === globalTriggeredAt;
    const clearedAfterTrigger =
      triggerMs !== null && latestMandatoryMs !== null && latestMandatoryMs >= triggerMs;
    const clearedWithoutTrigger =
      !globalTriggeredAt &&
      student.examLockActive === false &&
      (completedWithin3Months || nextDueInFuture);
    if (!clearedByStamp && !clearedAfterTrigger && !clearedWithoutTrigger) {
      return true;
    }
  }

  // 2. Explicit per-student Admin lock flag
  if (student.mandatoryExamDue && student.examLockActive !== false) {
    return true;
  }

  // 3. Student explicitly unlocked for the next 3 months after submitting
  if (nextDueInFuture || completedWithin3Months) {
    return false;
  }

  // 4. Fallback 90-day check from admissionDate
  const admMs = parseFlexibleDateMs(student.admissionDate);
  if (admMs === null) return false;
  return now - admMs >= THREE_MONTHS_MS;
}

/**
 * Automated 10th-of-Month + 3-Day Interval Reminder Logic
 * Triggers on 11th, 14th, 17th, 20th, 23rd, 26th, 29th of each month.
 */
export const REMINDER_CYCLE_DAYS = [11, 14, 17, 20, 23, 26, 29];

export function isReminderCycleDay(dayOfMonth: number): boolean {
  return dayOfMonth > 10 && (dayOfMonth - 11) % 3 === 0;
}

export function getNextReminderCycleDay(dayOfMonth: number): number {
  for (const d of REMINDER_CYCLE_DAYS) {
    if (d >= dayOfMonth) return d;
  }
  return 11; // Next month's 11th
}

export function buildFeeReminderMessage(studentName: string): string {
  return `Respected ${studentName}, warm greetings from JIT Computer Training Institute. This is a gentle reminder regarding your pending course fee for this month. Kindly ignore this message if already paid. Thank you!`;
}

export function buildSmsHref(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const formattedPhone = digits.length === 10 ? `+91${digits}` : `+${digits}`;
  return `sms:${formattedPhone}?body=${encodeURIComponent(message)}`;
}

export function buildWhatsAppHref(whatsappNumber: string, text: string): string {
  const digits = whatsappNumber.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function computeStudentGrade(points: number): string {
  if (points >= 150) return 'A+ (Distinction)';
  if (points >= 100) return 'A (First Class)';
  if (points >= 60) return 'B+ (Merit)';
  return 'B (Pass)';
}

export function getShortGradeFromPoints(points: number): string {
  if (points >= 150) return 'A+';
  if (points >= 100) return 'A';
  if (points >= 60) return 'B+';
  return 'A';
}

/**
 * Generates sequential Certificate No in exact format: JITCTI 0112, JITCTI 0113, ...
 * Starts sequentially after JITCTI 0111 if no higher number exists.
 */
export function generateNextCertificateNo(existingStudents: Student[]): string {
  let maxNum = 111;
  existingStudents.forEach((s) => {
    if (!s.certificateNo) return;
    const match = s.certificateNo.match(/(\d+)\s*$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) {
        maxNum = n;
      }
    }
  });
  return `JITCTI ${String(maxNum + 1).padStart(4, '0')}`;
}

export function buildCertificateFileName(
  studentName: string,
  certNo: string,
  ext: 'jpg' | 'png' | 'pdf'
): string {
  const safeName = studentName.trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Student';
  const safeCert = certNo.trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'JITCTI';
  return `JIT_Certificate_${safeName}_${safeCert}.${ext}`;
}

export function normalizePhone(val: string): string {
  return val.replace(/\D/g, '');
}

/**
 * Strips spaces, dashes, and leading +91 / 91 country prefix to return the clean 10-digit Indian mobile number
 * so logins like "9748883530", "+919748883530", and "97488 83530" always match reliably.
 */
export function canonicalPhone(val: string): string {
  const digits = val.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function normalizePhoneOrEmail(val: string): string {
  return val.trim().toLowerCase().replace(/\s+/g, '');
}

/**
 * Strict anti-duplicate auto-sync of a student's ticked Admission & Monthly fees
 * into the Profit & Loss income ledger under their Student Type ('Course' | 'Regular').
 * - Uses deterministic unique sourceKey per student + fee type + month/year.
 * - Automatically removes entries if Admin unticks any paid fee checkbox.
 * - Never touches other students' entries or manual Cyber Café entries.
 */
export function syncStudentIncomeEntries(
  existingEntries: ProfitLossIncomeEntry[],
  student: Student
): ProfitLossIncomeEntry[] {
  // Keep all entries NOT owned by this student
  const kept = existingEntries.filter(
    (entry) => !(entry.isAutoSynced && entry.studentId === student.id)
  );

  // Only sync Approved students
  if (student.approvalStatus !== 'Approved') {
    return kept;
  }

  const generated: ProfitLossIncomeEntry[] = [];

  if (student.studentType === 'Regular') {
    const monthlyAmount = Math.max(0, Number(student.monthlyFee) || 0);

    // Strict month-by-month sync for Regular students:
    //  - Includes active months (and historical months BEFORE inactiveFromMonth for Inactive students)
    //  - NEVER uses today's date / currentMonthKey
    //  - NEVER pushes admissionFeePaid ("Adv Paid") into any unpaid/due month
    if (monthlyAmount > 0) {
      const admissionKey = getAdmissionMonthKey(student.admissionDate);
      const effectivePaidUpTo = getEffectivePaidUpToMonth(student);
      const rangeMonths =
        effectivePaidUpTo && effectivePaidUpTo >= admissionKey
          ? getMonthsBetween(admissionKey, effectivePaidUpTo)
          : [];
      const additionalPaid = getAdditionalPaidMonths(student);
      const uniquePaidMonths = Array.from(new Set([...rangeMonths, ...additionalPaid]))
        .sort()
        .filter((mKey) => isStudentActiveInMonth(student, mKey));
      uniquePaidMonths.forEach((mKey) => {
        const sourceKey = `stu:${student.id}:month:${mKey}`;
        const rawDate = student.paidMonthDates?.[mKey] || `${mKey}-01`;
        const recordedDate = rawDate.startsWith(mKey) ? rawDate : `${mKey}-01`;
        generated.push({
          id: `inc-${sourceKey}`,
          sourceKey,
          category: 'Regular',
          studentId: student.id,
          studentName: student.name,
          label: `Monthly Fee (${formatMonthKey(mKey)}) — ${student.name}`,
          amount: monthlyAmount,
          monthKey: mKey,
          date: recordedDate,
          note: `Auto-synced from ${student.name} (${student.phone})`,
          isAutoSynced: true,
        });
      });
    }
  } else {
    // Student Type = 'Course': sync 100% of manual payment entries by exact paidDate month
    const payments = Array.isArray(student.feeHistory) ? student.feeHistory : [];
    payments.forEach((payment) => {
      const amount = Math.max(0, Number(payment.amountPaid) || 0);
      if (amount <= 0) return;
      const paidDate = payment.paidDate || '';
      if (!/^\d{4}-\d{2}/.test(paidDate)) return;
      const monthKey = paidDate.slice(0, 7);
      const desc = (payment.remarks || payment.monthLabel || 'Course Payment').trim();
      const sourceKey = `stu:${student.id}:payment:${payment.id}`;
      generated.push({
        id: `inc-${sourceKey}`,
        sourceKey,
        category: 'Course',
        studentId: student.id,
        studentName: student.name,
        label: `${desc} — ${student.name}`,
        amount,
        monthKey,
        date: paidDate,
        note: `Auto-synced from ${student.name} (${student.phone})`,
        isAutoSynced: true,
      });
    });
  }

  // Merge and guarantee strict sourceKey uniqueness
  const byKey = new Map<string, ProfitLossIncomeEntry>();
  [...kept, ...generated].forEach((item) => {
    const key = item.sourceKey || item.id;
    byKey.set(key, item);
  });

  return Array.from(byKey.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export function removeStudentIncomeEntries(
  existingEntries: ProfitLossIncomeEntry[],
  studentId: string
): ProfitLossIncomeEntry[] {
  return existingEntries.filter(
    (entry) => !(entry.isAutoSynced && entry.studentId === studentId)
  );
}

export function downloadCsvFile(filename: string, rows: (string | number)[][]): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = '\uFEFF' + rows.map((r) => r.map(escape).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
