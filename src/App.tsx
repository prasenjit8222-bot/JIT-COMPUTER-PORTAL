import { useCallback, useEffect, useRef, useState } from 'react';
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
  BackupStats,
  calculateStudentPaymentSummary,
  generateNextCertificateNo,
  generateRollId,
  getShortGradeFromPoints,
  getTodayISO,
  loadAppData,
  normalizeStudent,
  removeStudentIncomeEntries,
  saveAppData,
  syncStudentIncomeEntries,
} from './utils/helpers';
import {
  deleteCourseFromCloud,
  deleteIncomeFromCloud,
  deleteQuestionFromCloud,
  deleteSpendFromCloud,
  deleteStudentFromCloud,
  pushFullDataToCloud,
  saveCourseToCloud,
  saveIncomeToCloud,
  saveMultipleIncomeToCloud,
  saveMultipleSpendToCloud,
  saveMultipleStudentsToCloud,
  saveQuestionToCloud,
  saveSettingsToCloud,
  saveSpendToCloud,
  saveStudentToCloud,
  seedCloudIfEmpty,
  subscribeToInstituteData,
  syncStudentIncomeDeltaToCloud,
} from './services/firestoreSync';
import { AuthScreen } from './components/AuthScreen';
import { StudentPortal } from './components/StudentPortal';
import { AdminPortal } from './components/AdminPortal';
import { StudentFormPayload } from './components/admin/AdminStudentsSection';
import { ToastContainer } from './components/ToastContainer';

