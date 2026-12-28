export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export const ALL_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const FULL_DAY_NAMES: Record<DayOfWeek, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';
export type CourseStatus = 'Active' | 'Inactive' | 'Completed';
export type FeeStatus = 'Paid' | 'Due';
export type StudentType = 'Course' | 'Regular';
export type IncomeCategory = 'Course' | 'Regular' | 'Cyber Café';
export type QuizLanguage = 'en' | 'bn';
export type QuizCategory =
  | 'Basic Computer'
  | 'Computer Hardware'
  | 'MS Office'
  | 'General Knowledge'
  | 'Googly / Logic';

export interface Course {
  id: string;
  code: string;
  name: string;
  duration: string;
  description: string;
  syllabus: string[];
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  day: DayOfWeek;
  status: 'Present' | 'Absent';
}

export interface FeePayment {
  id: string;
  receiptNo: string;
  monthLabel: string;
  amountPaid: number;
  paidDate: string; // YYYY-MM-DD
  paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Card';
  remarks?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  date: string;
  type: 'fee' | 'exam' | 'notice' | 'certificate';
  read: boolean;
}

export interface ExamQuestion {
  id: string;
  courseId: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  points: number;
  category?: QuizCategory;
  explanation?: string;
}

export interface CustomQuestion {
  id: string;
  questionEn: string;
  questionBn: string;
  optionsEn: [string, string, string, string];
  optionsBn: [string, string, string, string];
  correctIndex: number;
  category: QuizCategory;
  explanationEn: string;
  explanationBn: string;
  sourceFileName?: string;
  createdAt: string;
}

export interface ExamSubmission {
  id: string;
  examTitle: string;
  submittedAt: string; // YYYY-MM-DD
  score: number;
  maxScore: number;
  percentage: number;
  isMandatoryQuarterly: boolean;
  language?: QuizLanguage;
  totalQuestions?: number;
  correctCount?: number;
  source?: 'ai' | 'bank';
}

export interface Student {
  id: string;
  rollId: string;
  name: string;
  phone: string;
  email: string; // Optional — may be empty string
  courseId: string;
  admissionDate: string; // Date of Joining (YYYY-MM-DD)
  studentType: StudentType; // 'Course' | 'Regular' (routes income to Profit & Loss)
  admissionFee: number; // Legacy/shared numeric fee field
  totalCourseFee?: number; // Total Course Fee in ₹ (for studentType = 'Course')
  admissionFeePaid: boolean; // For 'Regular': Advance Paid at Admission checkbox
  admissionFeePaidDate?: string; // YYYY-MM-DD
  monthlyFee: number; // For 'Regular': Unified Monthly / Advance Fee in ₹
  paidMonths: string[]; // Array of YYYY-MM keys marked Paid
  additionalPaidMonths?: string[]; // Optional individually ticked months strictly beyond paidUpTo
  trackedMonths?: string[]; // Manually managed month chips (YYYY-MM) for Regular students
  paidMonthDates?: Record<string, string>; // Optional paid date per month key
  paidUpTo?: string; // Canonical YYYY-MM last paid month (auto-fills joinMonth through paidUpTo)
  paidUpToMonth?: string; // Legacy alias kept in sync with paidUpTo (YYYY-MM)
  syncOnlyCurrentMonthToPnL?: boolean; // Defaults to true — avoids flooding P&L with old historical months
  approvalStatus: ApprovalStatus;
  courseStatus: CourseStatus; // Active | Inactive | Completed
  inactiveFromMonth?: string; // YYYY-MM cutoff month when Admin explicitly marked student Inactive
  completionDate?: string; // YYYY-MM-DD
  scheduledDays: DayOfWeek[];
  attendance: AttendanceRecord[];
  feeStatus: FeeStatus;
  autoReminderEnabled: boolean;
  feeHistory: FeePayment[];
  lastReminderSentAt?: string;
  examPoints: number;
  examHistory: ExamSubmission[];
  mandatoryExamDue: boolean;
  examLockActive?: boolean; // Explicit lock flag persisted on submit/admin toggle
  mandatoryExamLabel?: string;
  lastQuarterlyExamDate?: string; // YYYY-MM-DD
  lastMandatoryExamDate?: string; // ISO timestamp of most recent mandatory exam submission
  nextMandatoryExamDate?: string; // ISO timestamp (+3 months from lastMandatoryExamDate)
  mandatoryExamClearedGlobalAt?: string; // ISO timestamp/date matching globalMandatoryExamTriggeredAt
  seenQuizHashes?: string[]; // Per-student hashes of previously asked quiz questions (anti-repeat)
  seenQuizSnippets?: string[]; // Recent question snippets sent to generator to prevent repeats
  seenQuestionIds?: string[]; // IDs of Admin customQuestions already shown to this student
  completedSyllabusModules?: string[]; // Completed syllabus module IDs synced across Student & Admin
  awardDownloads?: Record<string, string>; // One-time award certificate download dates keyed by e.g. "year_2026" or "month_2026-12"
  // Official Certificate Fields (auto-populated & locked when status = Completed)
  photoDataUrl?: string; // Passport-size student photo (data URL)
  certificateNo?: string; // e.g. JITCTI 0112
  certificateDuration?: string; // e.g. 24 months
  certificateGrade?: string; // e.g. A+
  certificateIssuedYear?: string; // e.g. 2026
  notifications: NotificationItem[];
}

export interface CertificateConfig {
  instituteName: string;
  subtitle: string;
  registrationNo: string;
  isoLine: string;
  registerOffice: string;
  qrTargetUrl: string;
  closingLine1: string;
  closingLine2: string;
  directorName: string;
  directorTitle: string;
  sealText: string;
  templateMode: 'official_jit' | 'classic_gold' | 'royal_clean' | 'custom';
  isoBadgeDataUrl?: string;
  accreditationCrestDataUrl?: string;
  customBackgroundDataUrl?: string;
  directorSignatureDataUrl?: string;
}

export interface InstituteContact {
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  officeHours: string;
}

export interface ProfitLossIncomeEntry {
  id: string;
  sourceKey: string; // Unique key prevents duplicate auto-sync entries
  category: IncomeCategory;
  studentId?: string;
  studentName?: string;
  label: string;
  amount: number;
  monthKey: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  note?: string;
  isAutoSynced: boolean;
}

export interface SpendEntry {
  id: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  purpose: string; // 100% manual plain text entered by Admin
  amount: number;
  note?: string;
}

export interface AppData {
  courses: Course[];
  students: Student[];
  questions: ExamQuestion[];
  customQuestions: CustomQuestion[];
  certificateConfig: CertificateConfig;
  instituteContact: InstituteContact;
  incomeEntries: ProfitLossIncomeEntry[];
  spendEntries: SpendEntry[];
  globalMandatoryExamLock: boolean;
  globalMandatoryExamLabel: string;
  globalMandatoryExamTriggeredAt?: string;
}

export type AuthSession =
  | { role: 'guest' }
  | { role: 'admin'; username: string }
  | { role: 'student'; studentId: string };

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description?: string;
}
