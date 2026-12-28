import React, { useMemo, useState } from 'react';
import {
  Trophy,
  ClipboardCheck,
  Award,
  LogOut,
  Lock,
  CheckCircle2,
  Phone,
  MessageCircle,
  ArrowRight,
  Check,
  AlertCircle,
  UserCheck,
  Calendar,
  BookOpen,
  IndianRupee,
  Ban,
  Receipt,
  Globe,
  Loader2,
  Sparkles,
  RotateCcw,
  XCircle,
  Lightbulb,
  ArrowLeft,
  ChevronDown,
  Download,
  Medal,
} from 'lucide-react';
import { INSTITUTE_LOGO_IMAGE } from '../data/seedData';
import {
  AppData,
  ExamQuestion,
  ExamSubmission,
  QuizCategory,
  QuizLanguage,
  Student,
} from '../types';
import {
  buildWhatsAppHref,
  calculateCourseFeeSummary,
  calculateStudentPaymentSummary,
  formatINR,
  formatReadableDate,
  getTodayISO,
  isStudentLockedByMandatoryExam,
} from '../utils/helpers';
import {
  calculateExamStats,
  getAwardsForStudent,
  RankedStudentEntry,
} from '../utils/awards';
import { downloadAwardCertificatePDF } from '../utils/awardCertificate';
import {
  generateDynamic15Quiz,
  TranslatedQuestionPatch,
} from '../services/quizService';
import {
  computeSyllabusProgress,
  getCourseSyllabusModules,
  getEffectiveCourseForDisplay,
} from '../data/adcaSyllabus';
import { CertificateRenderer } from './CertificateRenderer';

const QUIZ_CATEGORY_STYLES: Record<QuizCategory, string> = {
  'Basic Computer': 'bg-blue-50 text-[#1E3A8A] border-blue-200',
  'Computer Hardware': 'bg-orange-50 text-orange-800 border-orange-200',
  'MS Office': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'General Knowledge': 'bg-amber-50 text-amber-800 border-amber-200',
  'Googly / Logic': 'bg-purple-50 text-purple-700 border-purple-200',
};

const QUIZ_TOPICS: QuizCategory[] = [
  'Basic Computer',
  'Computer Hardware',
  'MS Office',
  'General Knowledge',
  'Googly / Logic',
];

interface StudentPortalProps {
  data: AppData;
  student: Student;
  onLogout: () => void;
  onSubmitExam: (
    studentId: string,
    submission: ExamSubmission,
    unlockMandatory: boolean,
    seenMeta?: {
      hashes: string[];
      snippets: string[];
      seenQuestionIds?: string[];
      customPoolReset?: boolean;
    }
  ) => void;
  onRecordAwardDownload: (studentId: string, awardKey: string) => void;
  onRecordSeenQuestions?: (
    studentId: string,
    seenMeta: {
      hashes: string[];
      snippets: string[];
      seenQuestionIds?: string[];
      customPoolReset?: boolean;
    }
  ) => void;
  onCacheTranslatedQuestions?: (patches: TranslatedQuestionPatch[]) => void;
  onToggleSyllabusModule?: (studentId: string, moduleId: string) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, description?: string) => void;
}

type ActiveView = 'overview' | 'exam';

