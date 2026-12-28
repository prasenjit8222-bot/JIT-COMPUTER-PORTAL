import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppData,
  AuthSession,
  CertificateConfig,
  Course,
  CourseStatus,
  CustomQuestion,
  ExamQuestion,
  ExamSubmission,
  ProfitLossIncomeEntry,
  SpendEntry,
  Student,
  ToastMessage,
} from './types';
import {
  addThreeMonthsISO,
  BackupStats,
  buildCanonicalRegularPaymentFields,
  calculateStudentPaymentSummary,
  clearDeletedStudentIds,
  generateNextCertificateNo,
  generateRollId,
  getMonthKey,
  getShortGradeFromPoints,
  getTodayISO,
  loadAppData,
  normalizeStudent,
  purgeStudentFromAllLocalCaches,
  readDeletedStudentIds,
  removeStudentIncomeEntries,
  saveAppData,
  syncStudentIncomeEntries,
} from './utils/helpers';
import {
  deleteCourseFromCloud,
  deleteCustomQuestionFromCloud,
  deleteIncomeFromCloud,
  deleteQuestionFromCloud,
  deleteSpendFromCloud,
  deleteStudentFromCloud,
  mergeCustomQuestionFieldsInCloud,
  mergeStudentFieldsInCloud,
  pushFullDataToCloud,
  saveCourseToCloud,
  saveCustomQuestionsBatchToCloud,
  saveIncomeToCloud,
  saveMultipleStudentsToCloud,
  saveQuestionToCloud,
  saveSettingsToCloud,
  saveSpendToCloud,
  saveStudentToCloud,
  subscribeToInstituteData,
  syncStudentIncomeDeltaToCloud,
} from './services/firestoreSync';
import { formatFirestoreErrorReason } from './firebase';
import { AuthScreen } from './components/AuthScreen';
import { StudentPortal } from './components/StudentPortal';
import { AdminPortal } from './components/AdminPortal';
import { StudentFormPayload } from './components/admin/AdminStudentsSection';
import { ToastContainer } from './components/ToastContainer';
import { TranslatedQuestionPatch } from './services/quizService';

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
  const allowEmptyCustomRef = useRef(false);
  const hasMutatedRef = useRef(false);
  // Protects freshly saved student updates from being reverted by an older in-flight snapshot
  const pendingStudentWritesRef = useRef<Map<string, Student>>(new Map());
  const [session, setSession] = useState<AuthSession>({ role: 'guest' });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    dataRef.current = data;
    // Never write back to localStorage automatically on initial read-only mount
    if (!hasMutatedRef.current) return;
    saveAppData(data, allowEmptySaveRef.current);
    if (allowEmptySaveRef.current) {
      allowEmptySaveRef.current = false;
    }
  }, [data]);

  // Strictly READ-ONLY Firebase Firestore subscription on mount/reload:
  // Never seeds, resets, overwrites, or auto-edits any document on load.
  // Writes occur ONLY when Admin explicitly saves, toggles status/payment, restores backup, or confirms delete.
  useEffect(() => {
    const unsubscribe = subscribeToInstituteData({
      onStudents: (cloudStudents) => {
        const deletedIds = readDeletedStudentIds();
        const filteredCloud = cloudStudents
          .map(normalizeStudent)
          .filter((s) => !deletedIds.has(s.id));

        // If Firestore returns empty while local cache holds real records (offline/fresh setup),
        // preserve cached records instead of clearing the screen to 0.
        if (filteredCloud.length === 0 && dataRef.current.students.length > 0 && !allowEmptySaveRef.current) {
          return;
        }
        const mergedWithPending = filteredCloud.map((cloudSt) => {
          const pending = pendingStudentWritesRef.current.get(cloudSt.id);
          return pending || cloudSt;
        });
        pendingStudentWritesRef.current.forEach((pendingSt, id) => {
          if (!mergedWithPending.some((s) => s.id === id)) {
            mergedWithPending.push(pendingSt);
          }
        });
        const sorted = mergedWithPending.sort((a, b) => b.id.localeCompare(a.id));
        if (sorted.length > 0) {
          hasMutatedRef.current = true;
        }
        setData((prev) => ({ ...prev, students: sorted }));
      },
      onCourses: (cloudCourses) => {
        if (cloudCourses.length === 0) return;
        hasMutatedRef.current = true;
        setData((prev) => ({ ...prev, courses: cloudCourses }));
      },
      onQuestions: (cloudQuestions) => {
        if (cloudQuestions.length === 0 && dataRef.current.questions.length > 0) return;
        if (cloudQuestions.length > 0) {
          hasMutatedRef.current = true;
        }
        setData((prev) => ({ ...prev, questions: cloudQuestions }));
      },
      onCustomQuestions: (cloudCustomQuestions) => {
        if (
          cloudCustomQuestions.length === 0 &&
          (dataRef.current.customQuestions || []).length > 0 &&
          !allowEmptyCustomRef.current
        ) {
          return;
        }
        if (allowEmptyCustomRef.current) {
          allowEmptyCustomRef.current = false;
        }
        if (cloudCustomQuestions.length > 0) {
          hasMutatedRef.current = true;
        }
        setData((prev) => ({ ...prev, customQuestions: cloudCustomQuestions }));
      },
      onIncomeEntries: (cloudIncome) => {
        if (cloudIncome.length === 0 && dataRef.current.incomeEntries.length > 0) return;
        const sorted = [...cloudIncome].sort((a, b) => b.date.localeCompare(a.date));
        if (sorted.length > 0) {
          hasMutatedRef.current = true;
        }
        setData((prev) => ({ ...prev, incomeEntries: sorted }));
      },
      onSpendEntries: (cloudSpend) => {
        if (cloudSpend.length === 0 && dataRef.current.spendEntries.length > 0) return;
        const sorted = [...cloudSpend].sort((a, b) => b.date.localeCompare(a.date));
        if (sorted.length > 0) {
          hasMutatedRef.current = true;
        }
        setData((prev) => ({ ...prev, spendEntries: sorted }));
      },
      onSettings: (settings) => {
        hasMutatedRef.current = true;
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
        // Firestore temporarily offline/unreachable — keep cached localStorage data intact
      },
    });

    return () => {
      unsubscribe();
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
    hasMutatedRef.current = true;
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
    unlockMandatory: boolean,
    seenMeta?: {
      hashes: string[];
      snippets: string[];
      seenQuestionIds?: string[];
      customPoolReset?: boolean;
    }
  ) => {
    const currentData = dataRef.current;
    const existing = currentData.students.find((s) => s.id === studentId);
    if (!existing) return;
    hasMutatedRef.current = true;

    const mergedHashes = seenMeta?.hashes?.length
      ? Array.from(new Set([...seenMeta.hashes, ...(existing.seenQuizHashes || [])])).slice(0, 400)
      : existing.seenQuizHashes;
    const mergedSnippets = seenMeta?.snippets?.length
      ? Array.from(new Set([...seenMeta.snippets, ...(existing.seenQuizSnippets || [])])).slice(0, 60)
      : existing.seenQuizSnippets;
    const mergedSeenIds = seenMeta?.seenQuestionIds?.length
      ? seenMeta.customPoolReset
        ? Array.from(new Set(seenMeta.seenQuestionIds)).slice(0, 500)
        : Array.from(
            new Set([...seenMeta.seenQuestionIds, ...(existing.seenQuestionIds || [])])
          ).slice(0, 500)
      : existing.seenQuestionIds;

    const now = new Date();
    const nowIso = now.toISOString();
    const nextMandatoryIso = addThreeMonthsISO(now);

    const updatedStudent: Student = {
      ...existing,
      examPoints: existing.examPoints + submission.score,
      examHistory: [submission, ...existing.examHistory],
      mandatoryExamDue: unlockMandatory ? false : existing.mandatoryExamDue,
      examLockActive: unlockMandatory ? false : existing.examLockActive,
      lastQuarterlyExamDate: unlockMandatory ? submission.submittedAt : existing.lastQuarterlyExamDate,
      lastMandatoryExamDate: unlockMandatory ? nowIso : existing.lastMandatoryExamDate,
      nextMandatoryExamDate: unlockMandatory ? nextMandatoryIso : existing.nextMandatoryExamDate,
      mandatoryExamClearedGlobalAt: unlockMandatory
        ? currentData.globalMandatoryExamTriggeredAt
        : existing.mandatoryExamClearedGlobalAt,
      ...(mergedHashes ? { seenQuizHashes: mergedHashes } : {}),
      ...(mergedSnippets ? { seenQuizSnippets: mergedSnippets } : {}),
      ...(mergedSeenIds ? { seenQuestionIds: mergedSeenIds } : {}),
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

    const nextData: AppData = {
      ...currentData,
      students: currentData.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    };
    dataRef.current = nextData;
    pendingStudentWritesRef.current.set(studentId, updatedStudent);
    saveAppData(nextData);
    setData(nextData);

    const cloudPatch: Partial<Student> = {
      examPoints: updatedStudent.examPoints,
      examHistory: updatedStudent.examHistory,
      notifications: updatedStudent.notifications,
      ...(mergedHashes ? { seenQuizHashes: mergedHashes } : {}),
      ...(mergedSnippets ? { seenQuizSnippets: mergedSnippets } : {}),
      ...(mergedSeenIds ? { seenQuestionIds: mergedSeenIds } : {}),
      ...(unlockMandatory
        ? {
            mandatoryExamDue: false,
            examLockActive: false,
            lastQuarterlyExamDate: submission.submittedAt,
            lastMandatoryExamDate: nowIso,
            nextMandatoryExamDate: nextMandatoryIso,
            ...(currentData.globalMandatoryExamTriggeredAt
              ? { mandatoryExamClearedGlobalAt: currentData.globalMandatoryExamTriggeredAt }
              : {}),
          }
        : {}),
    };

    void mergeStudentFieldsInCloud(studentId, cloudPatch)
      .then(() => {
        pendingStudentWritesRef.current.delete(studentId);
      })
      .catch((err) => {
        pendingStudentWritesRef.current.delete(studentId);
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to persist exam submission to Firestore:', reason, err);
        addToast(
          'error',
          'Cloud Sync Warning',
          reason
        );
      });
  };

  const handleRecordAwardDownload = (studentId: string, awardKey: string) => {
    const currentData = dataRef.current;
    const existing = currentData.students.find((s) => s.id === studentId);
    if (!existing) return;
    if (existing.awardDownloads?.[awardKey]) return;
    hasMutatedRef.current = true;
    const nextDownloads = {
      ...(existing.awardDownloads || {}),
      [awardKey]: getTodayISO(),
    };
    const updatedStudent: Student = {
      ...existing,
      awardDownloads: nextDownloads,
    };
    const nextData: AppData = {
      ...currentData,
      students: currentData.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    fireCloud(mergeStudentFieldsInCloud(studentId, { awardDownloads: nextDownloads }));
  };

  const handleRecordSeenQuestions = (
    studentId: string,
    seenMeta: {
      hashes: string[];
      snippets: string[];
      seenQuestionIds?: string[];
      customPoolReset?: boolean;
    }
  ) => {
    if (
      !seenMeta.hashes.length &&
      !seenMeta.snippets.length &&
      !(seenMeta.seenQuestionIds && seenMeta.seenQuestionIds.length)
    ) {
      return;
    }
    const currentData = dataRef.current;
    const existing = currentData.students.find((s) => s.id === studentId);
    if (!existing) return;
    hasMutatedRef.current = true;
    const mergedHashes = Array.from(
      new Set([...seenMeta.hashes, ...(existing.seenQuizHashes || [])])
    ).slice(0, 400);
    const mergedSnippets = Array.from(
      new Set([...seenMeta.snippets, ...(existing.seenQuizSnippets || [])])
    ).slice(0, 60);
    const mergedSeenIds = seenMeta.seenQuestionIds?.length
      ? seenMeta.customPoolReset
        ? Array.from(new Set(seenMeta.seenQuestionIds)).slice(0, 500)
        : Array.from(
            new Set([...seenMeta.seenQuestionIds, ...(existing.seenQuestionIds || [])])
          ).slice(0, 500)
      : existing.seenQuestionIds;

    const updatedStudent: Student = {
      ...existing,
      seenQuizHashes: mergedHashes,
      seenQuizSnippets: mergedSnippets,
      ...(mergedSeenIds ? { seenQuestionIds: mergedSeenIds } : {}),
    };
    const nextData: AppData = {
      ...currentData,
      students: currentData.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    fireCloud(
      mergeStudentFieldsInCloud(studentId, {
        seenQuizHashes: mergedHashes,
        seenQuizSnippets: mergedSnippets,
        ...(mergedSeenIds ? { seenQuestionIds: mergedSeenIds } : {}),
      })
    );
  };

  const handleToggleSyllabusModule = (studentId: string, moduleId: string) => {
    const currentData = dataRef.current;
    const existing = currentData.students.find((s) => s.id === studentId);
    if (!existing) return;
    hasMutatedRef.current = true;
    const prevList = Array.isArray(existing.completedSyllabusModules)
      ? existing.completedSyllabusModules
      : [];
    const exists = prevList.includes(moduleId);
    const nextList = exists
      ? prevList.filter((id) => id !== moduleId)
      : Array.from(new Set([...prevList, moduleId]));
    const updatedStudent: Student = {
      ...existing,
      completedSyllabusModules: nextList,
    };
    const nextData: AppData = {
      ...currentData,
      students: currentData.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    fireCloud(mergeStudentFieldsInCloud(studentId, { completedSyllabusModules: nextList }));
  };

  // --- ADMIN STUDENT ACTIONS ---
  const handleSaveStudent = (payload: StudentFormPayload) => {
    hasMutatedRef.current = true;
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

      const canonicalRegular =
        payload.studentType === 'Regular'
          ? buildCanonicalRegularPaymentFields(
              payload.admissionDate,
              payload.paidUpTo ?? payload.paidUpToMonth,
              payload.additionalPaidMonths
            )
          : null;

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
        paidMonths: canonicalRegular ? canonicalRegular.paidMonths : [],
        additionalPaidMonths: canonicalRegular ? canonicalRegular.additionalPaidMonths : [],
        trackedMonths:
          payload.studentType === 'Regular'
            ? Array.from(
                new Set([
                  ...payload.trackedMonths,
                  ...(canonicalRegular ? canonicalRegular.additionalPaidMonths : []),
                ])
              ).sort()
            : [],
        paidMonthDates:
          payload.studentType === 'Regular' ? payload.paidMonthDates || {} : {},
        paidUpTo: canonicalRegular ? canonicalRegular.paidUpTo : undefined,
        paidUpToMonth: canonicalRegular ? canonicalRegular.paidUpToMonth : undefined,
        syncOnlyCurrentMonthToPnL:
          payload.studentType === 'Regular' ? payload.syncOnlyCurrentMonthToPnL !== false : true,
        feeHistory: payload.studentType === 'Course' ? payload.feeHistory : [],
        courseStatus: payload.courseStatus,
        inactiveFromMonth:
          payload.courseStatus === 'Inactive'
            ? existing.courseStatus === 'Inactive' && existing.inactiveFromMonth
              ? existing.inactiveFromMonth
              : getMonthKey(new Date())
            : undefined,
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
        completedSyllabusModules:
          payload.completedSyllabusModules !== undefined
            ? Array.from(new Set(payload.completedSyllabusModules))
            : existing.completedSyllabusModules,
      };
      const summary = calculateStudentPaymentSummary(updated);
      updated.feeStatus = summary.dueCount === 0 ? 'Paid' : 'Due';

      const fieldsToDelete: Array<keyof Student> = [];
      if (!updated.paidUpTo) fieldsToDelete.push('paidUpTo');
      if (!updated.paidUpToMonth) fieldsToDelete.push('paidUpToMonth');
      if (!updated.admissionFeePaidDate) fieldsToDelete.push('admissionFeePaidDate');
      if (!updated.inactiveFromMonth) fieldsToDelete.push('inactiveFromMonth');
      if (!updated.completionDate) fieldsToDelete.push('completionDate');

      const prevIncome = currentData.incomeEntries;
      const nextIncome = syncStudentIncomeEntries(prevIncome, updated);
      const nextData: AppData = {
        ...currentData,
        students: currentData.students.map((st) => (st.id === updated.id ? updated : st)),
        incomeEntries: nextIncome,
      };

      // Update React state, ref, and localStorage synchronously so Card & Summary flip immediately
      dataRef.current = nextData;
      pendingStudentWritesRef.current.set(updated.id, updated);
      saveAppData(nextData);
      setData(nextData);

      void saveStudentToCloud(updated, fieldsToDelete)
        .then(() => {
          pendingStudentWritesRef.current.delete(updated.id);
          addToast(
            'success',
            `Updated ${payload.name}`,
            payload.courseStatus === 'Completed' && resolvedCertNo
              ? `Certificate saved & issued (${resolvedCertNo}).`
              : updated.paidUpTo
                ? `Paid up to ${updated.paidUpTo} (${summary.dueCount} Due) · synced.`
                : 'Student record & Profit/Loss ledger synced.'
          );
        })
        .catch((err) => {
          pendingStudentWritesRef.current.delete(updated.id);
          const reason = formatFirestoreErrorReason(err);
          console.error('Failed to save student to Firestore:', reason, err);
          addToast(
            'error',
            `Cloud Sync Failed — ${payload.name}`,
            reason
          );
        });
      fireCloud(syncStudentIncomeDeltaToCloud(updated.id, prevIncome, nextIncome));
      return;
    }

    const rollId = generateRollId(currentData.students);
    const certNo =
      payload.courseStatus === 'Completed'
        ? payload.certificateNo || generateNextCertificateNo(currentData.students)
        : payload.certificateNo;
    const canonicalNewRegular =
      payload.studentType === 'Regular'
        ? buildCanonicalRegularPaymentFields(
            payload.admissionDate,
            payload.paidUpTo ?? payload.paidUpToMonth,
            payload.additionalPaidMonths
          )
        : null;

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
      paidMonths: canonicalNewRegular ? canonicalNewRegular.paidMonths : [],
      additionalPaidMonths: canonicalNewRegular ? canonicalNewRegular.additionalPaidMonths : [],
      trackedMonths: payload.studentType === 'Regular' ? [...payload.trackedMonths].sort() : [],
      paidMonthDates: payload.studentType === 'Regular' ? payload.paidMonthDates || {} : {},
      paidUpTo: canonicalNewRegular ? canonicalNewRegular.paidUpTo : undefined,
      paidUpToMonth: canonicalNewRegular ? canonicalNewRegular.paidUpToMonth : undefined,
      syncOnlyCurrentMonthToPnL:
        payload.studentType === 'Regular' ? payload.syncOnlyCurrentMonthToPnL !== false : true,
      approvalStatus: 'Approved',
      courseStatus: payload.courseStatus,
      inactiveFromMonth:
        payload.courseStatus === 'Inactive' ? getMonthKey(new Date()) : undefined,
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
      completedSyllabusModules:
        payload.completedSyllabusModules !== undefined
          ? Array.from(new Set(payload.completedSyllabusModules))
          : undefined,
      notifications: [],
    };
    const summary = calculateStudentPaymentSummary(newStudent);
    newStudent.feeStatus = summary.dueCount === 0 ? 'Paid' : 'Due';

    const prevIncome = currentData.incomeEntries;
    const nextIncome = syncStudentIncomeEntries(prevIncome, newStudent);
    const nextData: AppData = {
      ...currentData,
      students: [newStudent, ...currentData.students],
      incomeEntries: nextIncome,
    };

    dataRef.current = nextData;
    pendingStudentWritesRef.current.set(newStudent.id, newStudent);
    saveAppData(nextData);
    setData(nextData);
    void saveStudentToCloud(newStudent)
      .then(() => {
        pendingStudentWritesRef.current.delete(newStudent.id);
        addToast(
          'success',
          `Added ${payload.name}`,
          payload.courseStatus === 'Completed' && certNo
            ? `Certificate auto-generated (${certNo}).`
            : `Status: ${payload.courseStatus}. Student can now sign in with ${payload.phone}.`
        );
      })
      .catch((err) => {
        pendingStudentWritesRef.current.delete(newStudent.id);
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to add student to Firestore:', reason, err);
        addToast(
          'error',
          `Cloud Sync Failed — ${payload.name}`,
          reason
        );
      });
    fireCloud(syncStudentIncomeDeltaToCloud(newStudent.id, prevIncome, nextIncome));
  };

  const handleSetStudentStatus = (studentId: string, status: CourseStatus) => {
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    if (!target) return;
    hasMutatedRef.current = true;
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
      inactiveFromMonth:
        status === 'Inactive'
          ? target.courseStatus === 'Inactive' && target.inactiveFromMonth
            ? target.inactiveFromMonth
            : getMonthKey(new Date())
          : undefined,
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

    const nextData: AppData = {
      ...currentData,
      students: currentData.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    };
    dataRef.current = nextData;
    pendingStudentWritesRef.current.set(studentId, updatedStudent);
    saveAppData(nextData);
    setData(nextData);
    void saveStudentToCloud(updatedStudent)
      .then(() => {
        pendingStudentWritesRef.current.delete(studentId);
        addToast(
          status === 'Inactive' ? 'warning' : 'success',
          `${target.name} marked ${status}`,
          status === 'Inactive'
            ? 'Portal access blocked with polite contact notice.'
            : status === 'Completed'
              ? `Certificate auto-issued (${nextCertNo}) and unlocked for student download.`
              : 'Student dashboard access is active.'
        );
      })
      .catch((err) => {
        pendingStudentWritesRef.current.delete(studentId);
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to update student status in Firestore:', reason, err);
        addToast('error', `Cloud Sync Failed — ${target.name}`, reason);
      });
  };

  const handleDeleteStudent = (studentId: string) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    const prevIncome = currentData.incomeEntries;
    const nextIncome = removeStudentIncomeEntries(prevIncome, studentId);
    const remaining = currentData.students.filter((s) => s.id !== studentId);
    if (remaining.length === 0) {
      allowEmptySaveRef.current = true;
    }

    // Immediately purge from all local caches + record tombstone so deleted student never reappears
    purgeStudentFromAllLocalCaches(studentId);
    const nextData: AppData = {
      ...currentData,
      students: remaining,
      incomeEntries: nextIncome,
    };
    dataRef.current = nextData;
    saveAppData(nextData, remaining.length === 0);
    setData(nextData);
    // Immediately remove student from Firestore (unrelated manual expenses & Cyber Café income remain untouched)
    void Promise.all([
      deleteStudentFromCloud(studentId),
      syncStudentIncomeDeltaToCloud(studentId, prevIncome, nextIncome),
    ])
      .then(() => {
        addToast(
          'info',
          `Deleted ${target?.name || 'Student'}`,
          'Permanently removed from Firebase Firestore and local storage.'
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to delete student from Firestore:', reason, err);
        addToast('error', `Cloud Delete Failed — ${target?.name || 'Student'}`, reason);
      });
  };

  const handleRestoreBackup = (restoredData: AppData, stats: BackupStats) => {
    hasMutatedRef.current = true;
    clearDeletedStudentIds(restoredData.students.map((s) => s.id));
    if (restoredData.students.length === 0) {
      allowEmptySaveRef.current = true;
    }
    dataRef.current = restoredData;
    setData(restoredData);
    saveAppData(restoredData, restoredData.students.length === 0);
    void pushFullDataToCloud(restoredData)
      .then(() => {
        addToast(
          'success',
          'Backup Restored & Synced',
          `Recovered ${stats.students} students, ${stats.incomeEntries} income entries, and ${stats.spendEntries} expenses.`
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to restore backup to Firestore:', reason, err);
        addToast('error', 'Cloud Restore Failed', reason);
      });
  };

  const handleApproveStudent = (studentId: string) => {
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    if (!target) return;
    hasMutatedRef.current = true;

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

    const nextData: AppData = {
      ...currentData,
      students: currentData.students.map((st) => (st.id === studentId ? approved : st)),
      incomeEntries: nextIncome,
    };
    dataRef.current = nextData;
    pendingStudentWritesRef.current.set(studentId, approved);
    saveAppData(nextData);
    setData(nextData);
    void Promise.all([
      saveStudentToCloud(approved),
      syncStudentIncomeDeltaToCloud(approved.id, prevIncome, nextIncome),
    ])
      .then(() => {
        pendingStudentWritesRef.current.delete(studentId);
        addToast(
          'success',
          `Approved ${target.name}`,
          'Moved into Students Details as Active.'
        );
      })
      .catch((err) => {
        pendingStudentWritesRef.current.delete(studentId);
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to approve student in Firestore:', reason, err);
        addToast('error', `Cloud Sync Failed — ${target.name}`, reason);
      });
  };

  const handleRejectStudent = (studentId: string) => {
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    if (!target) return;
    hasMutatedRef.current = true;
    const updated: Student = { ...target, approvalStatus: 'Rejected' };

    const nextData: AppData = {
      ...currentData,
      students: currentData.students.map((st) => (st.id === studentId ? updated : st)),
    };
    dataRef.current = nextData;
    pendingStudentWritesRef.current.set(studentId, updated);
    saveAppData(nextData);
    setData(nextData);
    void saveStudentToCloud(updated)
      .then(() => {
        pendingStudentWritesRef.current.delete(studentId);
        addToast('warning', `Rejected ${target.name}`, 'Admission request marked Rejected.');
      })
      .catch((err) => {
        pendingStudentWritesRef.current.delete(studentId);
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to reject student in Firestore:', reason, err);
        addToast('error', `Cloud Sync Failed — ${target.name}`, reason);
      });
  };

  // --- COURSES & EXAMS ACTIONS ---
  const handleSaveCourse = (course: Course, isEdit: boolean) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const nextData: AppData = {
      ...currentData,
      courses: isEdit
        ? currentData.courses.map((c) => (c.id === course.id ? course : c))
        : [...currentData.courses, course],
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void saveCourseToCloud(course)
      .then(() => {
        addToast(
          'success',
          isEdit ? `Updated ${course.code}` : `Added Course ${course.code}`,
          `${course.name} (${course.duration}) saved to cloud.`
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to save course to Firestore:', reason, err);
        addToast('error', `Cloud Sync Failed — ${course.code}`, reason);
      });
  };

  const handleDeleteCourse = (courseId: string) => {
    const currentData = dataRef.current;
    const target = currentData.courses.find((c) => c.id === courseId);
    if (currentData.courses.length <= 1) {
      addToast('warning', 'Cannot Delete Last Course', 'Keep at least one course in the catalog.');
      return;
    }
    hasMutatedRef.current = true;
    const questionsToDelete = currentData.questions.filter((q) => q.courseId === courseId);
    const nextData: AppData = {
      ...currentData,
      courses: currentData.courses.filter((c) => c.id !== courseId),
      questions: currentData.questions.filter((q) => q.courseId !== courseId),
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void Promise.all([
      deleteCourseFromCloud(courseId),
      ...questionsToDelete.map((q) => deleteQuestionFromCloud(q.id)),
    ])
      .then(() => {
        addToast('info', `Deleted ${target?.name || 'Course'}`, 'Removed from Courses Catalog.');
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to delete course from Firestore:', reason, err);
        addToast('error', `Cloud Delete Failed — ${target?.name || 'Course'}`, reason);
      });
  };

  const handleAddQuestion = (question: Omit<ExamQuestion, 'id'>) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const newQ: ExamQuestion = { ...question, id: `q-${Date.now()}` };
    const nextData: AppData = {
      ...currentData,
      questions: [...currentData.questions, newQ],
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void saveQuestionToCloud(newQ)
      .then(() => {
        addToast('success', 'MCQ Question Added', 'Now live in student exams.');
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to save MCQ question to Firestore:', reason, err);
        addToast('error', 'Cloud Sync Failed — MCQ Question', reason);
      });
  };

  const handleDeleteQuestion = (questionId: string) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const nextData: AppData = {
      ...currentData,
      questions: currentData.questions.filter((q) => q.id !== questionId),
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void deleteQuestionFromCloud(questionId)
      .then(() => {
        addToast('info', 'Question Removed', 'Deleted from MCQ bank.');
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to delete MCQ question from Firestore:', reason, err);
        addToast('error', 'Cloud Delete Failed — MCQ Question', reason);
      });
  };

  const handleSaveCustomQuestions = (items: CustomQuestion[]) => {
    if (items.length === 0) return;
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const existingById = new Map((currentData.customQuestions || []).map((q) => [q.id, q]));
    items.forEach((item) => existingById.set(item.id, item));
    const merged = Array.from(existingById.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    const nextData: AppData = { ...currentData, customQuestions: merged };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void saveCustomQuestionsBatchToCloud(items)
      .then(() => {
        addToast(
          'success',
          `Saved ${items.length} Custom MCQ${items.length === 1 ? '' : 's'}`,
          'Permanently stored in Firebase Firestore and ready for student exams.'
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to save custom MCQs to Firestore:', reason, err);
        addToast('error', 'Cloud Sync Failed — Custom MCQs', reason);
      });
  };

  const handleDeleteCustomQuestion = (questionId: string) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const remaining = (currentData.customQuestions || []).filter((q) => q.id !== questionId);
    if (remaining.length === 0) {
      allowEmptyCustomRef.current = true;
    }
    const nextData: AppData = { ...currentData, customQuestions: remaining };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void deleteCustomQuestionFromCloud(questionId)
      .then(() => {
        addToast('info', 'Custom Question Deleted', 'Removed from cloud question bank.');
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to delete custom MCQ from Firestore:', reason, err);
        addToast('error', 'Cloud Delete Failed — Custom MCQ', reason);
      });
  };

  const handleCacheTranslatedQuestions = useCallback(
    (patches: TranslatedQuestionPatch[]) => {
      if (!patches.length) return;
      hasMutatedRef.current = true;
      const patchById = new Map(patches.map((p) => [p.id, p.patch]));
      setData((prev) => ({
        ...prev,
        customQuestions: (prev.customQuestions || []).map((cq) => {
          const patch = patchById.get(cq.id);
          return patch ? { ...cq, ...patch } : cq;
        }),
      }));
      patches.forEach(({ id, patch }) => {
        fireCloud(mergeCustomQuestionFieldsInCloud(id, patch));
      });
    },
    []
  );

  const handleToggleGlobalMandatoryLock = (enabled: boolean, label: string) => {
    hasMutatedRef.current = true;
    const triggerStamp = enabled ? new Date().toISOString() : undefined;
    const currentData = dataRef.current;
    const now = new Date();
    const nowIso = now.toISOString();
    const nextDueIso = addThreeMonthsISO(now);
    const updatedStudents: Student[] = [];
    const nextStudents = currentData.students.map((st) => {
      if (st.approvalStatus !== 'Approved' || st.courseStatus !== 'Active') return st;
      const nextSt: Student = {
        ...st,
        mandatoryExamDue: enabled,
        examLockActive: enabled,
        mandatoryExamLabel: enabled ? label : st.mandatoryExamLabel,
        lastQuarterlyExamDate: enabled ? st.lastQuarterlyExamDate : getTodayISO(),
        lastMandatoryExamDate: enabled ? st.lastMandatoryExamDate : nowIso,
        nextMandatoryExamDate: enabled ? st.nextMandatoryExamDate : nextDueIso,
        mandatoryExamClearedGlobalAt: enabled ? undefined : triggerStamp,
      };
      updatedStudents.push(nextSt);
      return nextSt;
    });

    const nextData: AppData = {
      ...currentData,
      globalMandatoryExamLock: enabled,
      globalMandatoryExamLabel: label,
      globalMandatoryExamTriggeredAt: triggerStamp,
      students: nextStudents,
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void Promise.all([
      saveSettingsToCloud({
        certificateConfig: {
          ...currentData.certificateConfig,
          customBackgroundDataUrl: undefined,
        },
        globalMandatoryExamLock: enabled,
        globalMandatoryExamLabel: label,
        globalMandatoryExamTriggeredAt: triggerStamp,
      }),
      saveMultipleStudentsToCloud(updatedStudents),
    ])
      .then(() => {
        addToast(
          enabled ? 'warning' : 'success',
          enabled ? 'Global Mandatory Exam Lock ON' : 'Global Mandatory Exam Lock OFF',
          enabled
            ? 'All Active students must complete the MCQ exam before viewing their dashboard.'
            : 'Global lock disabled. Active students can access their portal normally.'
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to update global mandatory exam lock in Firestore:', reason, err);
        addToast('error', 'Cloud Sync Failed — Global Lock', reason);
      });
  };

  const handleTriggerMandatoryExamForCourse = (courseId: string, label: string) => {
    hasMutatedRef.current = true;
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
          examLockActive: true,
          mandatoryExamLabel: label,
          mandatoryExamClearedGlobalAt: undefined,
        };
        updatedStudents.push(nextSt);
        return nextSt;
      }
      return st;
    });

    const nextData: AppData = { ...currentData, students: nextStudents };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    const affected = updatedStudents.length;
    if (affected === 0) {
      addToast(
        'info',
        'No Active Students in Course',
        `No Active students are currently enrolled in ${course?.name || 'this course'}.`
      );
      return;
    }
    void saveMultipleStudentsToCloud(updatedStudents)
      .then(() => {
        addToast(
          'success',
          `Locked ${affected} Active Student${affected === 1 ? '' : 's'}`,
          `Mandatory exam assigned for ${course?.code || 'course'}.`
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to assign course mandatory exam in Firestore:', reason, err);
        addToast('error', 'Cloud Sync Failed — Course Exam Lock', reason);
      });
  };

  const handleToggleStudentMandatoryLock = (studentId: string, lock: boolean, label?: string) => {
    const currentData = dataRef.current;
    const target = currentData.students.find((s) => s.id === studentId);
    if (!target) return;
    hasMutatedRef.current = true;

    const now = new Date();
    const nowIso = now.toISOString();
    const nextDueIso = addThreeMonthsISO(now);
    const updatedStudent: Student = {
      ...target,
      mandatoryExamDue: lock,
      examLockActive: lock,
      mandatoryExamLabel: lock
        ? label || currentData.globalMandatoryExamLabel
        : target.mandatoryExamLabel,
      lastQuarterlyExamDate: lock ? target.lastQuarterlyExamDate : getTodayISO(),
      lastMandatoryExamDate: lock ? target.lastMandatoryExamDate : nowIso,
      nextMandatoryExamDate: lock ? target.nextMandatoryExamDate : nextDueIso,
      mandatoryExamClearedGlobalAt: lock
        ? undefined
        : currentData.globalMandatoryExamTriggeredAt,
    };

    const nextData: AppData = {
      ...currentData,
      students: currentData.students.map((st) => (st.id === studentId ? updatedStudent : st)),
    };
    dataRef.current = nextData;
    pendingStudentWritesRef.current.set(studentId, updatedStudent);
    saveAppData(nextData);
    setData(nextData);
    void saveStudentToCloud(updatedStudent, lock ? ['mandatoryExamClearedGlobalAt'] : undefined)
      .then(() => {
        pendingStudentWritesRef.current.delete(studentId);
        addToast(
          lock ? 'warning' : 'success',
          lock ? `Mandatory Lock ON — ${target.name}` : `Lock Cleared — ${target.name}`,
          lock
            ? 'Student must complete their MCQ exam on next login.'
            : 'Student dashboard unlocked.'
        );
      })
      .catch((err) => {
        pendingStudentWritesRef.current.delete(studentId);
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to update exam lock in Firestore:', reason, err);
        addToast('error', `Cloud Sync Failed — ${target.name}`, reason);
      });
  };

  const handleUpdateCertificateConfig = (config: CertificateConfig) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const cleanConfig: CertificateConfig = {
      ...config,
      templateMode: 'official_jit',
      customBackgroundDataUrl: undefined,
    };
    const nextData: AppData = { ...currentData, certificateConfig: cleanConfig };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void saveSettingsToCloud({
      certificateConfig: cleanConfig,
      globalMandatoryExamLock: currentData.globalMandatoryExamLock,
      globalMandatoryExamLabel: currentData.globalMandatoryExamLabel,
      globalMandatoryExamTriggeredAt: currentData.globalMandatoryExamTriggeredAt,
    })
      .then(() => {
        addToast(
          'success',
          'Certificate Template Saved',
          'Updated template is now active for all certificate downloads.'
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to save certificate config to Firestore:', reason, err);
        addToast('error', 'Cloud Sync Failed — Certificate Config', reason);
      });
  };

  // --- PROFIT & LOSS ACTIONS ---
  const handleSaveCyberCafeIncome = (payload: {
    id?: string;
    monthKey: string;
    date: string;
    amount: number;
    note: string;
  }) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const effectiveDate = payload.date || `${payload.monthKey}-01`;
    if (payload.id) {
      const existing = currentData.incomeEntries.find((e) => e.id === payload.id);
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
      const nextData: AppData = {
        ...currentData,
        incomeEntries: currentData.incomeEntries.map((entry) =>
          entry.id === payload.id ? updatedEntry : entry
        ),
      };
      dataRef.current = nextData;
      saveAppData(nextData);
      setData(nextData);
      void saveIncomeToCloud(updatedEntry)
        .then(() => {
          addToast(
            'success',
            'Cyber Café Income Updated',
            `Saved ₹${payload.amount.toLocaleString('en-IN')}.`
          );
        })
        .catch((err) => {
          const reason = formatFirestoreErrorReason(err);
          console.error('Failed to update Cyber Café income in Firestore:', reason, err);
          addToast('error', 'Cloud Sync Failed — Cyber Café Income', reason);
        });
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
    const nextData: AppData = {
      ...currentData,
      incomeEntries: [newEntry, ...currentData.incomeEntries],
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void saveIncomeToCloud(newEntry)
      .then(() => {
        addToast(
          'success',
          'Cyber Café Income Added',
          `Recorded ₹${payload.amount.toLocaleString('en-IN')} for ${payload.monthKey}.`
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to add Cyber Café income to Firestore:', reason, err);
        addToast('error', 'Cloud Sync Failed — Cyber Café Income', reason);
      });
  };

  const handleDeleteIncomeEntry = (entryId: string) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const nextData: AppData = {
      ...currentData,
      incomeEntries: currentData.incomeEntries.filter((entry) => entry.id !== entryId),
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void deleteIncomeFromCloud(entryId)
      .then(() => {
        addToast('info', 'Income Entry Deleted', 'Removed from Profit & Loss ledger.');
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to delete income entry from Firestore:', reason, err);
        addToast('error', 'Cloud Delete Failed — Income Entry', reason);
      });
  };

  const handleSaveSpendEntry = (payload: {
    id?: string;
    date: string;
    purpose: string;
    amount: number;
    note: string;
  }) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const monthKey = payload.date.slice(0, 7);
    if (payload.id) {
      const existing = currentData.spendEntries.find((e) => e.id === payload.id);
      if (!existing) return;
      const updatedEntry: SpendEntry = {
        ...existing,
        date: payload.date,
        monthKey,
        purpose: payload.purpose,
        amount: payload.amount,
        note: payload.note || undefined,
      };
      const nextData: AppData = {
        ...currentData,
        spendEntries: currentData.spendEntries.map((entry) =>
          entry.id === payload.id ? updatedEntry : entry
        ),
      };
      dataRef.current = nextData;
      saveAppData(nextData);
      setData(nextData);
      void saveSpendToCloud(updatedEntry)
        .then(() => {
          addToast(
            'success',
            'Expense Updated',
            `${payload.purpose} — ₹${payload.amount.toLocaleString('en-IN')}.`
          );
        })
        .catch((err) => {
          const reason = formatFirestoreErrorReason(err);
          console.error('Failed to update expense in Firestore:', reason, err);
          addToast('error', 'Cloud Sync Failed — Expense', reason);
        });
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
    const nextData: AppData = {
      ...currentData,
      spendEntries: [newEntry, ...currentData.spendEntries],
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void saveSpendToCloud(newEntry)
      .then(() => {
        addToast(
          'success',
          'Expense Recorded',
          `${payload.purpose} — ₹${payload.amount.toLocaleString('en-IN')}.`
        );
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to add expense to Firestore:', reason, err);
        addToast('error', 'Cloud Sync Failed — Expense', reason);
      });
  };

  const handleDeleteSpendEntry = (spendId: string) => {
    hasMutatedRef.current = true;
    const currentData = dataRef.current;
    const nextData: AppData = {
      ...currentData,
      spendEntries: currentData.spendEntries.filter((entry) => entry.id !== spendId),
    };
    dataRef.current = nextData;
    saveAppData(nextData);
    setData(nextData);
    void deleteSpendFromCloud(spendId)
      .then(() => {
        addToast('info', 'Expense Deleted', 'Removed from Profit & Loss ledger.');
      })
      .catch((err) => {
        const reason = formatFirestoreErrorReason(err);
        console.error('Failed to delete expense from Firestore:', reason, err);
        addToast('error', 'Cloud Delete Failed — Expense', reason);
      });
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
          onSaveCustomQuestions={handleSaveCustomQuestions}
          onDeleteCustomQuestion={handleDeleteCustomQuestion}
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
          onRecordSeenQuestions={handleRecordSeenQuestions}
          onCacheTranslatedQuestions={handleCacheTranslatedQuestions}
          onRecordAwardDownload={handleRecordAwardDownload}
          onToggleSyllabusModule={handleToggleSyllabusModule}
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
