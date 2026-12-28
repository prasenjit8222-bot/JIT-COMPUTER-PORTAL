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
        console.error('Failed to persist exam submission to Firestore:', err);
        addToast(
          'error',
          'Cloud Sync Warning',
          'Exam saved on this device, but cloud sync failed. Please check your connection and try again.'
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
        })
        .catch((err) => {
          pendingStudentWritesRef.current.delete(updated.id);
          console.error('Failed to save student to Firestore:', err);
          addToast(
            'error',
            `Cloud Sync Failed — ${payload.name}`,
            'Updated on this device, but Firebase Firestore rejected the save. Please retry.'
          );
        });
      fireCloud(syncStudentIncomeDeltaToCloud(updated.id, prevIncome, nextIncome));

      addToast(
        'success',
        `Updated ${payload.name}`,
        payload.courseStatus === 'Completed' && resolvedCertNo
          ? `Certificate saved & issued (${resolvedCertNo}).`
          : updated.paidUpTo
            ? `Paid up to ${updated.paidUpTo} (${summary.dueCount} Due) · synced.`
            : 'Student record & Profit/Loss ledger synced.'
      );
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
      })
      .catch((err) => {
        pendingStudentWritesRef.current.delete(newStudent.id);
        console.error('Failed to add student to Firestore:', err);
        addToast(
          'error',
          `Cloud Sync Failed — ${payload.name}`,
          'Saved locally, but Firebase Firestore rejected the save.'
        );
      });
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
    setData((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
      incomeEntries: nextIncome,
    }));
    // Immediately remove student from Firestore (unrelated manual expenses & Cyber Café income remain untouched)
    fireCloud(deleteStudentFromCloud(studentId));
    fireCloud(syncStudentIncomeDeltaToCloud(studentId, prevIncome, nextIncome));

    addToast(
      'info',
      `Deleted ${target?.name || 'Student'}`,
      'Permanently removed from Firebase Firestore and local storage.'
    );
  };

  const handleRestoreBackup = (restoredData: AppData, stats: BackupStats) => {
    hasMutatedRef.current = true;
    clearDeletedStudentIds(restoredData.students.map((s) => s.id));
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
    hasMutatedRef.current = true;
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
    hasMutatedRef.current = true;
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
    hasMutatedRef.current = true;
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
    hasMutatedRef.current = true;
    const newQ: ExamQuestion = { ...question, id: `q-${Date.now()}` };
    setData((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
    }));
    fireCloud(saveQuestionToCloud(newQ));

    addToast('success', 'MCQ Question Added', 'Now live in student exams.');
  };

  const handleDeleteQuestion = (questionId: string) => {
    hasMutatedRef.current = true;
    setData((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== questionId),
    }));
    fireCloud(deleteQuestionFromCloud(questionId));

    addToast('info', 'Question Removed', 'Deleted from MCQ bank.');
  };

  const handleSaveCustomQuestions = (items: CustomQuestion[]) => {
    if (items.length === 0) return;
    hasMutatedRef.current = true;
    setData((prev) => {
      const existingById = new Map((prev.customQuestions || []).map((q) => [q.id, q]));
      items.forEach((item) => existingById.set(item.id, item));
      const merged = Array.from(existingById.values()).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      );
      return { ...prev, customQuestions: merged };
    });
    fireCloud(saveCustomQuestionsBatchToCloud(items));

    addToast(
      'success',
      `Saved ${items.length} Custom MCQ${items.length === 1 ? '' : 's'}`,
      'Permanently stored in Firebase Firestore and ready for student exams.'
    );
  };

  const handleDeleteCustomQuestion = (questionId: string) => {
    hasMutatedRef.current = true;
    const remaining = (dataRef.current.customQuestions || []).filter(
      (q) => q.id !== questionId
    );
    if (remaining.length === 0) {
      allowEmptyCustomRef.current = true;
    }
    setData((prev) => ({
      ...prev,
      customQuestions: (prev.customQuestions || []).filter((q) => q.id !== questionId),
    }));
    fireCloud(deleteCustomQuestionFromCloud(questionId));

    addToast('info', 'Custom Question Deleted', 'Removed from cloud question bank.');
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
      })
      .catch((err) => {
        pendingStudentWritesRef.current.delete(studentId);
        console.error('Failed to update exam lock in Firestore:', err);
        addToast('error', 'Cloud Sync Failed', 'Could not update exam lock in Firestore.');
      });

    addToast(
      lock ? 'warning' : 'success',
      lock ? `Mandatory Lock ON — ${target.name}` : `Lock Cleared — ${target.name}`,
      lock
        ? 'Student must complete their MCQ exam on next login.'
        : 'Student dashboard unlocked.'
    );
  };

  const handleUpdateCertificateConfig = (config: CertificateConfig) => {
    hasMutatedRef.current = true;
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
    hasMutatedRef.current = true;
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
    hasMutatedRef.current = true;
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
    hasMutatedRef.current = true;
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
    hasMutatedRef.current = true;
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