export const StudentPortal: React.FC<StudentPortalProps> = ({
  data,
  student,
  onLogout,
  onSubmitExam,
  onRecordAwardDownload,
  onRecordSeenQuestions,
  onCacheTranslatedQuestions,
  onToggleSyllabusModule,
  onNotify,
}) => {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [selectedLanguage, setSelectedLanguage] = useState<QuizLanguage>('en');
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [syllabusLang, setSyllabusLang] = useState<'both' | 'en' | 'bn'>('both');
  const [downloadingAwardKey, setDownloadingAwardKey] = useState<string | null>(null);
  const [examInProgress, setExamInProgress] = useState<{
    isMandatory: boolean;
    title: string;
    questions: ExamQuestion[];
    language: QuizLanguage;
    source: 'ai' | 'bank';
    newHashes: string[];
    newSnippets: string[];
    newSeenQuestionIds?: string[];
    customPoolReset?: boolean;
  } | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [lastResult, setLastResult] = useState<{
    title: string;
    score: number;
    maxScore: number;
    correctCount: number;
    totalQuestions: number;
    percentage: number;
    unlockedDashboard: boolean;
    language: QuizLanguage;
    source: 'ai' | 'bank';
    categoryBreakdown: Array<{ category: QuizCategory; correct: number; total: number }>;
    questions: ExamQuestion[];
    answers: Record<string, number>;
  } | null>(null);

  const course = useMemo(() => {
    const found = data.courses.find((c) => c.id === student.courseId);
    return found ? getEffectiveCourseForDisplay(found) : undefined;
  }, [data.courses, student.courseId]);

  const syllabusModules = useMemo(
    () => (course ? getCourseSyllabusModules(course) : []),
    [course]
  );

  const syllabusProgress = useMemo(
    () =>
      course
        ? computeSyllabusProgress(course, student.completedSyllabusModules)
        : { completed: 0, total: 0, percentage: 0 },
    [course, student.completedSyllabusModules]
  );

  const overallExamStats = useMemo(
    () => calculateExamStats(student),
    [student]
  );

  const earnedAwards = useMemo(
    () => getAwardsForStudent(data, student.id),
    [data, student.id]
  );

  const handleDownloadAward = async (entry: RankedStudentEntry) => {
    if (student.awardDownloads?.[entry.awardKey] || downloadingAwardKey) return;
    setDownloadingAwardKey(entry.awardKey);
    try {
      const fileName = await downloadAwardCertificatePDF(
        entry,
        data.certificateConfig,
        data.instituteContact
      );
      onRecordAwardDownload(student.id, entry.awardKey);
      onNotify(
        'success',
        `${entry.awardTitle} Certificate Downloaded`,
        `Saved ${fileName}. One-time download recorded for ${entry.periodLabel}.`
      );
    } catch {
      onNotify(
        'error',
        'Download Failed',
        'Could not generate the award certificate. Please try again.'
      );
    } finally {
      setDownloadingAwardKey(null);
    }
  };

  const paymentSummary = useMemo(
    () => calculateStudentPaymentSummary(student),
    [student]
  );

  const lastPaidMonthLabel = useMemo(() => {
    if (paymentSummary.paidUpToLabel) return paymentSummary.paidUpToLabel;
    if (paymentSummary.paidMonthLabels.length > 0) {
      return paymentSummary.paidMonthLabels[paymentSummary.paidMonthLabels.length - 1];
    }
    return null;
  }, [paymentSummary]);

  const courseFeeSummary = useMemo(
    () => calculateCourseFeeSummary(student),
    [student]
  );

  const isMandatoryLocked = useMemo(
    () =>
      isStudentLockedByMandatoryExam(
        student,
        data.globalMandatoryExamLock,
        data.globalMandatoryExamTriggeredAt
      ),
    [student, data.globalMandatoryExamLock, data.globalMandatoryExamTriggeredAt]
  );

  const nextMandatoryDueInfo = useMemo(() => {
    const parseToDate = (str?: string): Date | null => {
      if (!str || typeof str !== 'string') return null;
      const trimmed = str.trim();
      if (!trimmed) return null;
      const d = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
        ? new Date(`${trimmed}T00:00:00`)
        : new Date(trimmed);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const lastDateStr = student.lastMandatoryExamDate || student.lastQuarterlyExamDate;
    const explicitNext = parseToDate(student.nextMandatoryExamDate);
    let dueDate: Date | null = explicitNext;

    if (!dueDate) {
      const refDate = parseToDate(lastDateStr || student.admissionDate);
      if (!refDate) return null;
      dueDate = new Date(refDate.getTime() + 90 * 24 * 60 * 60 * 1000);
    }

    const diffDays = Math.ceil((dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    const y = dueDate.getFullYear();
    const m = String(dueDate.getMonth() + 1).padStart(2, '0');
    const d = String(dueDate.getDate()).padStart(2, '0');

    const lastParsed = parseToDate(lastDateStr);
    const lastIsoDate = lastParsed
      ? `${lastParsed.getFullYear()}-${String(lastParsed.getMonth() + 1).padStart(2, '0')}-${String(lastParsed.getDate()).padStart(2, '0')}`
      : null;

    return {
      dueDateLabel: formatReadableDate(`${y}-${m}-${d}`),
      daysLeft: Math.max(0, diffDays),
      lastExamDate: lastIsoDate ? formatReadableDate(lastIsoDate) : null,
    };
  }, [
    student.nextMandatoryExamDate,
    student.lastMandatoryExamDate,
    student.lastQuarterlyExamDate,
    student.admissionDate,
  ]);

  const startExam = async (isMandatory: boolean) => {
    if (isGeneratingQuiz) return;
    setIsGeneratingQuiz(true);
    try {
      const result = await generateDynamic15Quiz({
        studentId: student.id,
        language: selectedLanguage,
        courseId: student.courseId,
        courseName: course?.name,
        firestoreSeenHashes: student.seenQuizHashes,
        firestoreSeenSnippets: student.seenQuizSnippets,
        customQuestions: data.customQuestions || [],
        seenQuestionIds: student.seenQuestionIds || [],
        onTranslatedQuestions: onCacheTranslatedQuestions,
      });

      const langLabel = result.language === 'bn' ? 'বাংলা' : 'English';
      onRecordSeenQuestions?.(student.id, {
        hashes: result.newHashes,
        snippets: result.newSnippets,
        seenQuestionIds: result.newSeenQuestionIds,
        customPoolReset: result.customPoolReset,
      });
      setAnswers({});
      setLastResult(null);
      setExamInProgress({
        isMandatory,
        title: isMandatory
          ? student.mandatoryExamLabel ||
            data.globalMandatoryExamLabel ||
            `3-Month Mandatory Exam (${langLabel})`
          : `Practice Quiz — 15 Mixed MCQs (${langLabel})`,
        questions: result.questions,
        language: result.language,
        source: result.source,
        newHashes: result.newHashes,
        newSnippets: result.newSnippets,
        newSeenQuestionIds: result.newSeenQuestionIds,
        customPoolReset: result.customPoolReset,
      });
      setActiveView('exam');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onNotify(
        'info',
        result.source === 'ai'
          ? `15 Fresh AI Questions Ready (${langLabel})`
          : `15 Randomized Questions Ready (${langLabel})`,
        result.customCount > 0
          ? `Includes ${result.customCount} fresh institute bank question${result.customCount === 1 ? '' : 's'} + live questions.`
          : 'Covers Basic Computer, Computer Hardware, MS Office, GK & Googly / Logic.'
      );
    } catch {
      onNotify('error', 'Unable to Start Quiz', 'Please check your connection and try again.');
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleExamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examInProgress) return;

    const unanswered = examInProgress.questions.filter((q) => answers[q.id] === undefined);
    if (unanswered.length > 0) {
      onNotify(
        'warning',
        `${unanswered.length} Question${unanswered.length > 1 ? 's' : ''} Remaining`,
        'Please select an answer for all 15 questions before submitting.'
      );
      return;
    }

    let score = 0;
    let maxScore = 0;
    let correctCount = 0;
    const catMap = new Map<QuizCategory, { correct: number; total: number }>();

    examInProgress.questions.forEach((q) => {
      const cat: QuizCategory = q.category || 'Basic Computer';
      const current = catMap.get(cat) || { correct: 0, total: 0 };
      current.total += 1;
      maxScore += q.points;
      if (answers[q.id] === q.correctIndex) {
        score += q.points;
        correctCount += 1;
        current.correct += 1;
      }
      catMap.set(cat, current);
    });

    const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

    const submission: ExamSubmission = {
      id: `sub-${Date.now()}`,
      examTitle: examInProgress.title,
      submittedAt: getTodayISO(),
      score,
      maxScore,
      percentage,
      isMandatoryQuarterly: examInProgress.isMandatory,
      language: examInProgress.language,
      totalQuestions: examInProgress.questions.length,
      correctCount,
      source: examInProgress.source,
    };

    onSubmitExam(student.id, submission, examInProgress.isMandatory, {
      hashes: examInProgress.newHashes,
      snippets: examInProgress.newSnippets,
      seenQuestionIds: examInProgress.newSeenQuestionIds,
      customPoolReset: examInProgress.customPoolReset,
    });

    const categoryBreakdown = QUIZ_TOPICS.filter((c) => catMap.has(c)).map((category) => {
      const entry = catMap.get(category)!;
      return { category, correct: entry.correct, total: entry.total };
    });

    setLastResult({
      title: examInProgress.title,
      score,
      maxScore,
      correctCount,
      totalQuestions: examInProgress.questions.length,
      percentage,
      unlockedDashboard: examInProgress.isMandatory,
      language: examInProgress.language,
      source: examInProgress.source,
      categoryBreakdown,
      questions: examInProgress.questions,
      answers: { ...answers },
    });
    setExamInProgress(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    onNotify(
      'success',
      `Exam Submitted — +${score} Points`,
      examInProgress.isMandatory
        ? 'Your 3-month mandatory exam is complete and your portal is unlocked for the next 3 months.'
        : `You answered ${correctCount}/${examInProgress.questions.length} correctly (${percentage}%).`
    );
  };

  const renderLanguageSelector = () => (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
        <Globe className="w-3.5 h-3.5 text-[#1E3A8A]" />
        <span>Select Quiz Language / ভাষা নির্বাচন করুন</span>
      </div>
      <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 w-full sm:w-auto">
        <button
          type="button"
          disabled={isGeneratingQuiz}
          onClick={() => setSelectedLanguage('en')}
          className={`flex-1 sm:flex-initial px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap ${
            selectedLanguage === 'en'
              ? 'bg-[#1E3A8A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          English
        </button>
        <button
          type="button"
          disabled={isGeneratingQuiz}
          onClick={() => setSelectedLanguage('bn')}
          className={`flex-1 sm:flex-initial px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-colors whitespace-nowrap ${
            selectedLanguage === 'bn'
              ? 'bg-[#1E3A8A] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          বাংলা (Bengali)
        </button>
      </div>
    </div>
  );

  // =========================================================================
  // STRICT ACCESS CONTROL 1: STATUS = 'Inactive'
  // Show NO fees, joining date, course, exam, or any other details.
  // =========================================================================
  if (student.courseStatus === 'Inactive') {
    const whatsappMsg = `Hello JIT Computer Training Institute, my student portal account (${student.phone}) is currently showing as inactive. Please assist me.`;
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={INSTITUTE_LOGO_IMAGE}
                alt="Jharna Institute of Technology (JIT) Official Logo"
                referrerPolicy="no-referrer"
                className="h-10 sm:h-11 w-auto object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display font-bold text-sm sm:text-base text-[#0F172A] truncate">
                  JIT STUDENTS PORTAL
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  Jharna Institute of Technology (JIT)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto mb-5">
              <Ban className="w-7 h-7" />
            </div>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200 mb-3">
              Account Inactive
            </span>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed mt-2">
              Your account is currently inactive. Please contact JIT Computer Training Institute (+91 8961260151) for assistance.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
              <a
                href={`tel:${data.instituteContact.phone.replace(/\s+/g, '')}`}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap"
              >
                <Phone className="w-4 h-4" />
                Call +91 8961260151
              </a>
              <a
                href={buildWhatsAppHref(data.instituteContact.whatsapp, whatsappMsg)}
                target="_blank"
                rel="noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // STRICT ACCESS CONTROL 2: STATUS = 'Completed'
  // Show ONLY Student Name, Course Completion Message, and Download Certificate.
  // Hide monthly fees, paid/due months, joining date, exams, etc.
  // =========================================================================
  if (student.courseStatus === 'Completed') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4 no-print">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={INSTITUTE_LOGO_IMAGE}
                alt="Jharna Institute of Technology (JIT) Official Logo"
                referrerPolicy="no-referrer"
                className="h-10 sm:h-11 w-auto object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display font-bold text-sm sm:text-base text-[#0F172A] truncate">
                  JIT STUDENTS PORTAL
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  Jharna Institute of Technology (JIT)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          <section className="bg-white border border-amber-200 rounded-2xl p-6 sm:p-8 text-center shadow-xs no-print">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
              <Award className="w-7 h-7" />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                Completed
              </span>
              {student.certificateNo && (
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-mono-num font-bold bg-blue-50 text-[#1E3A8A] border border-blue-200">
                  {student.certificateNo}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
              {student.name}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-2.5 max-w-xl mx-auto leading-relaxed">
              Congratulations! You have successfully completed your{' '}
              <strong className="text-[#1E3A8A]">{course?.name || 'computer training'}</strong>{' '}
              course at JIT Computer Training Institute. Preview and download your official certificate below.
            </p>
          </section>

          <section className="bg-slate-100 border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-xs">
            <CertificateRenderer
              student={student}
              course={course}
              config={data.certificateConfig}
              showActions={true}
              onActionSuccess={(msg) => onNotify('success', 'Certificate Ready', msg)}
            />
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // STRICT ACCESS CONTROL 3: STATUS = 'Active'
  // Clean read-only dashboard displaying ONLY:
  // Student Name, Contact Number, Course Name, Date of Joining, Monthly Fees (₹),
  // Paid Months, Pending / Due Payments (count + list), and In-App MCQ Exam.
  // =========================================================================
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={INSTITUTE_LOGO_IMAGE}
              alt="Jharna Institute of Technology (JIT) Official Logo"
              referrerPolicy="no-referrer"
              className="h-10 sm:h-11 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display font-bold text-sm sm:text-base text-[#0F172A] truncate">
                JIT STUDENTS PORTAL
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                Jharna Institute of Technology (JIT)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Exam Points Pill */}
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] text-white"
              title="Total MCQ Exam Points Earned"
            >
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-mono-num text-sm font-bold">
                {student.examPoints}
              </span>
              <span className="text-[11px] text-slate-300 hidden sm:inline">Points</span>
              {overallExamStats.totalMaxPoints > 0 && (
                <span className="font-mono-num text-[11px] font-bold text-amber-300">
                  ({overallExamStats.averagePercentage}%)
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* 3-Month Mandatory Exam Lock Screen */}
        {isMandatoryLocked && !examInProgress && !lastResult?.unlockedDashboard ? (
          <div className="bg-white border border-amber-200 rounded-2xl p-6 sm:p-10 max-w-2xl mx-auto shadow-xs">
            <div className="w-14 h-14 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mb-6">
              <Lock className="w-7 h-7" />
            </div>

            <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide">
              3-Month Mandatory Exam Rule
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1.5 tracking-tight">
              Quarterly Mandatory Exam Required
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
              Before accessing your details and fee status, please complete your scheduled in-app MCQ exam assigned by Jharna Institute of Technology (JIT).
            </p>

            <div className="mt-6 py-4 border-y border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Exam</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {student.mandatoryExamLabel || data.globalMandatoryExamLabel || 'Quarterly MCQ'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Questions</p>
                <p className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  15 Mixed MCQs
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Topics</p>
                <p className="font-semibold text-slate-900 mt-0.5 text-xs leading-snug">
                  Basic Computer, Hardware, MS Office, GK &amp; Googly Logic
                </p>
              </div>
            </div>

            <div className="mt-6">{renderLanguageSelector()}</div>

            <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={isGeneratingQuiz}
                onClick={() => void startExam(true)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] disabled:opacity-70 rounded-lg transition-colors whitespace-nowrap"
              >
                {isGeneratingQuiz ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating 15 Fresh Questions...
                  </>
                ) : (
                  <>
                    Start Mandatory Exam (15 Qs)
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
              <span className="text-xs text-slate-500">
                Submitting adds points and unlocks your portal for the next 3 months.
              </span>
            </div>
          </div>
        ) : examInProgress ? (
          /* LIVE 15-QUESTION DYNAMIC MCQ EXAM PLAYER */
          <form
            onSubmit={handleExamSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs"
          >
            <div className="space-y-4 pb-5 border-b border-slate-200">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#1E3A8A] uppercase tracking-wide">
                      {examInProgress.isMandatory ? 'Mandatory 3-Month Exam' : 'Practice Test'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      <Globe className="w-3 h-3" />
                      {examInProgress.language === 'bn' ? 'বাংলা' : 'English'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <Sparkles className="w-3 h-3" />
                      {examInProgress.source === 'ai' ? 'Fresh AI Set' : 'Dynamic Set'}
                    </span>
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] mt-1.5">
                    {examInProgress.title}
                  </h1>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                    Answered: {Object.keys(answers).length}/{examInProgress.questions.length}
                  </span>
                  {!examInProgress.isMandatory && (
                    <button
                      type="button"
                      onClick={() => setExamInProgress(null)}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Progress Bar */}
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1E3A8A] transition-all duration-300"
                  style={{
                    width: `${
                      examInProgress.questions.length > 0
                        ? Math.round(
                            (Object.keys(answers).length / examInProgress.questions.length) * 100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-6">
              {examInProgress.questions.map((q, idx) => {
                const cat: QuizCategory = q.category || 'Basic Computer';
                return (
                  <div key={q.id} className="pb-6 border-b border-slate-100 last:border-b-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide border ${QUIZ_CATEGORY_STYLES[cat]}`}
                      >
                        {cat}
                      </span>
                      <span className="font-mono-num text-xs text-slate-500 whitespace-nowrap shrink-0">
                        {q.points} pts
                      </span>
                    </div>
                    <p className="text-sm sm:text-base font-semibold text-slate-900 mb-3 leading-relaxed">
                      <span className="font-mono-num text-[#1E3A8A] mr-2">
                        {idx + 1}/{examInProgress.questions.length}.
                      </span>
                      {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => {
                        const selected = answers[q.id] === optIdx;
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors flex items-center gap-3 ${
                              selected
                                ? 'border-[#1E3A8A] bg-blue-50 text-[#0F172A] font-semibold'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-md font-mono-num text-xs font-bold flex items-center justify-center shrink-0 ${
                                selected ? 'bg-[#1E3A8A] text-white' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-500">
                {examInProgress.isMandatory
                  ? 'Completing all 15 questions unlocks your dashboard for the next 3 months.'
                  : 'Your score and points will be added immediately after submission.'}
              </p>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                Submit Exam &amp; Claim Points
              </button>
            </div>
          </form>
        ) : (
          /* UNLOCKED ACTIVE STUDENT DASHBOARD */
          <>
            {/* Compact Tab Bar */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl shadow-xs">
                <button
                  type="button"
                  onClick={() => setActiveView('overview')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    activeView === 'overview'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  My Details &amp; Fees
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('exam')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    activeView === 'exam'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4" />
                  In-App MCQ Exam
                </button>
              </div>

              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Status: Active
              </span>
            </div>

            {activeView === 'overview' && (
              <div className="space-y-6">
                {/* Hall of Fame Award Certificates (Shown ONLY if student is Top 2 for Year or Month) */}
                {earnedAwards.length > 0 && (
                  <section className="bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#1E3A8A] border border-amber-400/50 rounded-2xl p-5 sm:p-6 text-white shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-300/40 text-amber-300 flex items-center justify-center shrink-0">
                          <Medal className="w-6 h-6" />
                        </div>
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                            JIT Hall of Fame Winner
                          </p>
                          <h2 className="font-display text-lg font-bold text-white leading-tight">
                            Congratulations! Your Award Certificate Is Ready
                          </h2>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {earnedAwards.map((award) => {
                        const downloadedDate = student.awardDownloads?.[award.awardKey];
                        const isDownloaded = Boolean(downloadedDate);
                        const isBusy = downloadingAwardKey === award.awardKey;

                        return (
                          <div
                            key={award.awardKey}
                            className="bg-white/10 border border-white/15 rounded-xl p-4 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-400 text-[#0F172A]">
                                  Rank #{award.rank}
                                </span>
                                <span className="font-mono-num text-[11px] font-semibold text-amber-200">
                                  {award.periodLabel}
                                </span>
                              </div>
                              <h3 className="font-display font-bold text-base text-white pt-1">
                                {award.awardTitle}
                              </h3>
                              <p className="font-mono-num text-xs text-slate-200">
                                {award.points} Pts · {award.averagePercentage}% Avg
                                {award.isPaymentRegular ? ' · 0 Due ✓' : ''}
                              </p>
                            </div>

                            {isDownloaded ? (
                              <button
                                type="button"
                                disabled
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 cursor-not-allowed"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                Already Downloaded ✓
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDownloadAward(award)}
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0F172A] transition-colors disabled:opacity-70"
                              >
                                {isBusy ? (
                                  <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Preparing Certificate...
                                  </>
                                ) : (
                                  <>
                                    <Download className="w-4 h-4" />
                                    Download Award Certificate
                                  </>
                                )}
                              </button>
                            )}
                            {isDownloaded && (
                              <p className="text-[10px] text-slate-300 text-center font-mono-num">
                                Downloaded on {formatReadableDate(downloadedDate)} · One-time limit per period
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Student Details Card */}
                <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
                  <h2 className="font-display text-lg font-bold text-[#0F172A] mb-4">
                    Student Details
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                      <p className="text-xs font-medium text-slate-500">Student Name</p>
                      <p className="font-display font-bold text-base text-[#0F172A] mt-1">
                        {student.name}
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                      <p className="text-xs font-medium text-slate-500">Contact Number</p>
                      <p className="font-mono-num font-bold text-base text-[#0F172A] mt-1">
                        {student.phone}
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <BookOpen className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        <span>Course Name</span>
                      </div>
                      <p className="font-semibold text-sm sm:text-base text-[#0F172A] mt-1">
                        {course ? `${course.name} (${course.code})` : '—'}
                      </p>
                      {course && syllabusModules.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSyllabusOpen((prev) => !prev)}
                          aria-expanded={syllabusOpen}
                          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A] hover:text-[#0F172A] transition-colors"
                        >
                          <span>View Course Syllabus / কী কী শিখবে</span>
                          {syllabusProgress.completed > 0 && (
                            <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              {syllabusProgress.completed}/{syllabusProgress.total}
                            </span>
                          )}
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-200 ${
                              syllabusOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      )}
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Calendar className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        <span>Date of Joining</span>
                      </div>
                      <p className="font-mono-num font-bold text-base text-[#0F172A] mt-1">
                        {formatReadableDate(student.admissionDate)}
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <IndianRupee className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        <span>
                          {student.studentType === 'Regular'
                            ? 'Monthly / Advance Fee'
                            : 'Total Course Fee'}
                        </span>
                      </div>
                      <p className="font-mono-num font-bold text-base text-[#1E3A8A] mt-1">
                        {student.studentType === 'Regular'
                          ? `${formatINR(student.monthlyFee)} / month`
                          : formatINR(courseFeeSummary.totalCourseFee)}
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <Trophy className="w-3.5 h-3.5 text-amber-500" />
                        <span>Total Exam Points</span>
                      </div>
                      <p className="font-mono-num font-bold text-base text-[#0F172A] mt-1">
                        {student.examPoints} Points
                        {overallExamStats.totalMaxPoints > 0 && (
                          <span className="ml-1.5 text-sm font-bold text-emerald-700">
                            ({overallExamStats.averagePercentage}%)
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Expandable Course Syllabus Accordion Panel */}
                  {syllabusOpen && course && syllabusModules.length > 0 && (
                    <div className="mt-4 bg-blue-50/50 border border-blue-200 rounded-xl p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <BookOpen className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                          <h3 className="font-display font-bold text-sm sm:text-base text-[#0F172A]">
                            {course.name} — Syllabus / কী কী শিখবে
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center p-0.5 bg-white border border-blue-200 rounded-lg text-[11px] font-bold">
                            {(
                              [
                                { id: 'both', label: 'EN + বাংলা' },
                                { id: 'en', label: 'English' },
                                { id: 'bn', label: 'বাংলা' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setSyllabusLang(opt.id)}
                                className={`px-2 py-1 rounded-md transition-colors ${
                                  syllabusLang === opt.id
                                    ? 'bg-[#1E3A8A] text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          <span className="font-mono-num text-[11px] font-bold px-2.5 py-1 rounded-full bg-white text-[#1E3A8A] border border-blue-200">
                            {course.duration} · {syllabusModules.length} Modules
                          </span>
                        </div>
                      </div>

                      {/* Completion Progress Bar */}
                      <div className="bg-white border border-blue-100 rounded-xl p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#0F172A]">
                            Chapter Completion Progress / অধ্যায়ের অগ্রগতি
                          </span>
                          <span className="font-mono-num font-bold text-emerald-700">
                            {syllabusProgress.completed} / {syllabusProgress.total} Completed ({syllabusProgress.percentage}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                            style={{ width: `${syllabusProgress.percentage}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Tick the checkbox beside any module once you complete it — synced with the Admin Panel automatically.
                        </p>
                      </div>

                      {/* Interactive Bilingual Syllabus Checklist */}
                      <ul className="space-y-2.5">
                        {syllabusModules.map((mod, idx) => {
                          const isChecked = Boolean(
                            student.completedSyllabusModules?.includes(mod.id)
                          );
                          return (
                            <li
                              key={mod.id}
                              className={`rounded-xl border transition-colors ${
                                isChecked
                                  ? 'bg-emerald-50/75 border-emerald-300'
                                  : 'bg-white border-blue-100 hover:border-blue-200'
                              }`}
                            >
                              <label className="flex items-start gap-3 p-3 sm:p-3.5 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => onToggleSyllabusModule?.(student.id, mod.id)}
                                  className="sr-only"
                                />
                                <span
                                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                    isChecked
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : 'bg-white border-slate-300 text-transparent hover:border-[#1E3A8A]'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </span>

                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#1E3A8A]/10 text-[#1E3A8A]">
                                      {String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <span
                                      className={`font-display font-bold text-xs sm:text-sm ${
                                        isChecked ? 'text-emerald-950' : 'text-[#0F172A]'
                                      }`}
                                    >
                                      {syllabusLang === 'bn' && mod.titleBn
                                        ? mod.titleBn
                                        : syllabusLang === 'en'
                                          ? mod.titleEn
                                          : mod.titleBn
                                            ? `${mod.titleEn} / ${mod.titleBn}`
                                            : mod.titleEn}
                                    </span>
                                    {isChecked && (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                        Completed ✓
                                      </span>
                                    )}
                                  </div>

                                  {(mod.detailEn || mod.detailBn) && (
                                    <div className="text-xs leading-relaxed text-slate-600 space-y-0.5 pl-0.5">
                                      {(syllabusLang === 'both' || syllabusLang === 'en') &&
                                        mod.detailEn && <p>{mod.detailEn}</p>}
                                      {(syllabusLang === 'both' || syllabusLang === 'bn') &&
                                        mod.detailBn && (
                                          <p className="text-slate-700">{mod.detailBn}</p>
                                        )}
                                    </div>
                                  )}

                                  {mod.subItems && mod.subItems.length > 0 && (
                                    <div className="grid grid-cols-1 gap-2 pt-1.5 pl-1">
                                      {mod.subItems.map((sub) => (
                                        <div
                                          key={sub.label}
                                          className={`rounded-lg px-3 py-2 border text-xs ${
                                            isChecked
                                              ? 'bg-white/80 border-emerald-200'
                                              : 'bg-slate-50/90 border-slate-200'
                                          }`}
                                        >
                                          <p className="font-bold text-[#1E3A8A]">{sub.label}</p>
                                          {(syllabusLang === 'both' || syllabusLang === 'en') && (
                                            <p className="text-slate-600 mt-0.5 leading-relaxed">
                                              {sub.en}
                                            </p>
                                          )}
                                          {(syllabusLang === 'both' || syllabusLang === 'bn') && (
                                            <p className="text-slate-700 mt-0.5 leading-relaxed">
                                              {sub.bn}
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </section>

                {/* Dedicated Fee Breakdown by Student Type (Regular vs Course) */}
                {student.studentType === 'Regular' ? (
                  <div className="space-y-6">
                    {/* Advance Paid at Admission Status Banner */}
                    <section className="bg-white border border-slate-200 rounded-2xl px-6 py-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            student.admissionFeePaid
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs text-slate-500 font-medium">
                            Advance Paid at Admission
                          </p>
                          <p className="text-sm font-bold text-[#0F172A]">
                            {student.admissionFeePaid
                              ? `Paid (${formatINR(student.monthlyFee)})`
                              : 'Not Paid Yet'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${
                          student.admissionFeePaid
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {student.admissionFeePaid ? 'Advance Paid' : 'Pending'}
                      </span>
                    </section>

                    {/* Paid Up To Summary Banner (when set by Admin) */}
                    {paymentSummary.paidUpToLabel && (
                      <section className="bg-emerald-50/70 border border-emerald-200 rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                          <p className="text-sm font-bold text-[#0F172A]">
                            Paid up to:{' '}
                            <span className="text-emerald-800">{paymentSummary.paidUpToLabel}</span>
                          </p>
                        </div>
                        <span
                          className={`font-mono-num text-xs font-bold px-3 py-1 rounded-full border ${
                            paymentSummary.dueCount > 0
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          {paymentSummary.dueCount > 0
                            ? `${paymentSummary.dueCount} Due (${paymentSummary.dueMonthLabels.join(', ')})`
                            : '0 Due · Up to Date'}
                        </span>
                      </section>
                    )}

                    {/* Paid Months & Unpaid / Due Months */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Paid Months — Clean UI showing ONLY the single most recent / last paid month */}
                      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col">
                        <div className="flex items-center justify-between gap-2 mb-4">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                            <h3 className="font-display text-base font-bold text-[#0F172A]">
                              Paid Months
                            </h3>
                          </div>
                          <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {paymentSummary.paidMonthLabels.length} Paid
                          </span>
                        </div>

                        {!lastPaidMonthLabel ? (
                          <p className="text-sm text-slate-500 bg-slate-50 rounded-xl p-4 border border-slate-100">
                            No months marked as paid yet.
                          </p>
                        ) : (
                          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-3.5 flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                              <CheckCircle2 className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="text-[11px] font-medium text-emerald-700 uppercase tracking-wide">
                                Most Recent Payment
                              </p>
                              <p className="font-display text-sm sm:text-base font-bold text-emerald-950">
                                Last Paid: {lastPaidMonthLabel}
                              </p>
                            </div>
                          </div>
                        )}
                      </section>

                      {/* Pending / Due Months */}
                      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col">
                        <div className="flex items-center justify-between gap-2 mb-4">
                          <div className="flex items-center gap-2">
                            {paymentSummary.dueCount > 0 ? (
                              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                            )}
                            <h3 className="font-display text-base font-bold text-[#0F172A]">
                              Unpaid / Due Months
                            </h3>
                          </div>
                          <span
                            className={`font-mono-num text-xs font-bold px-2.5 py-1 rounded-full border ${
                              paymentSummary.dueCount > 0
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {paymentSummary.dueCount}{' '}
                            {paymentSummary.dueCount === 1 ? 'Month' : 'Months'} Due
                          </span>
                        </div>

                        {paymentSummary.dueCount === 0 ? (
                          <p className="text-sm text-emerald-800 bg-emerald-50 rounded-xl p-4 border border-emerald-200 font-medium">
                            All payments are up to date! Zero pending months.
                          </p>
                        ) : (
                          <div className="space-y-4">
                            <div className="flex flex-wrap gap-2">
                              {paymentSummary.dueMonthLabels.map((label) => (
                                <span
                                  key={label}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-800 border border-red-200"
                                >
                                  {label}
                                </span>
                              ))}
                            </div>
                            {student.monthlyFee > 0 && (
                              <p className="text-xs text-slate-600 pt-3 border-t border-slate-100">
                                Total Due Amount:{' '}
                                <strong className="font-mono-num text-sm text-red-700">
                                  {formatINR(paymentSummary.totalDueAmount)}
                                </strong>
                              </p>
                            )}
                          </div>
                        )}
                      </section>
                    </div>
                  </div>
                ) : (
                  /* COURSE STUDENT: Total Course Fee, Total Paid, Due Balance + Manual Payments List */
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                        <p className="text-xs font-medium text-slate-500">Total Course Fee</p>
                        <p className="font-mono-num text-2xl font-bold text-[#0F172A] mt-1">
                          {formatINR(courseFeeSummary.totalCourseFee)}
                        </p>
                      </div>
                      <div className="bg-white border border-emerald-200 rounded-2xl p-5 shadow-xs">
                        <p className="text-xs font-medium text-emerald-700">Total Paid</p>
                        <p className="font-mono-num text-2xl font-bold text-emerald-700 mt-1">
                          {formatINR(courseFeeSummary.totalPaid)}
                        </p>
                      </div>
                      <div
                        className={`bg-white border rounded-2xl p-5 shadow-xs ${
                          courseFeeSummary.dueBalance > 0
                            ? 'border-red-200'
                            : 'border-emerald-200'
                        }`}
                      >
                        <p
                          className={`text-xs font-medium ${
                            courseFeeSummary.dueBalance > 0
                              ? 'text-red-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          Due Balance
                        </p>
                        <p
                          className={`font-mono-num text-2xl font-bold mt-1 ${
                            courseFeeSummary.dueBalance > 0
                              ? 'text-red-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatINR(Math.max(0, courseFeeSummary.dueBalance))}
                        </p>
                      </div>
                    </div>

                    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Receipt className="w-5 h-5 text-[#1E3A8A]" />
                          <h3 className="font-display text-base font-bold text-[#0F172A]">
                            Manual Payments History
                          </h3>
                        </div>
                        <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-[#1E3A8A] border border-blue-200">
                          {courseFeeSummary.payments.length}{' '}
                          {courseFeeSummary.payments.length === 1 ? 'Payment' : 'Payments'}
                        </span>
                      </div>

                      {courseFeeSummary.payments.length === 0 ? (
                        <p className="p-6 text-sm text-slate-500 text-center">
                          No payments recorded yet. Contact JIT Computer Training Institute for any queries.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {courseFeeSummary.payments.map((p) => (
                            <div
                              key={p.id}
                              className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#0F172A]">
                                  {p.remarks || p.monthLabel || 'Course Payment'}
                                </p>
                                <p className="text-xs font-mono-num text-slate-500 mt-0.5">
                                  {formatReadableDate(p.paidDate)}
                                </p>
                              </div>
                              <p className="font-mono-num text-sm font-bold text-emerald-700 shrink-0">
                                {formatINR(p.amountPaid)}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* Help / Contact Note */}
                <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                  <span>Need help with your fees or account details?</span>
                  <div className="flex flex-wrap items-center gap-3 font-mono-num font-semibold">
                    <a
                      href={`tel:${data.instituteContact.phone.replace(/\s+/g, '')}`}
                      className="text-[#1E3A8A] hover:underline"
                    >
                      {data.instituteContact.phone}
                    </a>
                    <a
                      href={`mailto:${data.instituteContact.email}`}
                      className="text-[#1E3A8A] hover:underline"
                    >
                      {data.instituteContact.email}
                    </a>
                  </div>
                </div>
              </div>
            )}

            {activeView === 'exam' && (
              <div className="space-y-6">
                {lastResult ? (
                  (() => {
                    const isBn = lastResult.language === 'bn';
                    const wrongCount = lastResult.questions.filter(
                      (q) =>
                        lastResult.answers[q.id] !== undefined &&
                        lastResult.answers[q.id] !== q.correctIndex
                    ).length;
                    const unansweredCount = lastResult.questions.filter(
                      (q) => lastResult.answers[q.id] === undefined
                    ).length;
                    const tone =
                      lastResult.percentage >= 70
                        ? {
                            ring: 'border-emerald-200',
                            badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                            accent: 'text-emerald-700',
                          }
                        : lastResult.percentage >= 40
                        ? {
                            ring: 'border-blue-200',
                            badgeBg: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
                            accent: 'text-[#1E3A8A]',
                          }
                        : {
                            ring: 'border-amber-200',
                            badgeBg: 'bg-amber-50 text-amber-800 border-amber-200',
                            accent: 'text-amber-700',
                          };

                    return (
                      <div className="space-y-6">
                        {/* Top Summary Card */}
                        <section
                          className={`bg-white border ${tone.ring} rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${tone.badgeBg}`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {isBn ? 'ফলাফল ও উত্তর পর্যালোচনা' : 'Result & Answer Review'}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <Globe className="w-3 h-3" />
                                  {isBn ? 'বাংলা' : 'English'}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                  <Sparkles className="w-3 h-3" />
                                  {lastResult.source === 'ai' ? 'Fresh AI Set' : 'Dynamic Set'}
                                </span>
                              </div>
                              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">
                                {lastResult.title}
                              </h2>
                              {lastResult.unlockedDashboard && (
                                <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                                  {isBn
                                    ? '৩ মাসের বাধ্যতামূলক পরীক্ষা সম্পন্ন হয়েছে — আপনার পোর্টাল আগামী ৩ মাসের জন্য আনলক করা হয়েছে।'
                                    : 'Mandatory 3-Month Exam cleared — your portal is unlocked for the next 3 months.'}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setLastResult(null);
                                  setActiveView('overview');
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                              >
                                <ArrowLeft className="w-4 h-4" />
                                Back to Dashboard
                              </button>
                              <button
                                type="button"
                                disabled={isGeneratingQuiz}
                                onClick={() => void startExam(false)}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] disabled:opacity-70 rounded-lg transition-colors whitespace-nowrap"
                              >
                                {isGeneratingQuiz ? (
                                  <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    {isBn ? 'নতুন প্রশ্ন তৈরি হচ্ছে...' : 'Generating...'}
                                  </>
                                ) : (
                                  <>
                                    <RotateCcw className="w-4 h-4" />
                                    Start New Quiz
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Score, Points & Percentage Metrics */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                                {isBn ? 'স্কোর (সঠিক উত্তর)' : 'Score'}
                              </p>
                              <p className="font-mono-num text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
                                {lastResult.correctCount} / {lastResult.totalQuestions}
                              </p>
                              <p className="text-xs text-slate-500 mt-1 font-mono-num">
                                <span className="text-emerald-700 font-semibold">
                                  {lastResult.correctCount} {isBn ? 'সঠিক' : 'Correct'}
                                </span>
                                {' · '}
                                <span className="text-red-600 font-semibold">
                                  {wrongCount} {isBn ? 'ভুল' : 'Wrong'}
                                </span>
                                {unansweredCount > 0 && (
                                  <>
                                    {' · '}
                                    <span className="text-slate-600 font-semibold">
                                      {unansweredCount} {isBn ? 'উত্তরহীন' : 'Skipped'}
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>

                            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
                              <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
                                {isBn ? 'অর্জিত পয়েন্ট' : 'Points Earned'}
                              </p>
                              <p className="font-mono-num text-2xl sm:text-3xl font-bold text-emerald-800 mt-1">
                                +{lastResult.score} / {lastResult.maxScore}
                              </p>
                              <p className="text-xs text-emerald-700 mt-1">
                                {isBn ? 'আপনার মোট পয়েন্টে যোগ হয়েছে' : 'Added to your portal points'}
                              </p>
                            </div>

                            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4">
                              <p className="text-xs font-semibold text-[#1E3A8A] uppercase tracking-wide">
                                {isBn ? 'শতকরা হার' : 'Percentage'}
                              </p>
                              <p className={`font-mono-num text-2xl sm:text-3xl font-bold mt-1 ${tone.accent}`}>
                                {lastResult.percentage}%
                              </p>
                              <div className="h-1.5 w-full bg-white rounded-full overflow-hidden mt-2.5 border border-blue-100">
                                <div
                                  className="h-full bg-[#1E3A8A] rounded-full transition-all"
                                  style={{ width: `${Math.min(100, Math.max(0, lastResult.percentage))}%` }}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Category Breakdown */}
                          {lastResult.categoryBreakdown.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-4 border-t border-slate-100">
                              {lastResult.categoryBreakdown.map((item) => (
                                <div
                                  key={item.category}
                                  className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5"
                                >
                                  <p className="text-[10px] font-bold text-slate-600 uppercase truncate">
                                    {item.category}
                                  </p>
                                  <p className="font-mono-num text-sm font-bold text-[#0F172A] mt-0.5">
                                    {item.correct} / {item.total}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </section>

                        {/* Question-by-Question Review (All 15 Questions) */}
                        <section className="space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                            <div>
                              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                                {isBn
                                  ? `উত্তর পর্যালোচনা (${lastResult.questions.length}টি প্রশ্ন)`
                                  : `Question-by-Question Review (${lastResult.questions.length} Questions)`}
                              </h3>
                              <p className="text-xs sm:text-sm text-slate-600">
                                {isBn
                                  ? 'প্রতিটি প্রশ্নের আপনার উত্তর, সঠিক উত্তর ও বিস্তারিত ব্যাখ্যা নিচে দেওয়া হলো।'
                                  : 'Check your selected answer, the correct answer, and explanation for every question.'}
                              </p>
                            </div>
                          </div>

                          <div className="space-y-4">
                            {lastResult.questions.map((q, idx) => {
                              const cat: QuizCategory = q.category || 'Basic Computer';
                              const studentIdx = lastResult.answers[q.id];
                              const isUnanswered = studentIdx === undefined;
                              const isCorrect = !isUnanswered && studentIdx === q.correctIndex;
                              const explanationText =
                                (q.explanation && q.explanation.trim()) ||
                                (isBn
                                  ? `সঠিক উত্তর হলো: ${q.options[q.correctIndex]}।`
                                  : `The correct answer is: ${q.options[q.correctIndex]}.`);

                              return (
                                <article
                                  key={`${q.id}-${idx}`}
                                  className={`bg-white border rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs ${
                                    isCorrect
                                      ? 'border-emerald-200'
                                      : isUnanswered
                                      ? 'border-slate-200'
                                      : 'border-red-200'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-md bg-slate-900 text-white">
                                        Q{idx + 1}
                                      </span>
                                      <span
                                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${QUIZ_CATEGORY_STYLES[cat]}`}
                                      >
                                        {cat}
                                      </span>
                                    </div>

                                    {isCorrect ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        <Check className="w-3.5 h-3.5" />
                                        {isBn ? '✓ সঠিক' : '✓ Correct'}
                                      </span>
                                    ) : isUnanswered ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                        <AlertCircle className="w-3.5 h-3.5" />
                                        {isBn ? 'উত্তর দেওয়া হয়নি' : 'Not Answered'}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
                                        <XCircle className="w-3.5 h-3.5" />
                                        {isBn ? '✕ ভুল' : '✕ Wrong'}
                                      </span>
                                    )}
                                  </div>

                                  <p className="text-sm sm:text-base font-semibold text-[#0F172A] leading-relaxed">
                                    {q.question}
                                  </p>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {q.options.map((opt, optIdx) => {
                                      const isCorrectOpt = optIdx === q.correctIndex;
                                      const isSelectedOpt = optIdx === studentIdx;

                                      let cardClass =
                                        'border-slate-200 bg-slate-50/50 text-slate-600';
                                      let letterClass = 'bg-slate-200/80 text-slate-600';
                                      let statusLabel: string | null = null;

                                      if (isCorrectOpt) {
                                        cardClass =
                                          'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
                                        letterClass = 'bg-emerald-600 text-white';
                                        statusLabel = isSelectedOpt
                                          ? isBn
                                            ? 'আপনার উত্তর · সঠিক'
                                            : 'Your Answer · Correct'
                                          : isBn
                                          ? 'সঠিক উত্তর'
                                          : 'Correct Answer';
                                      } else if (isSelectedOpt) {
                                        cardClass =
                                          'border-red-400 bg-red-50 text-red-950 font-semibold';
                                        letterClass = 'bg-red-600 text-white';
                                        statusLabel = isBn ? 'আপনার উত্তর' : 'Your Answer';
                                      }

                                      return (
                                        <div
                                          key={optIdx}
                                          className={`px-3.5 py-3 rounded-xl border text-sm flex items-start justify-between gap-2.5 ${cardClass}`}
                                        >
                                          <div className="flex items-start gap-2.5 min-w-0">
                                            <span
                                              className={`w-6 h-6 rounded-md font-mono-num text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${letterClass}`}
                                            >
                                              {String.fromCharCode(65 + optIdx)}
                                            </span>
                                            <span className="leading-snug">{opt}</span>
                                          </div>
                                          {statusLabel && (
                                            <span
                                              className={`text-[10px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full ${
                                                isCorrectOpt
                                                  ? 'bg-emerald-100 text-emerald-800'
                                                  : 'bg-red-100 text-red-800'
                                              }`}
                                            >
                                              {statusLabel}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>

                                  {/* Explanation Box */}
                                  <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl px-4 py-3 flex items-start gap-2.5">
                                    <Lightbulb className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />
                                    <div className="text-xs sm:text-sm leading-relaxed text-slate-800">
                                      <span className="font-bold text-[#1E3A8A] mr-1.5">
                                        {isBn ? 'ব্যাখ্যা:' : 'Explanation:'}
                                      </span>
                                      <span>{explanationText}</span>
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </section>

                        {/* Bottom Actions Bar */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                          <p className="text-xs sm:text-sm text-slate-600 font-medium">
                            {isBn
                              ? 'আরও অনুশীলন করতে নতুন কুইজ শুরু করুন — প্রতিবার নতুন ১৫টি প্রশ্ন পাবেন।'
                              : 'Ready for another round? Every new quiz generates 15 fresh, non-repeating questions.'}
                          </p>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setLastResult(null);
                                setActiveView('overview');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <ArrowLeft className="w-4 h-4" />
                              Back to Dashboard
                            </button>
                            <button
                              type="button"
                              disabled={isGeneratingQuiz}
                              onClick={() => void startExam(false)}
                              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] disabled:opacity-70 rounded-lg transition-colors whitespace-nowrap"
                            >
                              {isGeneratingQuiz ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  {isBn ? 'নতুন প্রশ্ন তৈরি হচ্ছে...' : 'Generating...'}
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="w-4 h-4" />
                                  Start New Quiz
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-xs">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#1E3A8A] uppercase tracking-wide">
                            {course?.code || 'JIT'} Practice &amp; Quarterly Center
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Sparkles className="w-3 h-3" />
                            Dynamic Non-Repeating
                          </span>
                        </div>
                        <h2 className="font-display text-xl font-bold text-[#0F172A] mt-1">
                          15-Question Mixed MCQ Exam
                        </h2>
                        <p className="text-sm text-slate-600 mt-1 max-w-xl">
                          Every session generates 15 fresh questions mixed across all 4 topics. Practice anytime to earn points.
                        </p>
                      </div>
                      {nextMandatoryDueInfo && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs shrink-0">
                          <p className="text-slate-500 font-medium">3-Month Mandatory Exam</p>
                          <p className="font-mono-num font-bold text-[#0F172A] mt-0.5">
                            Due in {nextMandatoryDueInfo.daysLeft} days ({nextMandatoryDueInfo.dueDateLabel})
                          </p>
                        </div>
                      )}
                    </div>

                    {/* 5 Mixed Topic Chips */}
                    <div className="flex flex-wrap gap-2">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${QUIZ_CATEGORY_STYLES['Basic Computer']}`}>
                        3 Basic Computer
                      </span>
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${QUIZ_CATEGORY_STYLES['Computer Hardware']}`}>
                        3 Computer Hardware
                      </span>
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${QUIZ_CATEGORY_STYLES['MS Office']}`}>
                        3 MS Office
                      </span>
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${QUIZ_CATEGORY_STYLES['General Knowledge']}`}>
                        3 General Knowledge
                      </span>
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${QUIZ_CATEGORY_STYLES['Googly / Logic']}`}>
                        3 Googly / Logic
                      </span>
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono-num font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        Total: 15 Qs · 150 Pts
                      </span>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      {renderLanguageSelector()}
                      <button
                        type="button"
                        disabled={isGeneratingQuiz}
                        onClick={() => void startExam(false)}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] disabled:opacity-70 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        {isGeneratingQuiz ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Generating Fresh 15 Qs...
                          </>
                        ) : (
                          <>
                            Start Practice Quiz (15 Qs)
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </section>
                )}

                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-[#0F172A]">
                      Exam History
                    </h3>
                    <span className="font-mono-num text-xs font-semibold text-slate-600">
                      Total: {student.examPoints} Pts
                      {overallExamStats.totalMaxPoints > 0
                        ? ` (${overallExamStats.averagePercentage}%)`
                        : ''}
                    </span>
                  </div>

                  {student.examHistory.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      No exams completed yet. Click &quot;Start MCQ Exam&quot; above to begin.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {[...student.examHistory]
                        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
                        .map((ex) => (
                          <div
                            key={ex.id}
                            className="px-6 py-4 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{ex.examTitle}</p>
                              <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                                {formatReadableDate(ex.submittedAt)}
                                {ex.language ? ` · ${ex.language === 'bn' ? 'বাংলা' : 'English'}` : ''}
                                {ex.isMandatoryQuarterly ? ' · 3-Month Mandatory Exam' : ' · Practice'}
                              </p>
                            </div>
                            <div className="text-right font-mono-num">
                              <p className="text-sm font-bold text-[#1E3A8A]">
                                +{ex.score} / {ex.maxScore}
                              </p>
                              <p className="text-xs font-semibold text-emerald-700">{ex.percentage}%</p>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
