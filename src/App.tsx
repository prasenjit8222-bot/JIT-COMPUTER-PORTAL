import { useCallback, useEffect, useState } from 'react';
import {
  AppData,
  AuthSession,
  CertificateConfig,
  Course,
  CourseStatus,
  ExamQuestion,
  ExamSubmission,
  ProfitLossIncomeEntry,
  SpendEntry,
  Student,
  ToastMessage,
} from './types';
import {
  calculateStudentPaymentSummary,
  generateNextCertificateNo,
  generateRollId,
  getShortGradeFromPoints,
  getTodayISO,
  loadAppData,
  removeStudentIncomeEntries,
  saveAppData,
  syncStudentIncomeEntries,
} from './utils/helpers';
import { AuthScreen } from './components/AuthScreen';
import { StudentPortal } from './components/StudentPortal';
import { AdminPortal } from './components/AdminPortal';
import { StudentFormPayload } from './components/admin/AdminStudentsSection';
import { ToastContainer } from './components/ToastContainer';

export default function App() {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [session, setSession] = useState<AuthSession>({ role: 'guest' });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist every update to LocalStorage automatically
  useEffect(() => {
    saveAppData(data);
  }, [data]);

  const addToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // --- STUDENT ADMISSION & EXAM ACTIONS ---
  const handleNewAdmissionRequest = (payload: {
    name: string;
    phone: string;
    email: string;
    courseId: string;
  }): Student => {
    const newStudent: Student = {
      id: `stu-${Date.now()}`,
      rollId: generateRollId(data.students),
      name: payload.name,
      phone: payload.phone,
      email: payload.email || '',
      courseId: payload.courseId,
      admissionDate: getTodayISO(),
      studentType: 'Course',
      admissionFee: 0,
      totalCourseFee: 0,
      admissionFeePaid: false,
      monthlyFee: 0,
      paidMonths: [],
      trackedMonths: [],
      paidMonthDates: {},
      approvalStatus: 'Pending',
      courseStatus: 'Active',
      scheduledDays: ['Mon', 'Wed', 'Fri'],
      attendance: [],
      feeStatus: 'Due',
      autoReminderEnabled: true,
      feeHistory: [],
      examPoints: 0,
      examHistory: [],
      mandatoryExamDue: false,
      notifications: [
        {
          id: `not-${Date.now()}`,
          title: 'Admission Request Received',
          message: 'Your admission request is awaiting approval from Jharna Institute of Technology (JIT).',
          date: getTodayISO(),
          type: 'notice',
          read: false,
        },
      ],
    };

    setData((prev) => ({
      ...prev,
      students: [newStudent, ...prev.students],
    }));

    return newStudent;
  };

  const handleSubmitExam = (
    studentId: string,
    submission: ExamSubmission,
    unlockMandatory: boolean
  ) => {
    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => {
        if (st.id !== studentId) return st;
        return {
          ...st,
          examPoints: st.examPoints + submission.score,
          examHistory: [submission, ...st.examHistory],
          mandatoryExamDue: unlockMandatory ? false : st.mandatoryExamDue,
          lastQuarterlyExamDate: unlockMandatory ? submission.submittedAt : st.lastQuarterlyExamDate,
          mandatoryExamClearedGlobalAt: unlockMandatory
            ? prev.globalMandatoryExamTriggeredAt
            : st.mandatoryExamClearedGlobalAt,
          notifications: [
            {
              id: `not-${Date.now()}`,
              title: `Exam Completed (+${submission.score} Points)`,
              message: `Scored ${submission.score}/${submission.maxScore} (${submission.percentage}%) in ${submission.examTitle}.`,
              date: submission.submittedAt,
              type: 'exam',
              read: false,
            },
            ...st.notifications,
          ],
        };
      }),
    }));
  };

  // --- ADMIN STUDENT ACTIONS ---
  const handleSaveStudent = (payload: StudentFormPayload) => {
    const today = getTodayISO();
    const currentYear = String(new Date().getFullYear());
    const course = data.courses.find((c) => c.id === payload.courseId);

    if (payload.id) {
      let issuedCertNo = payload.certificateNo;
      setData((prev) => {
        const autoNo =
          payload.courseStatus === 'Completed' && !payload.certificateNo
            ? generateNextCertificateNo(prev.students)
            : payload.certificateNo;
        issuedCertNo = autoNo;
        let syncedIncome = prev.incomeEntries;
        const nextStudents = prev.students.map((st) => {
          if (st.id !== payload.id) return st;
          const resolvedCertNo =
            payload.courseStatus === 'Completed'
              ? payload.certificateNo || st.certificateNo || autoNo
              : payload.certificateNo || st.certificateNo;
          issuedCertNo = resolvedCertNo;
          const updated: Student = {
            ...st,
            name: payload.name,
            phone: payload.phone,
            email: payload.email,
            courseId: payload.courseId,
            admissionDate: payload.admissionDate,
            studentType: payload.studentType,
            admissionFee:
              payload.studentType === 'Course' ? payload.totalCourseFee : payload.monthlyFee,
            totalCourseFee: payload.totalCourseFee,
            admissionFeePaid:
              payload.studentType === 'Regular' ? payload.admissionFeePaid : false,
            admissionFeePaidDate:
              payload.studentType === 'Regular' && payload.admissionFeePaid
                ? payload.admissionFeePaidDate || st.admissionFeePaidDate || today
                : undefined,
            monthlyFee: payload.studentType === 'Regular' ? payload.monthlyFee : 0,
            paidMonths:
              payload.studentType === 'Regular' ? [...payload.paidMonths].sort() : [],
            trackedMonths:
              payload.studentType === 'Regular' ? [...payload.trackedMonths].sort() : [],
            paidMonthDates:
              payload.studentType === 'Regular' ? payload.paidMonthDates || {} : {},
            feeHistory: payload.studentType === 'Course' ? payload.feeHistory : [],
            courseStatus: payload.courseStatus,
            completionDate:
              payload.courseStatus === 'Completed'
                ? st.completionDate || today
                : undefined,
            mandatoryExamDue:
              payload.courseStatus === 'Active' ? st.mandatoryExamDue : false,
            photoDataUrl: payload.photoDataUrl,
            certificateNo: resolvedCertNo,
            certificateDuration:
              payload.certificateDuration ||
              st.certificateDuration ||
              course?.duration.toLowerCase(),
            certificateGrade:
              payload.certificateGrade ||
              st.certificateGrade ||
              getShortGradeFromPoints(st.examPoints),
            certificateIssuedYear:
              payload.certificateIssuedYear || st.certificateIssuedYear || currentYear,
          };
          const summary = calculateStudentPaymentSummary(updated);
          updated.feeStatus = summary.dueCount === 0 ? 'Paid' : 'Due';
          syncedIncome = syncStudentIncomeEntries(syncedIncome, updated);
          return updated;
        });
        return {
          ...prev,
          students: nextStudents,
          incomeEntries: syncedIncome,
        };
      });
      addToast(
        'success',
        `Updated ${payload.name}`,
        payload.courseStatus === 'Completed' && issuedCertNo
          ? `Certificate saved & issued (${issuedCertNo}).`
          : 'Student record & Profit/Loss ledger synced.'
      );
      return;
    }

    const rollId = generateRollId(data.students);
    const certNo =
      payload.courseStatus === 'Completed'
        ? payload.certificateNo || generateNextCertificateNo(data.students)
        : payload.certificateNo;
    const newStudent: Student = {
      id: `stu-${Date.now()}`,
      rollId,
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      courseId: payload.courseId,
      admissionDate: payload.admissionDate,
      studentType: payload.studentType,
      admissionFee:
        payload.studentType === 'Course' ? payload.totalCourseFee : payload.monthlyFee,
      totalCourseFee: payload.totalCourseFee,
      admissionFeePaid:
        payload.studentType === 'Regular' ? payload.admissionFeePaid : false,
      admissionFeePaidDate:
        payload.studentType === 'Regular' && payload.admissionFeePaid
          ? payload.admissionFeePaidDate || today
          : undefined,
      monthlyFee: payload.studentType === 'Regular' ? payload.monthlyFee : 0,
      paidMonths: payload.studentType === 'Regular' ? [...payload.paidMonths].sort() : [],
      trackedMonths: payload.studentType === 'Regular' ? [...payload.trackedMonths].sort() : [],
      paidMonthDates: payload.studentType === 'Regular' ? payload.paidMonthDates || {} : {},
      approvalStatus: 'Approved',
      courseStatus: payload.courseStatus,
      completionDate: payload.courseStatus === 'Completed' ? today : undefined,
      scheduledDays: ['Mon', 'Wed', 'Fri'],
      attendance: [],
      feeStatus: 'Due',
      autoReminderEnabled: true,
      feeHistory: payload.studentType === 'Course' ? payload.feeHistory : [],
      examPoints: 0,
      examHistory: [],
      mandatoryExamDue: false,
      photoDataUrl: payload.photoDataUrl,
      certificateNo: certNo,
      certificateDuration: payload.certificateDuration || course?.duration.toLowerCase(),
      certificateGrade: payload.certificateGrade || 'A+',
      certificateIssuedYear: payload.certificateIssuedYear || currentYear,
      notifications: [],
    };
    const summary = calculateStudentPaymentSummary(newStudent);
    newStudent.feeStatus = summary.dueCount === 0 ? 'Paid' : 'Due';

    setData((prev) => ({
      ...prev,
      students: [newStudent, ...prev.students],
      incomeEntries: syncStudentIncomeEntries(prev.incomeEntries, newStudent),
    }));
    addToast(
      'success',
      `Added ${payload.name}`,
      payload.courseStatus === 'Completed' && certNo
        ? `Certificate auto-generated (${certNo}).`
        : `Status: ${payload.courseStatus}. Student can now sign in with ${payload.phone}.`
    );
  };

  const handleSetStudentStatus = (studentId: string, status: CourseStatus) => {
    const target = data.students.find((s) => s.id === studentId);
    const targetCourse = data.courses.find((c) => c.id === target?.courseId);
    const today = getTodayISO();
    const currentYear = String(new Date().getFullYear());
    const nextCertNo =
      status === 'Completed'
        ? target?.certificateNo || generateNextCertificateNo(data.students)
        : target?.certificateNo;

    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => {
        if (st.id !== studentId) return st;
        const resolvedCertNo =
          status === 'Completed'
            ? st.certificateNo || nextCertNo || generateNextCertificateNo(prev.students)
            : st.certificateNo;
        return {
          ...st,
          courseStatus: status,
          completionDate: status === 'Completed' ? st.completionDate || today : undefined,
          mandatoryExamDue: status === 'Active' ? st.mandatoryExamDue : false,
          certificateNo: resolvedCertNo,
          certificateDuration:
            status === 'Completed'
              ? st.certificateDuration || targetCourse?.duration.toLowerCase() || '12 months'
              : st.certificateDuration,
          certificateGrade:
            status === 'Completed'
              ? st.certificateGrade || getShortGradeFromPoints(st.examPoints)
              : st.certificateGrade,
          certificateIssuedYear:
            status === 'Completed'
              ? st.certificateIssuedYear || currentYear
              : st.certificateIssuedYear,
        };
      }),
    }));
    addToast(
      status === 'Inactive' ? 'warning' : 'success',
      `${target?.name || 'Student'} marked ${status}`,
      status === 'Inactive'
        ? 'Portal access blocked with polite contact notice.'
        : status === 'Completed'
          ? `Certificate auto-issued (${nextCertNo}) and unlocked for student download.`
          : 'Student dashboard access is active.'
    );
  };

  const handleDeleteStudent = (studentId: string) => {
    const target = data.students.find((s) => s.id === studentId);
    setData((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
      incomeEntries: removeStudentIncomeEntries(prev.incomeEntries, studentId),
    }));
    addToast('info', `Deleted ${target?.name || 'Student'}`, 'Removed from Students Details & Profit/Loss ledger.');
  };

  const handleApproveStudent = (studentId: string) => {
    const target = data.students.find((s) => s.id === studentId);
    setData((prev) => {
      let syncedIncome = prev.incomeEntries;
      const nextStudents = prev.students.map((st) => {
        if (st.id !== studentId) return st;
        const approved: Student = {
          ...st,
          approvalStatus: 'Approved',
          courseStatus: 'Active',
          notifications: [
            {
              id: `not-${Date.now()}`,
              title: 'Admission Approved',
              message: `Welcome to Jharna Institute of Technology (JIT)! Sign in anytime using ${st.phone}.`,
              date: getTodayISO(),
              type: 'notice',
              read: false,
            },
            ...st.notifications,
          ],
        };
        syncedIncome = syncStudentIncomeEntries(syncedIncome, approved);
        return approved;
      });
      return {
        ...prev,
        students: nextStudents,
        incomeEntries: syncedIncome,
      };
    });
    addToast(
      'success',
      `Approved ${target?.name || 'Student'}`,
      'Moved into Students Details as Active.'
    );
  };

  const handleRejectStudent = (studentId: string) => {
    const target = data.students.find((s) => s.id === studentId);
    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) =>
        st.id === studentId ? { ...st, approvalStatus: 'Rejected' } : st
      ),
    }));
    addToast('warning', `Rejected ${target?.name || 'Applicant'}`, 'Admission request marked Rejected.');
  };

  // --- COURSES & EXAMS ACTIONS ---
  const handleSaveCourse = (course: Course, isEdit: boolean) => {
    setData((prev) => ({
      ...prev,
      courses: isEdit
        ? prev.courses.map((c) => (c.id === course.id ? course : c))
        : [...prev.courses, course],
    }));
    addToast(
      'success',
      isEdit ? `Updated ${course.code}` : `Added Course ${course.code}`,
      `${course.name} (${course.duration}) saved.`
    );
  };

  const handleDeleteCourse = (courseId: string) => {
    const target = data.courses.find((c) => c.id === courseId);
    if (data.courses.length <= 1) {
      addToast('warning', 'Cannot Delete Last Course', 'Keep at least one course in the catalog.');
      return;
    }
    setData((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
      questions: prev.questions.filter((q) => q.courseId !== courseId),
    }));
    addToast('info', `Deleted ${target?.name || 'Course'}`, 'Removed from Courses Catalog.');
  };

  const handleAddQuestion = (question: Omit<ExamQuestion, 'id'>) => {
    const newQ: ExamQuestion = { ...question, id: `q-${Date.now()}` };
    setData((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
    }));
    addToast('success', 'MCQ Question Added', 'Now live in student exams.');
  };

  const handleDeleteQuestion = (questionId: string) => {
    setData((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== questionId),
    }));
    addToast('info', 'Question Removed', 'Deleted from MCQ bank.');
  };

  const handleToggleGlobalMandatoryLock = (enabled: boolean, label: string) => {
    const triggerStamp = enabled ? new Date().toISOString() : undefined;
    setData((prev) => ({
      ...prev,
      globalMandatoryExamLock: enabled,
      globalMandatoryExamLabel: label,
      globalMandatoryExamTriggeredAt: triggerStamp,
      students: prev.students.map((st) => {
        if (st.approvalStatus !== 'Approved' || st.courseStatus !== 'Active') return st;
        return {
          ...st,
          mandatoryExamDue: enabled,
          mandatoryExamLabel: enabled ? label : st.mandatoryExamLabel,
          lastQuarterlyExamDate: enabled ? st.lastQuarterlyExamDate : getTodayISO(),
        };
      }),
    }));
    addToast(
      enabled ? 'warning' : 'success',
      enabled ? 'Global Mandatory Exam Lock ON' : 'Global Mandatory Exam Lock OFF',
      enabled
        ? 'All Active students must complete the MCQ exam before viewing their dashboard.'
        : 'Global lock disabled. Active students can access their portal normally.'
    );
  };

  const handleTriggerMandatoryExamForCourse = (courseId: string, label: string) => {
    const course = data.courses.find((c) => c.id === courseId);
    let affected = 0;
    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => {
        if (
          st.courseId === courseId &&
          st.approvalStatus === 'Approved' &&
          st.courseStatus === 'Active'
        ) {
          affected += 1;
          return {
            ...st,
            mandatoryExamDue: true,
            mandatoryExamLabel: label,
          };
        }
        return st;
      }),
    }));

    addToast(
      affected > 0 ? 'success' : 'info',
      affected > 0
        ? `Locked ${affected} Active Student${affected === 1 ? '' : 's'}`
        : 'No Active Students in Course',
      affected > 0
        ? `Mandatory exam assigned for ${course?.code || 'course'}.`
        : `No Active students are currently enrolled in ${course?.name || 'this course'}.`
    );
  };

  const handleToggleStudentMandatoryLock = (studentId: string, lock: boolean, label?: string) => {
    const target = data.students.find((s) => s.id === studentId);
    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => {
        if (st.id !== studentId) return st;
        return {
          ...st,
          mandatoryExamDue: lock,
          mandatoryExamLabel: lock ? label || prev.globalMandatoryExamLabel : st.mandatoryExamLabel,
          lastQuarterlyExamDate: lock ? st.lastQuarterlyExamDate : getTodayISO(),
          mandatoryExamClearedGlobalAt: lock
            ? undefined
            : prev.globalMandatoryExamTriggeredAt,
        };
      }),
    }));
    addToast(
      lock ? 'warning' : 'success',
      lock ? `Mandatory Lock ON — ${target?.name}` : `Lock Cleared — ${target?.name}`,
      lock
        ? 'Student must complete their MCQ exam on next login.'
        : 'Student dashboard unlocked.'
    );
  };

  const handleUpdateCertificateConfig = (config: CertificateConfig) => {
    setData((prev) => ({ ...prev, certificateConfig: config }));
    addToast(
      'success',
      'Certificate Template Saved',
      'Updated template is now active for all certificate downloads.'
    );
  };

  // --- PROFIT & LOSS ACTIONS ---
  const handleSaveCyberCafeIncome = (payload: {
    id?: string;
    monthKey: string;
    date: string;
    amount: number;
    note: string;
  }) => {
    const effectiveDate = payload.date || `${payload.monthKey}-01`;
    if (payload.id) {
      setData((prev) => ({
        ...prev,
        incomeEntries: prev.incomeEntries.map((entry) =>
          entry.id === payload.id
            ? {
                ...entry,
                category: 'Cyber Café',
                monthKey: payload.monthKey,
                date: effectiveDate,
                amount: payload.amount,
                note: payload.note || undefined,
                label: `Cyber Café Income (${payload.monthKey})`,
                isAutoSynced: false,
              }
            : entry
        ),
      }));
      addToast('success', 'Cyber Café Income Updated', `Saved ₹${payload.amount.toLocaleString('en-IN')}.`);
      return;
    }

    const newId = `cafe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newEntry: ProfitLossIncomeEntry = {
      id: newId,
      sourceKey: newId,
      category: 'Cyber Café',
      label: `Cyber Café Income (${payload.monthKey})`,
      amount: payload.amount,
      monthKey: payload.monthKey,
      date: effectiveDate,
      note: payload.note || undefined,
      isAutoSynced: false,
    };
    setData((prev) => ({
      ...prev,
      incomeEntries: [newEntry, ...prev.incomeEntries],
    }));
    addToast('success', 'Cyber Café Income Added', `Recorded ₹${payload.amount.toLocaleString('en-IN')} for ${payload.monthKey}.`);
  };

  const handleDeleteIncomeEntry = (entryId: string) => {
    setData((prev) => ({
      ...prev,
      incomeEntries: prev.incomeEntries.filter((entry) => entry.id !== entryId),
    }));
    addToast('info', 'Income Entry Deleted', 'Removed from Profit & Loss ledger.');
  };

  const handleSaveSpendEntry = (payload: {
    id?: string;
    date: string;
    purpose: string;
    amount: number;
    note: string;
  }) => {
    const monthKey = payload.date.slice(0, 7);
    if (payload.id) {
      setData((prev) => ({
        ...prev,
        spendEntries: prev.spendEntries.map((entry) =>
          entry.id === payload.id
            ? {
                ...entry,
                date: payload.date,
                monthKey,
                purpose: payload.purpose,
                amount: payload.amount,
                note: payload.note || undefined,
              }
            : entry
        ),
      }));
      addToast('success', 'Expense Updated', `${payload.purpose} — ₹${payload.amount.toLocaleString('en-IN')}.`);
      return;
    }

    const newEntry: SpendEntry = {
      id: `spend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: payload.date,
      monthKey,
      purpose: payload.purpose,
      amount: payload.amount,
      note: payload.note || undefined,
    };
    setData((prev) => ({
      ...prev,
      spendEntries: [newEntry, ...prev.spendEntries],
    }));
    addToast('success', 'Expense Recorded', `${payload.purpose} — ₹${payload.amount.toLocaleString('en-IN')}.`);
  };

  const handleDeleteSpendEntry = (spendId: string) => {
    setData((prev) => ({
      ...prev,
      spendEntries: prev.spendEntries.filter((entry) => entry.id !== spendId),
    }));
    addToast('info', 'Expense Deleted', 'Removed from Profit & Loss ledger.');
  };

  const activeStudent =
    session.role === 'student'
      ? data.students.find((s) => s.id === session.studentId)
      : undefined;

  return (
    <>
      {session.role === 'admin' ? (
        <AdminPortal
          data={data}
          onLogout={() => {
            setSession({ role: 'guest' });
            addToast('info', 'Signed Out', 'Exited Admin Dashboard.');
          }}
          onSaveStudent={handleSaveStudent}
          onSetStudentStatus={handleSetStudentStatus}
          onDeleteStudent={handleDeleteStudent}
          onApproveStudent={handleApproveStudent}
          onRejectStudent={handleRejectStudent}
          onSaveCourse={handleSaveCourse}
          onDeleteCourse={handleDeleteCourse}
          onAddQuestion={handleAddQuestion}
          onDeleteQuestion={handleDeleteQuestion}
          onTriggerMandatoryExamForCourse={handleTriggerMandatoryExamForCourse}
          onToggleGlobalMandatoryLock={handleToggleGlobalMandatoryLock}
          onToggleStudentMandatoryLock={handleToggleStudentMandatoryLock}
          onUpdateCertificateConfig={handleUpdateCertificateConfig}
          onSaveCyberCafeIncome={handleSaveCyberCafeIncome}
          onDeleteIncomeEntry={handleDeleteIncomeEntry}
          onSaveSpendEntry={handleSaveSpendEntry}
          onDeleteSpendEntry={handleDeleteSpendEntry}
          onNotify={addToast}
        />
      ) : session.role === 'student' && activeStudent && activeStudent.approvalStatus === 'Approved' ? (
        <StudentPortal
          data={data}
          student={activeStudent}
          onLogout={() => {
            setSession({ role: 'guest' });
            addToast('info', 'Signed Out', 'Returned to JIT STUDENTS PORTAL login.');
          }}
          onSubmitExam={handleSubmitExam}
          onNotify={addToast}
        />
      ) : (
        <AuthScreen
          data={data}
          onStudentLoginSuccess={(studentId) => setSession({ role: 'student', studentId })}
          onAdminLoginSuccess={() => setSession({ role: 'admin', username: '8017462677' })}
          onNewAdmissionRequest={handleNewAdmissionRequest}
          onNotify={addToast}
        />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
