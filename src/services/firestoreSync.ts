import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AppData,
  CertificateConfig,
  Course,
  ExamQuestion,
  ProfitLossIncomeEntry,
  SpendEntry,
  Student,
} from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase';

const COLLECTIONS = {
  students: 'students',
  courses: 'courses',
  questions: 'questions',
  incomeEntries: 'incomeEntries',
  spendEntries: 'spendEntries',
  settings: 'settings',
} as const;

const INSTITUTE_SETTINGS_DOC_ID = 'institute';
const MAX_LIST_LIMIT = 500;

/**
 * Firestore rejects document fields whose value is `undefined`.
 * Recursively removes `undefined` keys while preserving primitives, arrays, and nested maps.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    });
    return cleaned as T;
  }
  return value;
}

export interface InstituteSettingsDoc {
  certificateConfig: CertificateConfig;
  globalMandatoryExamLock: boolean;
  globalMandatoryExamLabel: string;
  globalMandatoryExamTriggeredAt?: string;
}

export async function saveStudentToCloud(student: Student): Promise<void> {
  const path = `${COLLECTIONS.students}/${student.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.students, student.id), stripUndefined(student));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudentFromCloud(studentId: string): Promise<void> {
  const path = `${COLLECTIONS.students}/${studentId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.students, studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCourseToCloud(course: Course): Promise<void> {
  const path = `${COLLECTIONS.courses}/${course.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.courses, course.id), stripUndefined(course));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCourseFromCloud(courseId: string): Promise<void> {
  const path = `${COLLECTIONS.courses}/${courseId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.courses, courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveQuestionToCloud(question: ExamQuestion): Promise<void> {
  const path = `${COLLECTIONS.questions}/${question.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.questions, question.id), stripUndefined(question));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteQuestionFromCloud(questionId: string): Promise<void> {
  const path = `${COLLECTIONS.questions}/${questionId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.questions, questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveIncomeToCloud(entry: ProfitLossIncomeEntry): Promise<void> {
  const path = `${COLLECTIONS.incomeEntries}/${entry.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.incomeEntries, entry.id), stripUndefined(entry));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteIncomeFromCloud(entryId: string): Promise<void> {
  const path = `${COLLECTIONS.incomeEntries}/${entryId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.incomeEntries, entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSpendToCloud(entry: SpendEntry): Promise<void> {
  const path = `${COLLECTIONS.spendEntries}/${entry.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.spendEntries, entry.id), stripUndefined(entry));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSpendFromCloud(spendId: string): Promise<void> {
  const path = `${COLLECTIONS.spendEntries}/${spendId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.spendEntries, spendId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSettingsToCloud(settings: InstituteSettingsDoc): Promise<void> {
  const path = `${COLLECTIONS.settings}/${INSTITUTE_SETTINGS_DOC_ID}`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.settings, INSTITUTE_SETTINGS_DOC_ID),
      stripUndefined(settings)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Syncs only changed/added/removed auto-synced income entries for a single student
 * so Firestore stays minimal and strictly deduplicated.
 */