function fireCloud(promise: Promise<unknown>): void {
  void promise.catch(() => {
    // Error details are already logged in structured JSON by handleFirestoreError;
    // localStorage cache keeps the UI responsive if temporarily offline.
  });
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const dataRef = useRef<AppData>(data);
  const allowEmptySaveRef = useRef(false);
  const [session, setSession] = useState<AuthSession>({ role: 'guest' });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    dataRef.current = data;
    saveAppData(data, allowEmptySaveRef.current);
    if (allowEmptySaveRef.current) {
      allowEmptySaveRef.current = false;
    }
  }, [data]);

  // Cross-device Firebase Firestore sync with strict anti-data-loss local fallback
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    let studentsHydrated = false;
    let incomeHydrated = false;
    let spendHydrated = false;

    const initCloudSync = async () => {
      try {
        await seedCloudIfEmpty(dataRef.current);
      } catch {
        // Offline or unreachable — continue attaching listeners / local cache
      }
      if (cancelled) return;

      unsubscribe = subscribeToInstituteData({
        onStudents: (cloudStudents) => {
          const normalizedCloud = cloudStudents.map(normalizeStudent);
          const localStudents = dataRef.current.students;

          if (!studentsHydrated) {
            studentsHydrated = true;
            // NEVER let an empty cloud snapshot wipe existing local students!
            if (normalizedCloud.length === 0 && localStudents.length > 0) {
              fireCloud(saveMultipleStudentsToCloud(localStudents));
              return;
            }
            // Merge any local-only students missing from cloud and upload them safely once
            const cloudIds = new Set(normalizedCloud.map((s) => s.id));
            const localOnly = localStudents.filter((s) => !cloudIds.has(s.id));
            if (localOnly.length > 0) {
              fireCloud(saveMultipleStudentsToCloud(localOnly));
            }
            const merged = [...localOnly, ...normalizedCloud].sort((a, b) =>
              b.id.localeCompare(a.id)
            );
            setData((prev) => ({ ...prev, students: merged }));
            return;
          }

          // After initial hydration, ignore unexpected empty snapshot when local holds records
          if (normalizedCloud.length === 0 && localStudents.length > 0 && !allowEmptySaveRef.current) {
            return;
          }
          const sorted = normalizedCloud.sort((a, b) => b.id.localeCompare(a.id));
          setData((prev) => ({ ...prev, students: sorted }));
        },
        onCourses: (cloudCourses) => {
          if (cloudCourses.length === 0) return;
          setData((prev) => ({ ...prev, courses: cloudCourses }));
        },
        onQuestions: (cloudQuestions) => {
          if (cloudQuestions.length === 0 && dataRef.current.questions.length > 0) return;
          setData((prev) => ({ ...prev, questions: cloudQuestions }));
        },
        onIncomeEntries: (cloudIncome) => {
          const localIncome = dataRef.current.incomeEntries;
          if (!incomeHydrated) {
            incomeHydrated = true;
            if (cloudIncome.length === 0 && localIncome.length > 0) {
              fireCloud(saveMultipleIncomeToCloud(localIncome));
              return;
            }
            const cloudIds = new Set(cloudIncome.map((e) => e.id));
            const localOnly = localIncome.filter((e) => !cloudIds.has(e.id));
            if (localOnly.length > 0) {
              fireCloud(saveMultipleIncomeToCloud(localOnly));
            }
            const merged = [...localOnly, ...cloudIncome].sort((a, b) =>
              b.date.localeCompare(a.date)
            );
            setData((prev) => ({ ...prev, incomeEntries: merged }));
            return;
          }
          const sorted = [...cloudIncome].sort((a, b) => b.date.localeCompare(a.date));
          setData((prev) => ({ ...prev, incomeEntries: sorted }));
        },
        onSpendEntries: (cloudSpend) => {
          const localSpend = dataRef.current.spendEntries;
          if (!spendHydrated) {
            spendHydrated = true;
            if (cloudSpend.length === 0 && localSpend.length > 0) {
              fireCloud(saveMultipleSpendToCloud(localSpend));
              return;
            }
            const cloudIds = new Set(cloudSpend.map((s) => s.id));
            const localOnly = localSpend.filter((s) => !cloudIds.has(s.id));
            if (localOnly.length > 0) {
              fireCloud(saveMultipleSpendToCloud(localOnly));
            }
            const merged = [...localOnly, ...cloudSpend].sort((a, b) =>
              b.date.localeCompare(a.date)
            );
            setData((prev) => ({ ...prev, spendEntries: merged }));
            return;
          }
          const sorted = [...cloudSpend].sort((a, b) => b.date.localeCompare(a.date));
          setData((prev) => ({ ...prev, spendEntries: sorted }));
        },
        onSettings: (settings) => {
          setData((prev) => ({
            ...prev,
            certificateConfig: {
              ...prev.certificateConfig,
              ...settings.certificateConfig,
              templateMode: 'official_jit',
              customBackgroundDataUrl: undefined,
            },
            globalMandatoryExamLock: Boolean(settings.globalMandatoryExamLock),
            globalMandatoryExamLabel:
              settings.globalMandatoryExamLabel || prev.globalMandatoryExamLabel,
            globalMandatoryExamTriggeredAt: settings.globalMandatoryExamTriggeredAt,
          }));
        },
        onError: () => {
          // Structured error already logged; app continues using cached localStorage data
        },
      });
    };

    void initCloudSync();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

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
      rollId: generateRollId(dataRef.current.students),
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
      paidUpToMonth: undefined,
      syncOnlyCurrentMonthToPnL: true,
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
    fireCloud(saveStudentToCloud(newStudent));

    return newStudent;
  };

  const handleSubmitExam = (
    studentId: string,
    submission: ExamSubmission,
    unlockMandatory: boolean
  ) => {
    const currentData = dataRef.current;
    const existing = currentData.students.find((s) => s.id === studentId);
    if (!existing) return;

    const updatedStudent: Student = {
      ...existing,
      examPoints: existing.examPoints + submission.score,
      examHistory: [submission, ...existing.examHistory],
      mandatoryExamDue: unlockMandatory ? false : existing.mandatoryExamDue,
      lastQuarterlyExamDate: unlockMandatory ? submission.submittedAt : existing.lastQuarterlyExamDate,
      mandatoryExamClearedGlobalAt: unlockMandatory
        ? currentData.globalMandatoryExamTriggeredAt
        : existing.mandatoryExamClearedGlobalAt,
      notifications: [
        {
          id: `not-${Date.now()}`,
          title: `Exam Completed (+${submission.score} Points)`,
          message: `Scored ${submission.score}/${submission.maxScore} (${submission.percentage}%) in ${submission.examTitle}.`,
          date: submission.submittedAt,
          type: 'exam',
          read: false,
        },
        ...existing.notifications,
      ],
    };

    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    }));
    fireCloud(saveStudentToCloud(updatedStudent));
  };

  // --- ADMIN STUDENT ACTIONS ---
  const handleSaveStudent = (payload: StudentFormPayload) => {
    const today = getTodayISO();
    const currentYear = String(new Date().getFullYear());
    const currentData = dataRef.current;
    const course = currentData.courses.find((c) => c.id === payload.courseId);

    if (payload.id) {
      const existing = currentData.students.find((s) => s.id === payload.id);
      if (!existing) return;

      const resolvedCertNo =
        payload.courseStatus === 'Completed'
          ? payload.certificateNo || existing.certificateNo || generateNextCertificateNo(currentData.students)
          : payload.certificateNo || existing.certificateNo;

      const updated: Student = {
        ...existing,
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
            ? payload.admissionFeePaidDate || existing.admissionFeePaidDate || today
            : undefined,
        monthlyFee: payload.studentType === 'Regular' ? payload.monthlyFee : 0,
        paidMonths:
          payload.studentType === 'Regular' ? [...payload.paidMonths].sort() : [],
        trackedMonths:
          payload.studentType === 'Regular' ? [...payload.trackedMonths].sort() : [],
        paidMonthDates:
          payload.studentType === 'Regular' ? payload.paidMonthDates || {} : {},
        paidUpToMonth:
          payload.studentType === 'Regular' ? payload.paidUpToMonth : undefined,
        syncOnlyCurrentMonthToPnL:
          payload.studentType === 'Regular' ? payload.syncOnlyCurrentMonthToPnL !== false : true,
        feeHistory: payload.studentType === 'Course' ? payload.feeHistory : [],
        courseStatus: payload.courseStatus,
        completionDate:
          payload.courseStatus === 'Completed'
            ? existing.completionDate || today
            : undefined,
        mandatoryExamDue:
          payload.courseStatus === 'Active' ? existing.mandatoryExamDue : false,
        photoDataUrl: payload.photoDataUrl,
        certificateNo: resolvedCertNo,
        certificateDuration:
          payload.certificateDuration ||
          existing.certificateDuration ||
          course?.duration.toLowerCase(),
        certificateGrade:
          payload.certificateGrade ||
          existing.certificateGrade ||
          getShortGradeFromPoints(existing.examPoints),
        certificateIssuedYear:
          payload.certificateIssuedYear || existing.certificateIssuedYear || currentYear,
      };
      const summary = calculateStudentPaymentSummary(updated);
      updated.feeStatus = summary.dueCount === 0 ? 'Paid' : 'Due';

      const prevIncome = currentData.incomeEntries;
      const nextIncome = syncStudentIncomeEntries(prevIncome, updated);

      setData((prev) => ({
        ...prev,
        students: prev.students.map((st) => (st.id === updated.id ? updated : st)),
        incomeEntries: nextIncome,
      }));
      fireCloud(saveStudentToCloud(updated));
      fireCloud(syncStudentIncomeDeltaToCloud(updated.id, prevIncome, nextIncome));

      addToast(
        'success',
        `Updated ${payload.name}`,
        payload.courseStatus === 'Completed' && resolvedCertNo
          ? `Certificate saved & issued (${resolvedCertNo}).`
          : 'Student record & Profit/Loss ledger synced.'
      );
      return;
    }

    const rollId = generateRollId(currentData.students);
    const certNo =
      payload.courseStatus === 'Completed'
        ? payload.certificateNo || generateNextCertificateNo(currentData.students)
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
      paidUpToMonth:
        payload.studentType === 'Regular' ? payload.paidUpToMonth : undefined,
      syncOnlyCurrentMonthToPnL:
        payload.studentType === 'Regular' ? payload.syncOnlyCurrentMonthToPnL !== false : true,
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

    const prevIncome = currentData.incomeEntries;
    const nextIncome = syncStudentIncomeEntries(prevIncome, newStudent);

    setData((prev) => ({
      ...prev,
      students: [newStudent, ...prev.students],
      incomeEntries: nextIncome,
    }));
    fireCloud(saveStudentToCloud(newStudent));
    fireCloud(syncStudentIncomeDeltaToCloud(newStudent.id, prevIncome, nextIncome));

    addToast(
      'success',
      `Added ${payload.name}`,
      payload.courseStatus === 'Completed' && certNo
        ? `Certificate auto-generated (${certNo}).`
        : `Status: ${payload.courseStatus}. Student can now sign in with ${payload.phone}.`
    );
  };

  const handleSetStudentStatus = (studentId: string, status: CourseStatus) => {
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    if (!target) return;
    const targetCourse = currentData.courses.find((c) => c.id === target.courseId);
    const today = getTodayISO();
    const currentYear = String(new Date().getFullYear());
    const nextCertNo =
      status === 'Completed'
        ? target.certificateNo || generateNextCertificateNo(currentData.students)
        : target.certificateNo;

    const updatedStudent: Student = {
      ...target,
      courseStatus: status,
      completionDate: status === 'Completed' ? target.completionDate || today : undefined,
      mandatoryExamDue: status === 'Active' ? target.mandatoryExamDue : false,
      certificateNo: nextCertNo,
      certificateDuration:
        status === 'Completed'
          ? target.certificateDuration || targetCourse?.duration.toLowerCase() || '12 months'
          : target.certificateDuration,
      certificateGrade:
        status === 'Completed'
          ? target.certificateGrade || getShortGradeFromPoints(target.examPoints)
          : target.certificateGrade,
      certificateIssuedYear:
        status === 'Completed'
          ? target.certificateIssuedYear || currentYear
          : target.certificateIssuedYear,
    };

    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    }));
    fireCloud(saveStudentToCloud(updatedStudent));

    addToast(
      status === 'Inactive' ? 'warning' : 'success',
      `${target.name} marked ${status}`,
      status === 'Inactive'
        ? 'Portal access blocked with polite contact notice.'
        : status === 'Completed'
          ? `Certificate auto-issued (${nextCertNo}) and unlocked for student download.`
          : 'Student dashboard access is active.'
    );
  };

  const handleDeleteStudent = (studentId: string) => {
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    const prevIncome = currentData.incomeEntries;
    const nextIncome = removeStudentIncomeEntries(prevIncome, studentId);
    const remaining = currentData.students.filter((s) => s.id !== studentId);
    if (remaining.length === 0) {
      allowEmptySaveRef.current = true;
    }

    setData((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
      incomeEntries: nextIncome,
    }));
    fireCloud(deleteStudentFromCloud(studentId));
    fireCloud(syncStudentIncomeDeltaToCloud(studentId, prevIncome, nextIncome));

    addToast('info', `Deleted ${target?.name || 'Student'}`, 'Removed from Students Details & Profit/Loss ledger.');
  };

  const handleRestoreBackup = (restoredData: AppData, stats: BackupStats) => {
    if (restoredData.students.length === 0) {
      allowEmptySaveRef.current = true;
    }
    setData(restoredData);
    saveAppData(restoredData, restoredData.students.length === 0);
    fireCloud(pushFullDataToCloud(restoredData));
    addToast(
      'success',
      'Backup Restored & Synced',
      `Recovered ${stats.students} students, ${stats.incomeEntries} income entries, and ${stats.spendEntries} expenses.`
    );
  };

  const handleApproveStudent = (studentId: string) => {
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    if (!target) return;

    const approved: Student = {
      ...target,
      approvalStatus: 'Approved',
      courseStatus: 'Active',
      notifications: [
        {
          id: `not-${Date.now()}`,
          title: 'Admission Approved',
          message: `Welcome to Jharna Institute of Technology (JIT)! Sign in anytime using ${target.phone}.`,
          date: getTodayISO(),
          type: 'notice',
          read: false,
        },
        ...target.notifications,
      ],
    };

    const prevIncome = currentData.incomeEntries;
    const nextIncome = syncStudentIncomeEntries(prevIncome, approved);

    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => (st.id === studentId ? approved : st)),
      incomeEntries: nextIncome,
    }));
    fireCloud(saveStudentToCloud(approved));
    fireCloud(syncStudentIncomeDeltaToCloud(approved.id, prevIncome, nextIncome));

    addToast(
      'success',
      `Approved ${target.name}`,
      'Moved into Students Details as Active.'
    );
  };

  const handleRejectStudent = (studentId: string) => {
    const target = dataRef.current.students.find((s) => s.id === studentId);
    if (!target) return;
    const updated: Student = { ...target, approvalStatus: 'Rejected' };

    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => (st.id === studentId ? updated : st)),
    }));
    fireCloud(saveStudentToCloud(updated));

    addToast('warning', `Rejected ${target.name}`, 'Admission request marked Rejected.');
  };

  // --- COURSES & EXAMS ACTIONS ---
  const handleSaveCourse = (course: Course, isEdit: boolean) => {
    setData((prev) => ({
      ...prev,
      courses: isEdit
        ? prev.courses.map((c) => (c.id === course.id ? course : c))
        : [...prev.courses, course],
    }));
    fireCloud(saveCourseToCloud(course));

    addToast(
      'success',
      isEdit ? `Updated ${course.code}` : `Added Course ${course.code}`,
      `${course.name} (${course.duration}) saved.`
    );
  };

  const handleDeleteCourse = (courseId: string) => {
    const currentData = dataRef.current;
    const target = currentData.courses.find((c) => c.id === courseId);
    if (currentData.courses.length <= 1) {
      addToast('warning', 'Cannot Delete Last Course', 'Keep at least one course in the catalog.');
      return;
    }
    const questionsToDelete = currentData.questions.filter((q) => q.courseId === courseId);
    setData((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
      questions: prev.questions.filter((q) => q.courseId !== courseId),
    }));
    fireCloud(deleteCourseFromCloud(courseId));
    questionsToDelete.forEach((q) => fireCloud(deleteQuestionFromCloud(q.id)));

    addToast('info', `Deleted ${target?.name || 'Course'}`, 'Removed from Courses Catalog.');
  };

  const handleAddQuestion = (question: Omit<ExamQuestion, 'id'>) => {
    const newQ: ExamQuestion = { ...question, id: `q-${Date.now()}` };
    setData((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
    }));
    fireCloud(saveQuestionToCloud(newQ));

    addToast('success', 'MCQ Question Added', 'Now live in student exams.');
  };

  const handleDeleteQuestion = (questionId: string) => {
    setData((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== questionId),
    }));
    fireCloud(deleteQuestionFromCloud(questionId));

    addToast('info', 'Question Removed', 'Deleted from MCQ bank.');
  };

  const handleToggleGlobalMandatoryLock = (enabled: boolean, label: string) => {
    const triggerStamp = enabled ? new Date().toISOString() : undefined;
    const currentData = dataRef.current;
    const updatedStudents: Student[] = [];
    const nextStudents = currentData.students.map((st) => {
      if (st.approvalStatus !== 'Approved' || st.courseStatus !== 'Active') return st;
      const nextSt: Student = {
        ...st,
        mandatoryExamDue: enabled,
        mandatoryExamLabel: enabled ? label : st.mandatoryExamLabel,
        lastQuarterlyExamDate: enabled ? st.lastQuarterlyExamDate : getTodayISO(),
      };
      updatedStudents.push(nextSt);
      return nextSt;
    });

    setData((prev) => ({
      ...prev,
      globalMandatoryExamLock: enabled,
      globalMandatoryExamLabel: label,
      globalMandatoryExamTriggeredAt: triggerStamp,
      students: nextStudents,
    }));
    fireCloud(
      saveSettingsToCloud({
        certificateConfig: {
          ...currentData.certificateConfig,
          customBackgroundDataUrl: undefined,
        },
        globalMandatoryExamLock: enabled,
        globalMandatoryExamLabel: label,
        globalMandatoryExamTriggeredAt: triggerStamp,
      })
    );
    fireCloud(saveMultipleStudentsToCloud(updatedStudents));

    addToast(
      enabled ? 'warning' : 'success',
      enabled ? 'Global Mandatory Exam Lock ON' : 'Global Mandatory Exam Lock OFF',
      enabled
        ? 'All Active students must complete the MCQ exam before viewing their dashboard.'
        : 'Global lock disabled. Active students can access their portal normally.'
    );
  };

  const handleTriggerMandatoryExamForCourse = (courseId: string, label: string) => {
    const currentData = dataRef.current;
    const course = currentData.courses.find((c) => c.id === courseId);
    const updatedStudents: Student[] = [];

    const nextStudents = currentData.students.map((st) => {
      if (
        st.courseId === courseId &&
        st.approvalStatus === 'Approved' &&
        st.courseStatus === 'Active'
      ) {
        const nextSt: Student = {
          ...st,
          mandatoryExamDue: true,
          mandatoryExamLabel: label,
        };
        updatedStudents.push(nextSt);
        return nextSt;
      }
      return st;
    });

    setData((prev) => ({ ...prev, students: nextStudents }));
    fireCloud(saveMultipleStudentsToCloud(updatedStudents));

    const affected = updatedStudents.length;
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
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    if (!target) return;

    const updatedStudent: Student = {
      ...target,
      mandatoryExamDue: lock,
      mandatoryExamLabel: lock
        ? label || currentData.globalMandatoryExamLabel
        : target.mandatoryExamLabel,
      lastQuarterlyExamDate: lock ? target.lastQuarterlyExamDate : getTodayISO(),
      mandatoryExamClearedGlobalAt: lock
        ? undefined
        : currentData.globalMandatoryExamTriggeredAt,
    };

    setData((prev) => ({
      ...prev,
      students: prev.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    }));
    fireCloud(saveStudentToCloud(updatedStudent));

    addToast(
      lock ? 'warning' : 'success',
      lock ? `Mandatory Lock ON — ${target.name}` : `Lock Cleared — ${target.name}`,
      lock
        ? 'Student must complete their MCQ exam on next login.'
        : 'Student dashboard unlocked.'
    );
  };

  const handleUpdateCertificateConfig = (config: CertificateConfig) => {
    const currentData = dataRef.current;
    const cleanConfig: CertificateConfig = {
      ...config,
      templateMode: 'official_jit',
      customBackgroundDataUrl: undefined,
    };
    setData((prev) => ({ ...prev, certificateConfig: cleanConfig }));
    fireCloud(
      saveSettingsToCloud({
        certificateConfig: cleanConfig,
        globalMandatoryExamLock: currentData.globalMandatoryExamLock,
        globalMandatoryExamLabel: currentData.globalMandatoryExamLabel,
        globalMandatoryExamTriggeredAt: currentData.globalMandatoryExamTriggeredAt,
      })
    );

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
      const existing = dataRef.current.incomeEntries.find((e) => e.id === payload.id);
      if (!existing) return;
      const updatedEntry: ProfitLossIncomeEntry = {
        ...existing,
        category: 'Cyber Café',
        monthKey: payload.monthKey,
        date: effectiveDate,
        amount: payload.amount,
        note: payload.note || undefined,
        label: `Cyber Café Income (${payload.monthKey})`,
        isAutoSynced: false,
      };
      setData((prev) => ({
        ...prev,
        incomeEntries: prev.incomeEntries.map((entry) =>
          entry.id === payload.id ? updatedEntry : entry
        ),
      }));
      fireCloud(saveIncomeToCloud(updatedEntry));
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
    fireCloud(saveIncomeToCloud(newEntry));
    addToast('success', 'Cyber Café Income Added', `Recorded ₹${payload.amount.toLocaleString('en-IN')} for ${payload.monthKey}.`);
  };

  const handleDeleteIncomeEntry = (entryId: string) => {
    setData((prev) => ({
      ...prev,
      incomeEntries: prev.incomeEntries.filter((entry) => entry.id !== entryId),
    }));
    fireCloud(deleteIncomeFromCloud(entryId));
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
      const existing = dataRef.current.spendEntries.find((e) => e.id === payload.id);
      if (!existing) return;
      const updatedEntry: SpendEntry = {
        ...existing,
        date: payload.date,
        monthKey,
        purpose: payload.purpose,
        amount: payload.amount,
        note: payload.note || undefined,
      };
      setData((prev) => ({
        ...prev,
        spendEntries: prev.spendEntries.map((entry) =>
          entry.id === payload.id ? updatedEntry : entry
        ),
      }));
      fireCloud(saveSpendToCloud(updatedEntry));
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
    fireCloud(saveSpendToCloud(newEntry));
    addToast('success', 'Expense Recorded', `${payload.purpose} — ₹${payload.amount.toLocaleString('en-IN')}.`);
  };

  const handleDeleteSpendEntry = (spendId: string) => {
    setData((prev) => ({
      ...prev,
      spendEntries: prev.spendEntries.filter((entry) => entry.id !== spendId),
    }));
    fireCloud(deleteSpendFromCloud(spendId));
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
          onRestoreBackup={handleRestoreBackup}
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
