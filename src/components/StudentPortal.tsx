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
} from 'lucide-react';
import { INSTITUTE_LOGO_IMAGE } from '../data/seedData';
import { AppData, ExamQuestion, ExamSubmission, Student } from '../types';
import {
  buildWhatsAppHref,
  calculateCourseFeeSummary,
  calculateStudentPaymentSummary,
  formatINR,
  formatReadableDate,
  getTodayISO,
  isStudentLockedByMandatoryExam,
} from '../utils/helpers';
import { CertificateRenderer } from './CertificateRenderer';

interface StudentPortalProps {
  data: AppData;
  student: Student;
  onLogout: () => void;
  onSubmitExam: (
    studentId: string,
    submission: ExamSubmission,
    unlockMandatory: boolean
  ) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, description?: string) => void;
}

type ActiveView = 'overview' | 'exam';

export const StudentPortal: React.FC<StudentPortalProps> = ({
  data,
  student,
  onLogout,
  onSubmitExam,
  onNotify,
}) => {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [examInProgress, setExamInProgress] = useState<{
    isMandatory: boolean;
    title: string;
    questions: ExamQuestion[];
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
  } | null>(null);

  const course = useMemo(
    () => data.courses.find((c) => c.id === student.courseId),
    [data.courses, student.courseId]
  );

  const paymentSummary = useMemo(
    () => calculateStudentPaymentSummary(student),
    [student]
  );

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

  const courseQuestions = useMemo(() => {
    const matched = data.questions.filter((q) => q.courseId === student.courseId);
    if (matched.length > 0) return matched;
    return data.questions.slice(0, 5);
  }, [data.questions, student.courseId]);

  const startExam = (isMandatory: boolean) => {
    if (courseQuestions.length === 0) {
      onNotify(
        'warning',
        'No Exam Questions Available',
        'Ask JIT Admin to add MCQ questions for your course.'
      );
      return;
    }
    setAnswers({});
    setLastResult(null);
    setExamInProgress({
      isMandatory,
      title: isMandatory
        ? student.mandatoryExamLabel ||
          data.globalMandatoryExamLabel ||
          `3-Month Mandatory Quarterly Exam (${course?.code || 'JIT'})`
        : `${course?.code || 'JIT'} MCQ Assessment`,
      questions: courseQuestions,
    });
    setActiveView('exam');
  };

  const handleExamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examInProgress) return;

    const unanswered = examInProgress.questions.filter((q) => answers[q.id] === undefined);
    if (unanswered.length > 0) {
      onNotify(
        'warning',
        `${unanswered.length} Question${unanswered.length > 1 ? 's' : ''} Remaining`,
        'Please select an answer for every question before submitting.'
      );
      return;
    }

    let score = 0;
    let maxScore = 0;
    let correctCount = 0;

    examInProgress.questions.forEach((q) => {
      maxScore += q.points;
      if (answers[q.id] === q.correctIndex) {
        score += q.points;
        correctCount += 1;
      }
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
    };

    onSubmitExam(student.id, submission, examInProgress.isMandatory);

    setLastResult({
      title: examInProgress.title,
      score,
      maxScore,
      correctCount,
      totalQuestions: examInProgress.questions.length,
      percentage,
      unlockedDashboard: examInProgress.isMandatory,
    });
    setExamInProgress(null);

    onNotify(
      'success',
      `Exam Submitted — +${score} Points`,
      examInProgress.isMandatory
        ? 'Your 3-month mandatory exam is complete and your dashboard is now unlocked.'
        : `You scored ${score}/${maxScore} (${percentage}%).`
    );
  };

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
              <span className="font-mono-num text-sm font-bold">{student.examPoints}</span>
              <span className="text-[11px] text-slate-300 hidden sm:inline">Points</span>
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
        {isMandatoryLocked && !examInProgress ? (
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
                <p className="text-xs text-slate-500">Course</p>
                <p className="font-semibold text-slate-900 mt-0.5">{course?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Questions</p>
                <p className="font-mono-num font-semibold text-slate-900 mt-0.5">
                  {courseQuestions.length} MCQs
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => startExam(true)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap"
              >
                Start Mandatory Exam
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500">
                Submitting adds points to your account and unlocks your dashboard immediately.
              </span>
            </div>
          </div>
        ) : examInProgress ? (
          /* LIVE MCQ EXAM PLAYER */
          <form
            onSubmit={handleExamSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <p className="text-xs font-semibold text-[#1E3A8A] uppercase tracking-wide">
                  {examInProgress.isMandatory ? 'Mandatory 3-Month Exam' : 'In-App MCQ Exam'}
                </p>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] mt-1">
                  {examInProgress.title}
                </h1>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono-num text-xs font-semibold text-slate-600">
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

            <div className="space-y-6">
              {examInProgress.questions.map((q, idx) => (
                <div key={q.id} className="pb-6 border-b border-slate-100 last:border-b-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3 mb-3">
                    <p className="text-sm sm:text-base font-semibold text-slate-900">
                      <span className="font-mono-num text-[#1E3A8A] mr-2">{idx + 1}.</span>
                      {q.question}
                    </p>
                    <span className="font-mono-num text-xs text-slate-500 whitespace-nowrap shrink-0">
                      {q.points} pts
                    </span>
                  </div>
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
              ))}
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-slate-500">
                Your score and points will be updated immediately after submission.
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
                      </p>
                    </div>
                  </div>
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
                      {/* Paid Months */}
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

                        {paymentSummary.paidMonthLabels.length === 0 ? (
                          <p className="text-sm text-slate-500 bg-slate-50 rounded-xl p-4 border border-slate-100">
                            No months marked as paid yet.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto pr-1">
                            {paymentSummary.paidMonthLabels.map((label) => (
                              <span
                                key={label}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {label}
                              </span>
                            ))}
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
                {lastResult && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-display font-bold text-emerald-950 text-base">
                          {lastResult.title} Completed!
                        </h3>
                        <p className="text-sm text-emerald-800 mt-0.5">
                          You answered {lastResult.correctCount} of {lastResult.totalQuestions} correctly and earned{' '}
                          <span className="font-mono-num font-bold">+{lastResult.score} points</span> ({lastResult.percentage}%).
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLastResult(null)}
                      className="text-xs font-semibold text-emerald-800 hover:text-emerald-950"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-xs">
                  <div>
                    <p className="text-xs font-semibold text-[#1E3A8A] uppercase tracking-wide">
                      {course?.code || 'JIT'} MCQ Exam
                    </p>
                    <h2 className="font-display text-xl font-bold text-[#0F172A] mt-1">
                      In-App MCQ Exam Center
                    </h2>
                    <p className="text-sm text-slate-600 mt-1.5 max-w-xl">
                      Attempt multiple-choice questions for {course?.name || 'your course'} and earn exam points.
                    </p>
                    <p className="text-xs text-slate-500 mt-2 font-mono-num">
                      {courseQuestions.length} Questions · {courseQuestions.reduce((acc, q) => acc + q.points, 0)} Total Points
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startExam(false)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Start MCQ Exam
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </section>

                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-[#0F172A]">
                      Exam History
                    </h3>
                    <span className="font-mono-num text-xs font-semibold text-slate-600">
                      Total: {student.examPoints} Pts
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
                                {ex.isMandatoryQuarterly ? ' · 3-Month Mandatory Exam' : ''}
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