export async function syncStudentIncomeDeltaToCloud(
  studentId: string,
  previousEntries: ProfitLossIncomeEntry[],
  nextEntries: ProfitLossIncomeEntry[]
): Promise<void> {
  const path = COLLECTIONS.incomeEntries;
  try {
    const prevById = new Map(
      previousEntries
        .filter((e) => e.isAutoSynced && e.studentId === studentId)
        .map((e) => [e.id, e])
    );
    const nextOwned = nextEntries.filter(
      (e) => e.isAutoSynced && e.studentId === studentId
    );
    const nextIds = new Set(nextOwned.map((e) => e.id));

    const ops: Array<{ type: 'set'; entry: ProfitLossIncomeEntry } | { type: 'delete'; id: string }> = [];

    prevById.forEach((_, id) => {
      if (!nextIds.has(id)) {
        ops.push({ type: 'delete', id });
      }
    });

    nextOwned.forEach((entry) => {
      const prev = prevById.get(entry.id);
      if (
        !prev ||
        prev.amount !== entry.amount ||
        prev.label !== entry.label ||
        prev.date !== entry.date ||
        prev.monthKey !== entry.monthKey ||
        prev.category !== entry.category
      ) {
        ops.push({ type: 'set', entry });
      }
    });

    if (ops.length === 0) return;

    // Commit in chunks of 400 to respect Firestore's 500-op batch limit
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach((op) => {
        const ref = doc(db, COLLECTIONS.incomeEntries, op.type === 'set' ? op.entry.id : op.id);
        if (op.type === 'set') {
          batch.set(ref, stripUndefined(op.entry));
        } else {
          batch.delete(ref);
        }
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMultipleStudentsToCloud(students: Student[]): Promise<void> {
  if (students.length === 0) return;
  const path = COLLECTIONS.students;
  try {
    for (let i = 0; i < students.length; i += 400) {
      const batch = writeBatch(db);
      students.slice(i, i + 400).forEach((student) => {
        batch.set(doc(db, COLLECTIONS.students, student.id), stripUndefined(student));
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Checks whether the cloud database is completely empty (first launch after provisioning).
 * If empty, migrates the current local AppData snapshot once so existing PC records immediately
 * appear on mobile devices. Never overwrites existing cloud records!
 */
export async function seedCloudIfEmpty(localData: AppData): Promise<boolean> {
  try {
    const [studentsSnap, coursesSnap, questionsSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.students), limit(1))),
      getDocs(query(collection(db, COLLECTIONS.courses), limit(1))),
      getDocs(query(collection(db, COLLECTIONS.questions), limit(1))),
    ]);

    if (!studentsSnap.empty || !coursesSnap.empty || !questionsSnap.empty) {
      return false;
    }

    const batch = writeBatch(db);
    localData.courses.forEach((course) => {
      batch.set(doc(db, COLLECTIONS.courses, course.id), stripUndefined(course));
    });
    localData.questions.forEach((q) => {
      batch.set(doc(db, COLLECTIONS.questions, q.id), stripUndefined(q));
    });
    localData.students.forEach((s) => {
      batch.set(doc(db, COLLECTIONS.students, s.id), stripUndefined(s));
    });
    localData.incomeEntries.forEach((entry) => {
      batch.set(doc(db, COLLECTIONS.incomeEntries, entry.id), stripUndefined(entry));
    });
    localData.spendEntries.forEach((entry) => {
      batch.set(doc(db, COLLECTIONS.spendEntries, entry.id), stripUndefined(entry));
    });
    const settingsPayload: InstituteSettingsDoc = {
      certificateConfig: {
        ...localData.certificateConfig,
        customBackgroundDataUrl: undefined,
      },
      globalMandatoryExamLock: Boolean(localData.globalMandatoryExamLock),
      globalMandatoryExamLabel: localData.globalMandatoryExamLabel,
      globalMandatoryExamTriggeredAt: localData.globalMandatoryExamTriggeredAt,
    };
    batch.set(
      doc(db, COLLECTIONS.settings, INSTITUTE_SETTINGS_DOC_ID),
      stripUndefined(settingsPayload)
    );

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLLECTIONS.students);
  }
}

export interface LiveSubscriptionCallbacks {
  onStudents: (students: Student[]) => void;
  onCourses: (courses: Course[]) => void;
  onQuestions: (questions: ExamQuestion[]) => void;
  onIncomeEntries: (entries: ProfitLossIncomeEntry[]) => void;
  onSpendEntries: (entries: SpendEntry[]) => void;
  onSettings: (settings: InstituteSettingsDoc) => void;
  onError?: (err: unknown) => void;
}

/**
 * Opens bounded live listeners across institute collections so Admin updates on PC
 * appear instantly on student mobile phones. Never writes back inside snapshot callbacks.
 */
export function subscribeToInstituteData(callbacks: LiveSubscriptionCallbacks): () => void {
  const unsubscribes: Array<() => void> = [];

  const handleErr = (op: OperationType, path: string, err: unknown) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      callbacks.onError?.(wrapped);
    }
  };

  unsubscribes.push(
    onSnapshot(
      query(collection(db, COLLECTIONS.students), limit(MAX_LIST_LIMIT)),
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as Student);
        callbacks.onStudents(items);
      },
      (err) => handleErr(OperationType.LIST, COLLECTIONS.students, err)
    )
  );

  unsubscribes.push(
    onSnapshot(
      query(collection(db, COLLECTIONS.courses), limit(MAX_LIST_LIMIT)),
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as Course);
        callbacks.onCourses(items);
      },
      (err) => handleErr(OperationType.LIST, COLLECTIONS.courses, err)
    )
  );

  unsubscribes.push(
    onSnapshot(
      query(collection(db, COLLECTIONS.questions), limit(MAX_LIST_LIMIT)),
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as ExamQuestion);
        callbacks.onQuestions(items);
      },
      (err) => handleErr(OperationType.LIST, COLLECTIONS.questions, err)
    )
  );

  unsubscribes.push(
    onSnapshot(
      query(collection(db, COLLECTIONS.incomeEntries), limit(MAX_LIST_LIMIT)),
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as ProfitLossIncomeEntry);
        callbacks.onIncomeEntries(items);
      },
      (err) => handleErr(OperationType.LIST, COLLECTIONS.incomeEntries, err)
    )
  );

  unsubscribes.push(
    onSnapshot(
      query(collection(db, COLLECTIONS.spendEntries), limit(MAX_LIST_LIMIT)),
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as SpendEntry);
        callbacks.onSpendEntries(items);
      },
      (err) => handleErr(OperationType.LIST, COLLECTIONS.spendEntries, err)
    )
  );

  unsubscribes.push(
    onSnapshot(
      doc(db, COLLECTIONS.settings, INSTITUTE_SETTINGS_DOC_ID),
      (snapshot) => {
        if (snapshot.exists()) {
          callbacks.onSettings(snapshot.data() as InstituteSettingsDoc);
        }
      },
      (err) =>
        handleErr(
          OperationType.GET,
          `${COLLECTIONS.settings}/${INSTITUTE_SETTINGS_DOC_ID}`,
          err
        )
    )
  );

  return () => {
    unsubscribes.forEach((unsub) => unsub());
  };
}
