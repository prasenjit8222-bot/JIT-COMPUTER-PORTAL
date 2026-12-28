import {
  collection,
  deleteDoc,
  deleteField,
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
  CustomQuestion,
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
  customQuestions: 'customQuestions',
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
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const cleaned: Record<string, unknown> = {};
    Object.entries(value).forEach(([k, v]) => {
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

export async function saveStudentToCloud(
  student: Student,
  fieldsToDelete?: Array<keyof Student>
): Promise<void> {
  const docId = String(student.id || '').trim();
  const path = `${COLLECTIONS.students}/${docId}`;
  try {
    const payload = stripUndefined({ ...student, id: docId }) as unknown as Record<string, unknown>;
    if (fieldsToDelete && fieldsToDelete.length > 0) {
      fieldsToDelete.forEach((field) => {
        if (!(field in payload)) {
          payload[field as string] = deleteField();
        }
      });
    }
    await setDoc(doc(db, COLLECTIONS.students, docId), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function mergeStudentFieldsInCloud(
  studentId: string,
  patch: Partial<Student>,
  fieldsToDelete?: Array<keyof Student>
): Promise<void> {
  const path = `${COLLECTIONS.students}/${studentId}`;
  try {
    const payload = stripUndefined(patch) as unknown as Record<string, unknown>;
    if (fieldsToDelete && fieldsToDelete.length > 0) {
      fieldsToDelete.forEach((field) => {
        if (!(field in payload)) {
          payload[field as string] = deleteField();
        }
      });
    }
    await setDoc(doc(db, COLLECTIONS.students, studentId), payload, { merge: true });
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
    await setDoc(doc(db, COLLECTIONS.courses, course.id), stripUndefined(course), {
      merge: true,
    });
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
    await setDoc(doc(db, COLLECTIONS.questions, question.id), stripUndefined(question), {
      merge: true,
    });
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

export async function saveCustomQuestionsBatchToCloud(
  items: CustomQuestion[]
): Promise<void> {
  if (items.length === 0) return;
  const path = COLLECTIONS.customQuestions;
  try {
    for (let i = 0; i < items.length; i += 400) {
      const batch = writeBatch(db);
      items.slice(i, i + 400).forEach((item) => {
        batch.set(
          doc(db, COLLECTIONS.customQuestions, item.id),
          stripUndefined(item),
          { merge: true }
        );
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomQuestionFromCloud(
  questionId: string
): Promise<void> {
  const path = `${COLLECTIONS.customQuestions}/${questionId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.customQuestions, questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function mergeCustomQuestionFieldsInCloud(
  questionId: string,
  patch: Partial<
    Pick<
      CustomQuestion,
      | 'questionEn'
      | 'optionsEn'
      | 'explanationEn'
      | 'questionBn'
      | 'optionsBn'
      | 'explanationBn'
    >
  >
): Promise<void> {
  const path = `${COLLECTIONS.customQuestions}/${questionId}`;
  try {
    await setDoc(
      doc(db, COLLECTIONS.customQuestions, questionId),
      stripUndefined(patch),
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveIncomeToCloud(entry: ProfitLossIncomeEntry): Promise<void> {
  const path = `${COLLECTIONS.incomeEntries}/${entry.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.incomeEntries, entry.id), stripUndefined(entry), {
      merge: true,
    });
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
    await setDoc(doc(db, COLLECTIONS.spendEntries, entry.id), stripUndefined(entry), {
      merge: true,
    });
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
      stripUndefined(settings),
      { merge: true }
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
          batch.set(ref, stripUndefined(op.entry), { merge: true });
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
        batch.set(doc(db, COLLECTIONS.students, student.id), stripUndefined(student), {
          merge: true,
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMultipleIncomeToCloud(
  entries: ProfitLossIncomeEntry[]
): Promise<void> {
  if (entries.length === 0) return;
  const path = COLLECTIONS.incomeEntries;
  try {
    for (let i = 0; i < entries.length; i += 400) {
      const batch = writeBatch(db);
      entries.slice(i, i + 400).forEach((entry) => {
        batch.set(doc(db, COLLECTIONS.incomeEntries, entry.id), stripUndefined(entry), {
          merge: true,
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMultipleSpendToCloud(entries: SpendEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const path = COLLECTIONS.spendEntries;
  try {
    for (let i = 0; i < entries.length; i += 400) {
      const batch = writeBatch(db);
      entries.slice(i, i + 400).forEach((entry) => {
        batch.set(doc(db, COLLECTIONS.spendEntries, entry.id), stripUndefined(entry), {
          merge: true,
        });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Pushes a full AppData snapshot (e.g., from JSON backup restore) cleanly to Firestore in chunks.
 */
export async function pushFullDataToCloud(fullData: AppData): Promise<void> {
  const ops: Array<{ col: string; id: string; data: unknown }> = [];
  fullData.courses.forEach((c) => ops.push({ col: COLLECTIONS.courses, id: c.id, data: c }));
  fullData.questions.forEach((q) => ops.push({ col: COLLECTIONS.questions, id: q.id, data: q }));
  (fullData.customQuestions || []).forEach((cq) =>
    ops.push({ col: COLLECTIONS.customQuestions, id: cq.id, data: cq })
  );
  fullData.students.forEach((s) => ops.push({ col: COLLECTIONS.students, id: s.id, data: s }));
  fullData.incomeEntries.forEach((e) =>
    ops.push({ col: COLLECTIONS.incomeEntries, id: e.id, data: e })
  );
  fullData.spendEntries.forEach((s) =>
    ops.push({ col: COLLECTIONS.spendEntries, id: s.id, data: s })
  );
  const settingsPayload: InstituteSettingsDoc = {
    certificateConfig: {
      ...fullData.certificateConfig,
      customBackgroundDataUrl: undefined,
    },
    globalMandatoryExamLock: Boolean(fullData.globalMandatoryExamLock),
    globalMandatoryExamLabel: fullData.globalMandatoryExamLabel,
    globalMandatoryExamTriggeredAt: fullData.globalMandatoryExamTriggeredAt,
  };
  ops.push({
    col: COLLECTIONS.settings,
    id: INSTITUTE_SETTINGS_DOC_ID,
    data: settingsPayload,
  });

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach((op) => {
        batch.set(
          doc(db, op.col, op.id),
          stripUndefined(op.data) as Record<string, unknown>,
          { merge: true }
        );
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_restore');
  }
}

/**
 * Checks each Firestore collection independently so local students or P&L entries
 * are never stranded even if courses/questions were already seeded from another device.
 */
export async function seedCloudIfEmpty(localData: AppData): Promise<boolean> {
  try {
    const [studentsSnap, coursesSnap, questionsSnap, incomeSnap, spendSnap] =
      await Promise.all([
        getDocs(query(collection(db, COLLECTIONS.students), limit(1))),
        getDocs(query(collection(db, COLLECTIONS.courses), limit(1))),
        getDocs(query(collection(db, COLLECTIONS.questions), limit(1))),
        getDocs(query(collection(db, COLLECTIONS.incomeEntries), limit(1))),
        getDocs(query(collection(db, COLLECTIONS.spendEntries), limit(1))),
      ]);

    const ops: Array<{ col: string; id: string; data: unknown }> = [];
    if (coursesSnap.empty && localData.courses.length > 0) {
      localData.courses.forEach((course) =>
        ops.push({ col: COLLECTIONS.courses, id: course.id, data: course })
      );
    }
    if (questionsSnap.empty && localData.questions.length > 0) {
      localData.questions.forEach((q) =>
        ops.push({ col: COLLECTIONS.questions, id: q.id, data: q })
      );
    }
    if (studentsSnap.empty && localData.students.length > 0) {
      localData.students.forEach((s) =>
        ops.push({ col: COLLECTIONS.students, id: s.id, data: s })
      );
    }
    if (incomeSnap.empty && localData.incomeEntries.length > 0) {
      localData.incomeEntries.forEach((entry) =>
        ops.push({ col: COLLECTIONS.incomeEntries, id: entry.id, data: entry })
      );
    }
    if (spendSnap.empty && localData.spendEntries.length > 0) {
      localData.spendEntries.forEach((entry) =>
        ops.push({ col: COLLECTIONS.spendEntries, id: entry.id, data: entry })
      );
    }

    if (coursesSnap.empty && studentsSnap.empty && questionsSnap.empty) {
      const settingsPayload: InstituteSettingsDoc = {
        certificateConfig: {
          ...localData.certificateConfig,
          customBackgroundDataUrl: undefined,
        },
        globalMandatoryExamLock: Boolean(localData.globalMandatoryExamLock),
        globalMandatoryExamLabel: localData.globalMandatoryExamLabel,
        globalMandatoryExamTriggeredAt: localData.globalMandatoryExamTriggeredAt,
      };
      ops.push({
        col: COLLECTIONS.settings,
        id: INSTITUTE_SETTINGS_DOC_ID,
        data: settingsPayload,
      });
    }

    if (ops.length === 0) return false;

    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      ops.slice(i, i + 400).forEach((op) => {
        batch.set(doc(db, op.col, op.id), stripUndefined(op.data));
      });
      await batch.commit();
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, COLLECTIONS.students);
  }
}

export interface LiveSubscriptionCallbacks {
  onStudents: (students: Student[]) => void;
  onCourses: (courses: Course[]) => void;
  onQuestions: (questions: ExamQuestion[]) => void;
  onCustomQuestions?: (questions: CustomQuestion[]) => void;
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
        const items = snapshot.docs.map((d) => ({
          ...(d.data() as Student),
          id: d.id,
        }));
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

  if (callbacks.onCustomQuestions) {
    unsubscribes.push(
      onSnapshot(
        query(collection(db, COLLECTIONS.customQuestions), limit(MAX_LIST_LIMIT)),
        (snapshot) => {
          const items = snapshot.docs
            .map((d) => d.data() as CustomQuestion)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          callbacks.onCustomQuestions?.(items);
        },
        (err) => handleErr(OperationType.LIST, COLLECTIONS.customQuestions, err)
      )
    );
  }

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
