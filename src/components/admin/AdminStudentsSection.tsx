import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Pencil,
  Trash2,
  X,
  Users,
  CheckCircle2,
  AlertCircle,
  Award,
  Ban,
  Plus,
  Upload,
  Eye,
  Download,
  User,
  BookOpen,
} from 'lucide-react';
import {
  computeSyllabusProgress,
  getCourseSyllabusModules,
  getEffectiveCourseForDisplay,
} from '../../data/adcaSyllabus';
import { AppData, CourseStatus, FeePayment, Student, StudentType } from '../../types';
import {
  BackupStats,
  buildCanonicalRegularPaymentFields,
  calculateCourseFeeSummary,
  calculateStudentPaymentSummary,
  canonicalPhone,
  downloadJsonBackup,
  formatINR,
  formatMonthKey,
  formatReadableDate,
  generateNextCertificateNo,
  getAdditionalPaidMonths,
  getAdmissionMonthKey,
  getDueMonths,
  getEffectivePaidUpToMonth,
  getLastCompletedMonthKey,
  getMonthKey,
  getMonthSequence,
  getShortGradeFromPoints,
  getTodayISO,
  isRegularStudentPaidForMonth,
  isStudentActiveInMonth,
  parseJsonBackup,
} from '../../utils/helpers';
import { CertificateRenderer, exportOfficialCertificate } from '../CertificateRenderer';

export interface StudentFormPayload {
  id?: string;
  name: string;
  phone: string;
  email: string;
  courseId: string;
  admissionDate: string;
  studentType: StudentType;
  totalCourseFee: number;
  admissionFee: number;
  admissionFeePaid: boolean;
  admissionFeePaidDate?: string;
  monthlyFee: number;
  paidMonths: string[];
  additionalPaidMonths?: string[];
  trackedMonths: string[];
  paidMonthDates?: Record<string, string>;
  paidUpTo?: string;
  paidUpToMonth?: string;
  syncOnlyCurrentMonthToPnL?: boolean;
  feeHistory: FeePayment[];
  courseStatus: CourseStatus;
  photoDataUrl?: string;
  certificateNo?: string;
  certificateDuration?: string;
  certificateGrade?: string;
  certificateIssuedYear?: string;
  completedSyllabusModules?: string[];
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const PICKER_YEARS = ['2024', '2025', '2026', '2027'];
const PAID_UP_TO_YEARS = ['2020', '2021', '2022', '2023', '2024', '2025', '2026', '2027'];

interface AdminStudentsSectionProps {
  data: AppData;
  onSaveStudent: (payload: StudentFormPayload) => void;
  onSetStudentStatus: (studentId: string, status: CourseStatus) => void;
  onDeleteStudent: (studentId: string) => void;
  onRestoreBackup: (restoredData: AppData, stats: BackupStats) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, description?: string) => void;
}

const STATUS_BADGE_CLASSES: Record<CourseStatus, string> = {
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Inactive: 'bg-red-50 text-red-700 border-red-200',
  Completed: 'bg-amber-50 text-amber-800 border-amber-200',
};

export const AdminStudentsSection: React.FC<AdminStudentsSectionProps> = ({
  data,
  onSaveStudent,
  onSetStudentStatus,
  onDeleteStudent,
  onRestoreBackup,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CourseStatus>('all');
  const [summaryMonthKey, setSummaryMonthKey] = useState<string>(() => getMonthKey(new Date()));

  // Add / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [email, setEmail] = useState('');
  const [courseId, setCourseId] = useState(data.courses[0]?.id || '');
  const [joiningDate, setJoiningDate] = useState(getTodayISO());
  const [studentType, setStudentType] = useState<StudentType>('Course');

  // Regular Student Unified Monthly / Advance Fee State
  const [admissionFeePaid, setAdmissionFeePaid] = useState(false);
  const [admissionFeePaidDate, setAdmissionFeePaidDate] = useState<string | undefined>(undefined);
  const [monthlyFee, setMonthlyFee] = useState('');
  const [paidMonths, setPaidMonths] = useState<string[]>([]);
  const [additionalPaidMonths, setAdditionalPaidMonths] = useState<string[]>([]);
  const [trackedMonths, setTrackedMonths] = useState<string[]>([]);
  const [paidMonthDates, setPaidMonthDates] = useState<Record<string, string>>({});
  const [pickerMonth, setPickerMonth] = useState<string>(
    String(new Date().getMonth() + 1).padStart(2, '0')
  );
  const [pickerYear, setPickerYear] = useState<string>(
    PICKER_YEARS.includes(String(new Date().getFullYear()))
      ? String(new Date().getFullYear())
      : '2026'
  );
  const [paidUpToMonthVal, setPaidUpToMonthVal] = useState<string>('');
  const [paidUpToYearVal, setPaidUpToYearVal] = useState<string>('');
  const [syncOnlyCurrentMonthToPnL, setSyncOnlyCurrentMonthToPnL] = useState<boolean>(true);

  // Course Student 100% Manual Fee & Payment History State
  const [totalCourseFee, setTotalCourseFee] = useState('');
  const [coursePayments, setCoursePayments] = useState<FeePayment[]>([]);
  const [manualPayDate, setManualPayDate] = useState(getTodayISO());
  const [manualPayNote, setManualPayNote] = useState('');
  const [manualPayAmount, setManualPayAmount] = useState('');

  const [status, setStatus] = useState<CourseStatus>('Active');

  // Certificate Fields (Optional — Auto-populated on Completed)
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [certificateNo, setCertificateNo] = useState('');
  const [certificateDuration, setCertificateDuration] = useState('');
  const [certificateGrade, setCertificateGrade] = useState('A+');
  const [certificateIssuedYear, setCertificateIssuedYear] = useState(String(new Date().getFullYear()));
  const [completedSyllabusModules, setCompletedSyllabusModules] = useState<string[]>([]);

  // Preview Certificate Modal & Delete Confirmation Modal
  const [previewStudent, setPreviewStudent] = useState<Student | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const approvedStudents = useMemo(
    () => data.students.filter((s) => s.approvalStatus === 'Approved'),
    [data.students]
  );

  const activeCount = useMemo(
    () => approvedStudents.filter((s) => s.courseStatus === 'Active').length,
    [approvedStudents]
  );

  const inactiveCount = useMemo(
    () => approvedStudents.filter((s) => s.courseStatus === 'Inactive').length,
    [approvedStudents]
  );

  const completedCount = useMemo(
    () => approvedStudents.filter((s) => s.courseStatus === 'Completed').length,
    [approvedStudents]
  );

  const summaryYearOptions = useMemo(() => {
    const years = new Set<string>(['2023', '2024', '2025', '2026', '2027']);
    const curY = summaryMonthKey.slice(0, 4);
    if (/^\d{4}$/.test(curY)) years.add(curY);
    approvedStudents.forEach((st) => {
      if (st.admissionDate && st.admissionDate.length >= 4) years.add(st.admissionDate.slice(0, 4));
      if (st.inactiveFromMonth && st.inactiveFromMonth.length >= 4) {
        years.add(st.inactiveFromMonth.slice(0, 4));
      }
    });
    return Array.from(years).sort();
  }, [approvedStudents, summaryMonthKey]);

  const activeFeeSummary = useMemo(() => {
    const activeInMonth = approvedStudents.filter((s) =>
      isStudentActiveInMonth(s, summaryMonthKey)
    );
    const lastCompletedMonth = getLastCompletedMonthKey();
    let totalMonthlyFees = 0;
    let totalPaid = 0;
    let totalDue = 0;

    activeInMonth.forEach((st) => {
      if (st.studentType === 'Regular') {
        const fee = Math.max(0, Number(st.monthlyFee) || 0);
        totalMonthlyFees += fee;
        if (isRegularStudentPaidForMonth(st, summaryMonthKey)) {
          totalPaid += fee;
        } else if (summaryMonthKey <= lastCompletedMonth) {
          // Exact completed-month rule: never count today's ongoing month as Due
          totalDue += fee;
        }
      } else {
        const cs = calculateCourseFeeSummary(st);
        const paidInMonth = cs.payments
          .filter(
            (p) =>
              p.paidDate &&
              (p.paidDate.startsWith(`${summaryMonthKey}-`) ||
                p.paidDate.slice(0, 7) === summaryMonthKey)
          )
          .reduce((sum, p) => sum + Math.max(0, Number(p.amountPaid) || 0), 0);
        totalPaid += paidInMonth;
      }
    });

    return {
      activeCount: activeInMonth.length,
      totalMonthlyFees,
      totalPaid,
      totalDue,
      isOngoingMonth: summaryMonthKey > lastCompletedMonth,
    };
  }, [approvedStudents, summaryMonthKey]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = canonicalPhone(q);
    return approvedStudents
      .filter((s) => {
        if (statusFilter !== 'all' && s.courseStatus !== statusFilter) return false;
        if (!q) return true;
        const c = data.courses.find((item) => item.id === s.courseId);
        return (
          s.name.toLowerCase().includes(q) ||
          (qDigits.length > 0 && canonicalPhone(s.phone).includes(qDigits)) ||
          s.phone.includes(q) ||
          (c?.name.toLowerCase().includes(q) ?? false) ||
          (c?.code.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        const aRank = a.courseStatus === 'Active' ? 0 : 1;
        const bRank = b.courseStatus === 'Active' ? 0 : 1;
        if (aRank !== bRank) return aRank - bRank;
        return a.name.localeCompare(b.name);
      });
  }, [approvedStudents, data.courses, search, statusFilter]);

  const activeFilteredStudents = useMemo(
    () => filteredStudents.filter((s) => s.courseStatus === 'Active'),
    [filteredStudents]
  );

  const archivedFilteredStudents = useMemo(
    () => filteredStudents.filter((s) => s.courseStatus !== 'Active'),
    [filteredStudents]
  );

  const formMonths = useMemo(() => {
    const currentKey = getMonthKey(new Date());
    const keys = new Set<string>([...trackedMonths, ...paidMonths]);
    return Array.from(keys)
      .filter((k) => /^\d{4}-\d{2}$/.test(k))
      .sort()
      .map((key) => ({
        key,
        label: formatMonthKey(key),
        isFuture: key > currentKey,
      }));
  }, [trackedMonths, paidMonths]);

  const selectedPaidUpToKey =
    paidUpToYearVal && paidUpToMonthVal ? `${paidUpToYearVal}-${paidUpToMonthVal}` : undefined;

  // Authoritative single source of truth inside the modal: never let stale paidMonths override selectedPaidUpToKey
  const effectiveFormPaidUpTo = selectedPaidUpToKey;

  const formDuePreview = useMemo(() => {
    const canonical = buildCanonicalRegularPaymentFields(
      joiningDate,
      effectiveFormPaidUpTo,
      additionalPaidMonths
    );
    const previewStudent: Student = {
      id: editingId || 'preview',
      rollId: 'preview',
      name: fullName || 'Student',
      phone: contactPhone || '0000000000',
      email: email || '',
      courseId,
      admissionDate: joiningDate,
      studentType: 'Regular',
      admissionFee: 0,
      totalCourseFee: 0,
      admissionFeePaid,
      monthlyFee: Math.max(0, Number(monthlyFee) || 0),
      paidMonths: canonical.paidMonths,
      additionalPaidMonths: canonical.additionalPaidMonths,
      paidUpTo: canonical.paidUpTo,
      paidUpToMonth: canonical.paidUpToMonth,
      approvalStatus: 'Approved',
      courseStatus: status,
      inactiveFromMonth:
        status === 'Inactive' ? getMonthKey(new Date()) : undefined,
      scheduledDays: [],
      attendance: [],
      feeStatus: 'Due',
      autoReminderEnabled: false,
      feeHistory: [],
      examPoints: 0,
      examHistory: [],
      mandatoryExamDue: false,
      notifications: [],
    };
    const dueKeys = getDueMonths(previewStudent);
    const feeVal = Math.max(0, Number(monthlyFee) || 0);
    return {
      paidCount: canonical.paidMonths.length,
      dueCount: dueKeys.length,
      dueLabels: dueKeys.map(formatMonthKey),
      dueAmount: dueKeys.length * feeVal,
      paidUpToLabel: effectiveFormPaidUpTo ? formatMonthKey(effectiveFormPaidUpTo) : undefined,
    };
  }, [
    editingId,
    fullName,
    contactPhone,
    email,
    courseId,
    joiningDate,
    admissionFeePaid,
    monthlyFee,
    additionalPaidMonths,
    effectiveFormPaidUpTo,
    status,
  ]);

  const courseFeePreview = useMemo(() => {
    const total = Math.max(0, Number(totalCourseFee) || 0);
    const paid = coursePayments.reduce((sum, p) => sum + Math.max(0, Number(p.amountPaid) || 0), 0);
    return { total, paid, due: total - paid };
  }, [totalCourseFee, coursePayments]);

  const openAddModal = () => {
    const firstCourse = data.courses[0];
    const today = getTodayISO();
    const nowMonthKey = getMonthKey(new Date());
    setEditingId(null);
    setFullName('');
    setContactPhone('');
    setEmail('');
    setCourseId(firstCourse?.id || '');
    setJoiningDate(today);
    setStudentType('Course');
    // Regular fee defaults
    setAdmissionFeePaid(false);
    setAdmissionFeePaidDate(undefined);
    setMonthlyFee('');
    setPaidMonths([]);
    setAdditionalPaidMonths([]);
    setTrackedMonths([nowMonthKey]);
    setPaidMonthDates({});
    setPickerMonth(String(new Date().getMonth() + 1).padStart(2, '0'));
    setPickerYear(
      PICKER_YEARS.includes(String(new Date().getFullYear()))
        ? String(new Date().getFullYear())
        : '2026'
    );
    setPaidUpToMonthVal('');
    setPaidUpToYearVal('');
    setSyncOnlyCurrentMonthToPnL(true);
    // Course fee defaults
    setTotalCourseFee('');
    setCoursePayments([]);
    setManualPayDate(today);
    setManualPayNote('');
    setManualPayAmount('');

    setStatus('Active');
    setPhotoDataUrl(undefined);
    setCertificateNo('');
    setCertificateDuration(firstCourse?.duration.toLowerCase() || '');
    setCertificateGrade('A+');
    setCertificateIssuedYear(String(new Date().getFullYear()));
    setCompletedSyllabusModules([]);
    setModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    const stCourse = data.courses.find((c) => c.id === student.courseId);
    const today = getTodayISO();
    const isRegular = student.studentType === 'Regular';
    const existingPaid = Array.isArray(student.paidMonths) ? [...student.paidMonths] : [];
    const existingTracked =
      Array.isArray(student.trackedMonths) && student.trackedMonths.length > 0
        ? Array.from(new Set([...student.trackedMonths, ...existingPaid])).sort()
        : getMonthSequence(student.admissionDate || today, existingPaid, 0).map((m) => m.key);

    setEditingId(student.id);
    setFullName(student.name);
    setContactPhone(student.phone);
    setEmail(student.email || '');
    setCourseId(student.courseId || data.courses[0]?.id || '');
    setJoiningDate(student.admissionDate || today);
    setStudentType(isRegular ? 'Regular' : 'Course');

    // Regular fee state
    const resolvedPaidUpTo = isRegular ? getEffectivePaidUpToMonth(student) : undefined;
    const resolvedAdditional = isRegular ? getAdditionalPaidMonths(student) : [];
    setAdmissionFeePaid(Boolean(student.admissionFeePaid));
    setAdmissionFeePaidDate(student.admissionFeePaidDate);
    setMonthlyFee(student.monthlyFee ? String(student.monthlyFee) : '');
    setPaidMonths(existingPaid);
    setAdditionalPaidMonths(resolvedAdditional);
    setTrackedMonths(
      Array.from(new Set([...existingTracked, ...resolvedAdditional])).sort()
    );
    setPaidMonthDates(student.paidMonthDates ? { ...student.paidMonthDates } : {});
    setPickerMonth(String(new Date().getMonth() + 1).padStart(2, '0'));
    setPickerYear(
      PICKER_YEARS.includes(String(new Date().getFullYear()))
        ? String(new Date().getFullYear())
        : '2026'
    );
    if (resolvedPaidUpTo && /^\d{4}-\d{2}$/.test(resolvedPaidUpTo)) {
      const [y, m] = resolvedPaidUpTo.split('-');
      setPaidUpToYearVal(y);
      setPaidUpToMonthVal(m);
    } else {
      setPaidUpToYearVal('');
      setPaidUpToMonthVal('');
    }
    setSyncOnlyCurrentMonthToPnL(student.syncOnlyCurrentMonthToPnL !== false);

    // Course fee state
    const resolvedTotal = Number(student.totalCourseFee ?? student.admissionFee) || 0;
    setTotalCourseFee(resolvedTotal > 0 ? String(resolvedTotal) : '');
    setCoursePayments(Array.isArray(student.feeHistory) ? [...student.feeHistory] : []);
    setManualPayDate(today);
    setManualPayNote('');
    setManualPayAmount('');

    setStatus(student.courseStatus);
    setPhotoDataUrl(student.photoDataUrl);
    setCertificateNo(student.certificateNo || '');
    setCertificateDuration(
      student.certificateDuration || stCourse?.duration.toLowerCase() || ''
    );
    setCertificateGrade(student.certificateGrade || getShortGradeFromPoints(student.examPoints));
    setCertificateIssuedYear(
      student.certificateIssuedYear ||
        (student.completionDate ? student.completionDate.slice(0, 4) : String(new Date().getFullYear()))
    );
    setCompletedSyllabusModules(
      Array.isArray(student.completedSyllabusModules)
        ? [...student.completedSyllabusModules]
        : []
    );
    setModalOpen(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onNotify('warning', 'Photo Too Large', 'Please choose an image smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) return;
      // Resize passport photo cleanly to 320x400 JPEG so LocalStorage stays lightweight
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const targetW = 320;
        const targetH = 400;
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setPhotoDataUrl(rawUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        const imgAspect = img.width / img.height;
        const boxAspect = targetW / targetH;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (imgAspect > boxAspect) {
          sw = img.height * boxAspect;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / boxAspect;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.85));
        onNotify('success', 'Student Photo Ready', 'Passport photo attached for certificate generation.');
      };
      img.onerror = () => setPhotoDataUrl(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleStatusChangeInModal = (nextStatus: CourseStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'Completed' && !certificateNo.trim()) {
      const nextNo = generateNextCertificateNo(data.students);
      setCertificateNo(nextNo);
    }
    if (nextStatus === 'Completed' && !certificateDuration.trim()) {
      const c = data.courses.find((item) => item.id === courseId);
      setCertificateDuration(c?.duration.toLowerCase() || '12 months');
    }
    if (nextStatus === 'Completed' && !certificateIssuedYear.trim()) {
      setCertificateIssuedYear(String(new Date().getFullYear()));
    }
  };

  const handleQuickDownload = async (student: Student, format: 'jpg' | 'pdf') => {
    setDownloadingId(`${student.id}-${format}`);
    try {
      const course = data.courses.find((c) => c.id === student.courseId);
      const file = await exportOfficialCertificate(student, course, data.certificateConfig, format);
      onNotify('success', 'Certificate Downloaded (300 DPI JPG)', file);
    } catch {
      onNotify('error', 'Download Failed', 'Try opening Preview Certificate and clicking Print / Save PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  const togglePaidMonth = (key: string) => {
    const joinMonth = getAdmissionMonthKey(joiningDate);
    const inPaidUpToRange = Boolean(
      effectiveFormPaidUpTo && key <= effectiveFormPaidUpTo && key >= joinMonth
    );
    const isCurrentlyChecked =
      additionalPaidMonths.includes(key) || inPaidUpToRange;

    if (isCurrentlyChecked) {
      setAdditionalPaidMonths((prev) => prev.filter((k) => k !== key));
      setPaidMonths((prev) => prev.filter((k) => k !== key));
      setPaidMonthDates((d) => {
        const next = { ...d };
        delete next[key];
        return next;
      });
      if (effectiveFormPaidUpTo === key) {
        // Stepping back Paid Up To cleanly by 1 month (or clearing if at/before joinMonth)
        if (key > joinMonth) {
          const [yStr, mStr] = key.split('-');
          let y = parseInt(yStr, 10);
          let m = parseInt(mStr, 10) - 1;
          if (m < 1) {
            m = 12;
            y -= 1;
          }
          setPaidUpToYearVal(String(y));
          setPaidUpToMonthVal(String(m).padStart(2, '0'));
        } else {
          setPaidUpToYearVal('');
          setPaidUpToMonthVal('');
        }
      }
      return;
    }

    // Ticking a month marks it paid cleanly in additionalPaidMonths (or extends paidUpTo if no dropdown was chosen)
    if (!effectiveFormPaidUpTo) {
      setPaidUpToYearVal(key.slice(0, 4));
      setPaidUpToMonthVal(key.slice(5, 7));
      setAdditionalPaidMonths((prev) => prev.filter((k) => k !== key));
    } else if (key > effectiveFormPaidUpTo) {
      setAdditionalPaidMonths((prev) => Array.from(new Set([...prev, key])).sort());
    }
    setPaidMonths((prev) => Array.from(new Set([...prev, key])).sort());
    setPaidMonthDates((d) => ({ ...d, [key]: d[key] || getTodayISO() }));
  };

  const handleAddTrackedMonth = () => {
    const newKey = `${pickerYear}-${pickerMonth}`;
    if (trackedMonths.includes(newKey) || paidMonths.includes(newKey)) {
      onNotify('info', 'Month Already Added', `${formatMonthKey(newKey)} is already in the list.`);
      return;
    }
    setTrackedMonths((prev) => Array.from(new Set([...prev, newKey])).sort());
  };

  const handleRemoveTrackedMonth = (key: string) => {
    setTrackedMonths((prev) => prev.filter((k) => k !== key));
    setPaidMonths((prev) => prev.filter((k) => k !== key));
    setAdditionalPaidMonths((prev) => prev.filter((k) => k !== key));
    setPaidMonthDates((d) => {
      const next = { ...d };
      delete next[key];
      return next;
    });
  };

  const handleAddManualCoursePayment = () => {
    const amount = Math.max(0, Number(manualPayAmount) || 0);
    const note = manualPayNote.trim();
    if (!manualPayDate || amount <= 0) {
      onNotify(
        'warning',
        'Enter Payment Details',
        'Please pick a date and enter an Amount Paid (₹) greater than 0.'
      );
      return;
    }
    const label = note || 'Course Payment';
    const newPayment: FeePayment = {
      id: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      receiptNo: `JIT-${Date.now().toString().slice(-5)}`,
      monthLabel: label,
      amountPaid: amount,
      paidDate: manualPayDate,
      paymentMode: 'Cash',
      remarks: label,
    };
    setCoursePayments((prev) => [newPayment, ...prev].sort((a, b) => b.paidDate.localeCompare(a.paidDate)));
    setManualPayNote('');
    setManualPayAmount('');
  };

  const handleRemoveCoursePayment = (paymentId: string) => {
    setCoursePayments((prev) => prev.filter((p) => p.id !== paymentId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = fullName.trim();
    const cleanedPhone = canonicalPhone(contactPhone);
    const cleanedEmail = email.trim().toLowerCase();
    const numericTotalCourseFee = Math.max(0, Number(totalCourseFee) || 0);
    const numericFee = Math.max(0, Number(monthlyFee) || 0);

    if (!cleanedName || cleanedPhone.length < 10 || !courseId || !joiningDate) {
      onNotify(
        'warning',
        'Complete Required Fields',
        'Please enter Full Name, 10-digit Contact Number, Course Name, and Date of Joining.'
      );
      return;
    }

    if (cleanedEmail && !cleanedEmail.includes('@')) {
      onNotify('warning', 'Invalid Email Format', 'Enter a valid Email ID or leave it blank.');
      return;
    }

    // Prevent duplicate phone numbers on different students
    const duplicate = data.students.find(
      (s) => s.id !== editingId && canonicalPhone(s.phone) === cleanedPhone
    );
    if (duplicate) {
      onNotify(
        'error',
        'Contact Number Already Exists',
        `This Contact Number is already registered to ${duplicate.name}.`
      );
      return;
    }

    const selectedCourse = data.courses.find((c) => c.id === courseId);
    const resolvedCertNo =
      status === 'Completed'
        ? certificateNo.trim() || generateNextCertificateNo(data.students)
        : certificateNo.trim() || undefined;

    const canonicalRegular =
      studentType === 'Regular'
        ? buildCanonicalRegularPaymentFields(
            joiningDate,
            effectiveFormPaidUpTo,
            additionalPaidMonths
          )
        : null;

    onSaveStudent({
      id: editingId || undefined,
      name: cleanedName,
      phone: cleanedPhone,
      email: cleanedEmail,
      courseId,
      admissionDate: joiningDate,
      studentType,
      totalCourseFee: studentType === 'Course' ? numericTotalCourseFee : 0,
      admissionFee: studentType === 'Course' ? numericTotalCourseFee : numericFee,
      admissionFeePaid: studentType === 'Regular' ? admissionFeePaid : false,
      admissionFeePaidDate:
        studentType === 'Regular' && admissionFeePaid
          ? admissionFeePaidDate || joiningDate || getTodayISO()
          : undefined,
      monthlyFee: studentType === 'Regular' ? numericFee : 0,
      paidMonths: canonicalRegular ? canonicalRegular.paidMonths : [],
      additionalPaidMonths: canonicalRegular ? canonicalRegular.additionalPaidMonths : [],
      trackedMonths:
        studentType === 'Regular'
          ? Array.from(
              new Set([
                ...trackedMonths,
                ...(canonicalRegular ? canonicalRegular.additionalPaidMonths : []),
              ])
            ).sort()
          : [],
      paidMonthDates: studentType === 'Regular' ? paidMonthDates : {},
      paidUpTo: canonicalRegular ? canonicalRegular.paidUpTo : undefined,
      paidUpToMonth: canonicalRegular ? canonicalRegular.paidUpToMonth : undefined,
      syncOnlyCurrentMonthToPnL:
        studentType === 'Regular' ? syncOnlyCurrentMonthToPnL : true,
      feeHistory: studentType === 'Course' ? coursePayments : [],
      courseStatus: status,
      photoDataUrl,
      certificateNo: resolvedCertNo,
      certificateDuration:
        certificateDuration.trim() || selectedCourse?.duration.toLowerCase() || undefined,
      certificateGrade: certificateGrade.trim() || 'A+',
      certificateIssuedYear: certificateIssuedYear.trim() || String(new Date().getFullYear()),
      completedSyllabusModules,
    });

    setModalOpen(false);
  };

  const getCourseLabel = (cId: string) => {
    const c = data.courses.find((item) => item.id === cId);
    return c ? `${c.code} — ${c.name}` : '—';
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Students</span>
            <Users className="w-4 h-4 text-[#1E3A8A]" />
          </div>
          <p className="font-mono-num text-2xl font-bold text-[#0F172A] mt-1.5">
            {approvedStudents.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Active</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-mono-num text-2xl font-bold text-emerald-700 mt-1.5">{activeCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Inactive</span>
            <Ban className="w-4 h-4 text-red-600" />
          </div>
          <p className="font-mono-num text-2xl font-bold text-red-700 mt-1.5">{inactiveCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Completed</span>
            <Award className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono-num text-2xl font-bold text-amber-700 mt-1.5">
            {completedCount}
          </p>
        </div>
      </div>

      {/* Students Details Panel */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 sm:px-6 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">Students Details</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Add, edit, mark monthly paid fees, and control Active / Inactive / Completed access.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const filename = downloadJsonBackup(data);
                  onNotify(
                    'success',
                    'Safety Backup Downloaded',
                    `Saved ${data.students.length} students & P&L records to ${filename}.`
                  );
                }}
                title="Download full JSON backup of all students and Profit & Loss records"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Backup JSON
              </button>
              <label
                title="Restore students and Profit & Loss records from a JSON backup file"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs sm:text-sm font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Restore JSON
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      try {
                        const text = typeof reader.result === 'string' ? reader.result : '';
                        const { data: restored, stats } = parseJsonBackup(text, data);
                        onRestoreBackup(restored, stats);
                      } catch (err) {
                        onNotify(
                          'error',
                          'Restore Failed',
                          err instanceof Error ? err.message : 'Please select a valid JIT JSON backup file.'
                        );
                      }
                    };
                    reader.readAsText(file);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4" />
                Add Student
              </button>
            </div>
          </div>

          {approvedStudents.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name or contact number..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                {(['all', 'Active', 'Inactive', 'Completed'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      statusFilter === tab
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {approvedStudents.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#1E3A8A] flex items-center justify-center mx-auto mb-3.5">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              No students added yet
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Click &quot;Add Student&quot; to create a record, or approve incoming requests in New Admission Approvals.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Add First Student
            </button>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No students match your search or status filter.
          </div>
        ) : (
          <>
            {/* Top Monthly Active Students & Fees Summary Strip */}
            <div className="px-5 py-3.5 sm:px-6 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium">Active Students:</span>
                  <span className="font-mono-num font-bold text-[#0F172A] px-2 py-0.5 rounded-md bg-white border border-slate-200">
                    {activeFeeSummary.activeCount}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium">Total Monthly Fees:</span>
                  <span className="font-mono-num font-bold text-[#1E3A8A]">
                    {formatINR(activeFeeSummary.totalMonthlyFees)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium">Total Paid:</span>
                  <span className="font-mono-num font-bold text-emerald-700">
                    {formatINR(activeFeeSummary.totalPaid)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium">Total Due / Pending:</span>
                  <span
                    className={`font-mono-num font-bold ${
                      activeFeeSummary.totalDue > 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatINR(activeFeeSummary.totalDue)}
                  </span>
                  {activeFeeSummary.isOngoingMonth && (
                    <span className="text-[11px] font-medium text-slate-500">
                      (ongoing month not due yet)
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                  Month:
                </span>
                <select
                  aria-label="Summary month"
                  value={summaryMonthKey.slice(5, 7)}
                  onChange={(e) =>
                    setSummaryMonthKey(`${summaryMonthKey.slice(0, 4)}-${e.target.value}`)
                  }
                  className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800"
                >
                  {MONTH_NAMES.map((mName, idx) => (
                    <option key={mName} value={String(idx + 1).padStart(2, '0')}>
                      {mName}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Summary year"
                  value={summaryMonthKey.slice(0, 4)}
                  onChange={(e) =>
                    setSummaryMonthKey(`${e.target.value}-${summaryMonthKey.slice(5, 7)}`)
                  }
                  className="px-2.5 py-1.5 text-xs font-mono-num font-semibold bg-white border border-slate-300 rounded-lg text-slate-800"
                >
                  {summaryYearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="xl:hidden divide-y divide-slate-100">
              {filteredStudents.map((st, idx) => {
                const showArchivedDivider =
                  statusFilter === 'all' &&
                  st.courseStatus !== 'Active' &&
                  (idx === 0 || filteredStudents[idx - 1].courseStatus === 'Active') &&
                  activeFilteredStudents.length > 0;
                const c = data.courses.find((item) => item.id === st.courseId);
                const summary = calculateStudentPaymentSummary(st);
                return (
                  <React.Fragment key={st.id}>
                    {showArchivedDivider && (
                      <div className="px-4 py-2.5 bg-slate-100/90 border-y border-slate-200 flex items-center justify-between text-xs font-bold text-slate-600 uppercase tracking-wide">
                        <span>Inactive / Completed Students</span>
                        <span className="font-mono-num text-slate-500">
                          {archivedFilteredStudents.length}
                        </span>
                      </div>
                    )}
                    <div
                      className={`p-4 sm:p-5 space-y-3 ${
                        st.courseStatus !== 'Active' ? 'bg-slate-50/60' : ''
                      }`}
                    >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display font-bold text-[#0F172A]">{st.name}</p>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${
                              st.studentType === 'Regular'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : 'bg-blue-50 text-[#1E3A8A] border-blue-200'
                            }`}
                          >
                            {st.studentType || 'Course'}
                          </span>
                        </div>
                        <p className="font-mono-num text-xs text-slate-500 mt-0.5">
                          {st.phone} · Joined {formatReadableDate(st.admissionDate)}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          STATUS_BADGE_CLASSES[st.courseStatus]
                        }`}
                      >
                        {st.courseStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-slate-50 rounded-xl p-3">
                      <div>
                        <span className="text-slate-400 block">Course</span>
                        <span className="font-semibold text-slate-800">
                          {c ? `${c.code} — ${c.name}` : '—'}
                        </span>
                        {st.email && <span className="block text-slate-500 truncate mt-0.5">{st.email}</span>}
                      </div>
                      <div>
                        {st.studentType === 'Course' ? (
                          (() => {
                            const cs = calculateCourseFeeSummary(st);
                            return (
                              <>
                                <span className="text-slate-400 block">Course Fee &amp; Balance</span>
                                <span className="font-mono-num font-bold text-[#1E3A8A]">
                                  {formatINR(cs.totalCourseFee)} total
                                </span>
                                <span className="block mt-0.5">
                                  <span className="text-emerald-700 font-semibold">
                                    Paid {formatINR(cs.totalPaid)}
                                  </span>
                                  {' · '}
                                  <span
                                    className={`font-semibold ${
                                      cs.dueBalance > 0 ? 'text-red-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    Due {formatINR(Math.max(0, cs.dueBalance))}
                                  </span>
                                </span>
                              </>
                            );
                          })()
                        ) : (
                          <>
                            <span className="text-slate-400 block">Monthly / Advance Fee</span>
                            <span className="font-mono-num font-bold text-[#1E3A8A]">
                              {formatINR(st.monthlyFee)}/mo
                              {st.admissionFeePaid && (
                                <span className="ml-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                                  Adv Paid
                                </span>
                              )}
                            </span>
                            <span className="block mt-0.5">
                              {summary.paidUpToLabel ? (
                                <>
                                  <span className="text-emerald-700 font-semibold">
                                    Paid up to: {summary.paidUpToLabel}
                                  </span>
                                  {' · '}
                                  <span
                                    className={`font-semibold ${
                                      summary.dueCount > 0 ? 'text-red-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {summary.dueCount} Due
                                    {summary.dueCount > 0
                                      ? ` (${summary.dueMonthLabels.slice(0, 2).join(', ')})`
                                      : ''}
                                  </span>
                                </>
                              ) : summary.paidMonthLabels.length === 0 ? (
                                <>
                                  <span className="text-slate-600 font-semibold">
                                    No payments yet
                                  </span>
                                  {' · '}
                                  {summary.dueCount > 0 ? (
                                    <span className="text-red-700 font-semibold">
                                      {summary.dueCount} Due ({summary.dueMonthLabels.slice(0, 2).join(', ')})
                                    </span>
                                  ) : (
                                    <span className="text-slate-500 font-medium">
                                      Joined {formatMonthKey(getAdmissionMonthKey(st.admissionDate))}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <>
                                  <span className="text-emerald-700 font-semibold">
                                    {summary.paidMonthLabels.length} Paid
                                  </span>
                                  {' · '}
                                  <span
                                    className={`font-semibold ${
                                      summary.dueCount > 0 ? 'text-red-700' : 'text-slate-500'
                                    }`}
                                  >
                                    {summary.dueCount} Due
                                  </span>
                                </>
                              )}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <select
                        aria-label={`Change status for ${st.name}`}
                        value={st.courseStatus}
                        onChange={(e) => onSetStudentStatus(st.id, e.target.value as CourseStatus)}
                        className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
                      >
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                        <option value="Completed">Completed</option>
                      </select>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {st.courseStatus === 'Completed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewStudent(st)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Preview Cert
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickDownload(st, 'jpg')}
                              disabled={downloadingId === `${st.id}-jpg`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-60"
                            >
                              <Download className="w-3.5 h-3.5" />
                              JPG
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(st)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(st)}
                          aria-label={`Delete ${st.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                    {st.courseStatus === 'Inactive' && st.inactiveFromMonth && (
                      <p className="text-[11px] font-mono-num font-semibold text-red-700 pt-1">
                        Inactive from {formatMonthKey(st.inactiveFromMonth)}
                      </p>
                    )}
                    {st.courseStatus === 'Completed' && st.certificateNo && (
                      <p className="text-[11px] font-mono-num font-semibold text-amber-800 pt-1">
                        Certificate No: {st.certificateNo}
                      </p>
                    )}
                  </div>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Wide Desktop Table */}
            <div className="hidden xl:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5">Student Name</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4">Joining Date</th>
                    <th className="py-3 px-4 text-right">Fee Amount</th>
                    <th className="py-3 px-4">Paid / Due Summary</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredStudents.map((st, idx) => {
                    const showArchivedDivider =
                      statusFilter === 'all' &&
                      st.courseStatus !== 'Active' &&
                      (idx === 0 || filteredStudents[idx - 1].courseStatus === 'Active') &&
                      activeFilteredStudents.length > 0;
                    const summary = calculateStudentPaymentSummary(st);
                    return (
                      <React.Fragment key={st.id}>
                        {showArchivedDivider && (
                          <tr className="bg-slate-100/90 border-y border-slate-200">
                            <td
                              colSpan={8}
                              className="py-2.5 px-5 text-xs font-bold text-slate-600 uppercase tracking-wide"
                            >
                              <div className="flex items-center justify-between">
                                <span>Inactive / Completed Students</span>
                                <span className="font-mono-num text-slate-500">
                                  {archivedFilteredStudents.length}
                                </span>
                              </div>
                            </td>
                          </tr>
                        )}
                        <tr
                          className={`hover:bg-slate-50/70 ${
                            st.courseStatus !== 'Active' ? 'bg-slate-50/50' : ''
                          }`}
                        >
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-[#0F172A]">{st.name}</p>
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                st.studentType === 'Regular'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-blue-50 text-[#1E3A8A] border-blue-200'
                              }`}
                            >
                              {st.studentType || 'Course'}
                            </span>
                          </div>
                          {st.email && (
                            <p className="text-xs text-slate-500 truncate max-w-[180px]">
                              {st.email}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono-num text-slate-800 whitespace-nowrap">
                          {st.phone}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700 max-w-[190px]">
                          <p className="truncate" title={getCourseLabel(st.courseId)}>
                            {data.courses.find((c) => c.id === st.courseId)?.code || '—'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                          {formatReadableDate(st.admissionDate)}
                        </td>
                        {st.studentType === 'Course' ? (
                          (() => {
                            const cs = calculateCourseFeeSummary(st);
                            return (
                              <>
                                <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#1E3A8A] whitespace-nowrap">
                                  {formatINR(cs.totalCourseFee)}
                                  <span className="block text-[10px] font-medium text-slate-400">
                                    Course Total
                                  </span>
                                </td>
                                <td className="py-3.5 px-4">
                                  <div className="text-xs font-semibold font-mono-num">
                                    <span className="text-emerald-700">
                                      Paid {formatINR(cs.totalPaid)}
                                    </span>
                                    <span className="text-slate-300 mx-1.5">·</span>
                                    <span
                                      className={
                                        cs.dueBalance > 0 ? 'text-red-700' : 'text-emerald-700'
                                      }
                                    >
                                      Due {formatINR(Math.max(0, cs.dueBalance))}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500">
                                    {cs.payments.length}{' '}
                                    {cs.payments.length === 1 ? 'payment' : 'payments'}
                                  </p>
                                </td>
                              </>
                            );
                          })()
                        ) : (
                          <>
                            <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#1E3A8A] whitespace-nowrap">
                              {formatINR(st.monthlyFee)}
                              <span className="block text-[10px] font-medium text-slate-400">
                                {st.admissionFeePaid ? 'Monthly (Adv Paid)' : 'Monthly / Adv'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              {summary.paidUpToLabel ? (
                                <>
                                  <div className="text-xs font-semibold">
                                    <span className="text-emerald-700">
                                      Paid up to: {summary.paidUpToLabel}
                                    </span>
                                    <span className="text-slate-300 mx-1.5">·</span>
                                    <span
                                      className={
                                        summary.dueCount > 0 ? 'text-red-700' : 'text-emerald-700'
                                      }
                                    >
                                      {summary.dueCount} Due
                                    </span>
                                  </div>
                                  {summary.dueCount > 0 && (
                                    <p className="text-[11px] text-red-600 truncate max-w-[190px]">
                                      {summary.dueMonthLabels.join(', ')}
                                    </p>
                                  )}
                                </>
                              ) : summary.paidMonthLabels.length === 0 ? (
                                <>
                                  <div className="text-xs font-semibold">
                                    <span className="text-slate-600">No payments yet</span>
                                    <span className="text-slate-300 mx-1.5">·</span>
                                    {summary.dueCount > 0 ? (
                                      <span className="text-red-700">{summary.dueCount} Due</span>
                                    ) : (
                                      <span className="text-slate-500 font-medium">
                                        Joined {formatMonthKey(getAdmissionMonthKey(st.admissionDate))}
                                      </span>
                                    )}
                                  </div>
                                  {summary.dueCount > 0 && (
                                    <p className="text-[11px] text-red-600 truncate max-w-[160px]">
                                      {summary.dueMonthLabels.join(', ')}
                                    </p>
                                  )}
                                </>
                              ) : (
                                <>
                                  <div className="text-xs font-semibold">
                                    <span className="text-emerald-700">
                                      {summary.paidMonthLabels.length} Paid
                                    </span>
                                    <span className="text-slate-300 mx-1.5">·</span>
                                    <span
                                      className={
                                        summary.dueCount > 0 ? 'text-red-700' : 'text-slate-500'
                                      }
                                    >
                                      {summary.dueCount} Due
                                    </span>
                                  </div>
                                  {summary.dueCount > 0 && (
                                    <p className="text-[11px] text-red-600 truncate max-w-[160px]">
                                      {summary.dueMonthLabels.join(', ')}
                                    </p>
                                  )}
                                </>
                              )}
                            </td>
                          </>
                        )}
                        <td className="py-3.5 px-4">
                          <select
                            aria-label={`Change status for ${st.name}`}
                            value={st.courseStatus}
                            onChange={(e) =>
                              onSetStudentStatus(st.id, e.target.value as CourseStatus)
                            }
                            className={`px-2.5 py-1 text-xs font-semibold rounded-full border cursor-pointer ${
                              STATUS_BADGE_CLASSES[st.courseStatus]
                            }`}
                          >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Completed">Completed</option>
                          </select>
                          {st.courseStatus === 'Inactive' && st.inactiveFromMonth && (
                            <p className="text-[11px] font-mono-num font-semibold text-red-700 mt-1 whitespace-nowrap">
                              From {formatMonthKey(st.inactiveFromMonth)}
                            </p>
                          )}
                          {st.courseStatus === 'Completed' && st.certificateNo && (
                            <p className="text-[11px] font-mono-num font-bold text-amber-800 mt-1 whitespace-nowrap">
                              {st.certificateNo}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {st.courseStatus === 'Completed' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewStudent(st)}
                                  title="Preview Certificate"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Preview
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleQuickDownload(st, 'jpg')}
                                  disabled={downloadingId === `${st.id}-jpg`}
                                  title="Download Certificate (300 DPI JPG)"
                                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-60"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  JPG
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(st)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(st)}
                              aria-label={`Delete ${st.name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* ADD / EDIT STUDENT MODAL (Exact Requested Field Order) */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display font-bold text-base">
                  {editingId ? 'Edit Student Details' : 'Add New Student'}
                </h3>
                <p className="text-xs text-slate-300">
                  Contact Number is used directly for passwordless Student Login.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close student form"
                className="p-1 text-slate-300 hover:text-white rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
              {/* 1. Full Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  1. Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter student full name"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {/* 2. Contact Number & 3. Email ID (Optional) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    2. Contact Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    3. Email ID <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@email.com"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* 4. Student Type (Course | Regular) & Course Name */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Student Type (P&amp;L Category) <span className="text-red-600">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                    {(['Course', 'Regular'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setStudentType(t)}
                        className={`py-1.5 px-2 text-xs font-bold rounded-md transition-colors ${
                          studentType === t
                            ? 'bg-[#1E3A8A] text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-7">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    4. Course Name <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={courseId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const prevCourse = data.courses.find((c) => c.id === courseId);
                      const nextCourse = data.courses.find((c) => c.id === nextId);
                      setCourseId(nextId);
                      if (
                        nextCourse &&
                        (!certificateDuration.trim() ||
                          certificateDuration.trim().toLowerCase() ===
                            (prevCourse?.duration || '').trim().toLowerCase())
                      ) {
                        setCertificateDuration(nextCourse.duration.toLowerCase());
                      }
                    }}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {data.courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name} ({c.duration})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 5. Date of Joining + Separate Dedicated Fee Section by Student Type */}
              {studentType === 'Regular' ? (
                <div className="space-y-4">
                  {/* Regular: Date of Joining + ONE unified Monthly / Advance Fee (₹) field */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        5. Date of Joining <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={joiningDate}
                        onChange={(e) => setJoiningDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        6. Monthly / Advance Fee (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        value={monthlyFee}
                        onChange={(e) => setMonthlyFee(e.target.value)}
                        placeholder="e.g. 500"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                      />
                    </div>
                  </div>

                  {/* Advance Paid at Admission Checkbox */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-indigo-50/60 border border-indigo-200">
                    <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={admissionFeePaid}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setAdmissionFeePaid(checked);
                          if (checked && !admissionFeePaidDate) {
                            setAdmissionFeePaidDate(joiningDate || getTodayISO());
                          }
                        }}
                        className="w-4 h-4 accent-emerald-600 rounded"
                      />
                      <span>Advance Paid at Admission</span>
                    </label>
                    <span className="text-[11px] font-medium text-indigo-800">
                      Badge only — income follows <strong>Fees Paid Up To</strong> &amp; ticked paid months
                    </span>
                  </div>

                  {/* Fees Paid Up To (Last Paid Month) — Auto-Marks All Prior Months as Paid */}
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-emerald-950">
                        Fees Paid Up To (Last Paid Month)
                      </label>
                      {selectedPaidUpToKey && (
                        <button
                          type="button"
                          onClick={() => {
                            setPaidUpToMonthVal('');
                            setPaidUpToYearVal('');
                            setPaidMonths([]);
                            setAdditionalPaidMonths([]);
                          }}
                          className="text-[11px] font-semibold text-red-600 hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Fees paid up to month"
                        value={paidUpToMonthVal}
                        onChange={(e) => {
                          const nextM = e.target.value;
                          setPaidUpToMonthVal(nextM);
                          const nextY = nextM && !paidUpToYearVal
                            ? String(new Date().getFullYear())
                            : paidUpToYearVal;
                          if (nextM && !paidUpToYearVal) {
                            setPaidUpToYearVal(nextY);
                          }
                          if (nextM && nextY) {
                            const nextKey = `${nextY}-${nextM}`;
                            setAdditionalPaidMonths((prev) => prev.filter((k) => k > nextKey));
                          } else {
                            setPaidMonths([]);
                            setAdditionalPaidMonths([]);
                          }
                        }}
                        className="px-3 py-2 text-xs font-semibold border border-emerald-300 rounded-lg bg-white text-slate-800"
                      >
                        <option value="">-- Select Month --</option>
                        {MONTH_NAMES.map((name, idx) => (
                          <option key={name} value={String(idx + 1).padStart(2, '0')}>
                            {name}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Fees paid up to year"
                        value={paidUpToYearVal}
                        onChange={(e) => {
                          const nextY = e.target.value;
                          setPaidUpToYearVal(nextY);
                          if (nextY && paidUpToMonthVal) {
                            const nextKey = `${nextY}-${paidUpToMonthVal}`;
                            setAdditionalPaidMonths((prev) => prev.filter((k) => k > nextKey));
                          }
                        }}
                        className="px-3 py-2 text-xs font-mono-num font-semibold border border-emerald-300 rounded-lg bg-white text-slate-800"
                      >
                        <option value="">-- Year --</option>
                        {PAID_UP_TO_YEARS.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[11px] text-emerald-900">
                      Every month from <strong>Date of Joining</strong> through the selected <strong>Last Paid Month</strong> auto-marks as Paid. Dues count strictly up to <strong>{formatMonthKey(getLastCompletedMonthKey())}</strong> (the ongoing month is never counted as due).
                    </p>
                    {effectiveFormPaidUpTo && (
                      <p className="text-[11px] font-medium text-emerald-800">
                        All months from <strong>{formatMonthKey(getAdmissionMonthKey(joiningDate))}</strong> through{' '}
                        <strong>{formatMonthKey(effectiveFormPaidUpTo)}</strong> auto-mark as Paid.
                        {' '}
                        {formDuePreview.dueCount > 0 ? (
                          <span className="text-red-700 font-semibold">
                            {formDuePreview.dueCount} Due ({formDuePreview.dueLabels.join(', ')}).
                          </span>
                        ) : (
                          <span className="font-semibold">0 Due · Up to Date!</span>
                        )}
                      </p>
                    )}
                  </div>

                  {/* Payment History / Paid Months with Manual Month & Year Selector */}
                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-700">
                        7. Additional / New Paid Months
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Tick to mark Paid · × to remove chip
                      </span>
                    </div>

                    {/* Manual Month & Year Picker + Add Month Button */}
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Select month"
                        value={pickerMonth}
                        onChange={(e) => setPickerMonth(e.target.value)}
                        className="flex-1 min-w-[130px] px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                      >
                        {MONTH_NAMES.map((name, idx) => (
                          <option key={name} value={String(idx + 1).padStart(2, '0')}>
                            {name}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Select year"
                        value={pickerYear}
                        onChange={(e) => setPickerYear(e.target.value)}
                        className="w-24 px-3 py-2 text-xs font-mono-num font-semibold border border-slate-300 rounded-lg bg-white"
                      >
                        {PICKER_YEARS.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddTrackedMonth}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Month
                      </button>
                    </div>

                    {/* Removable Month Chips */}
                    {formMonths.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl px-3.5 py-3 text-center">
                        No months added yet. Choose a Month &amp; Year above and click &quot;+ Add Month&quot;.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                        {formMonths.map((m) => {
                          const checked =
                            additionalPaidMonths.includes(m.key) ||
                            Boolean(
                              effectiveFormPaidUpTo &&
                                m.key >= getAdmissionMonthKey(joiningDate) &&
                                m.key <= effectiveFormPaidUpTo
                            );
                          return (
                            <div
                              key={m.key}
                              className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                checked
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <label className="flex items-center gap-1.5 min-w-0 cursor-pointer flex-1">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => togglePaidMonth(m.key)}
                                  className="w-3.5 h-3.5 accent-emerald-600 rounded shrink-0"
                                />
                                <span className="truncate">{m.label}</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => handleRemoveTrackedMonth(m.key)}
                                aria-label={`Remove ${m.label}`}
                                title={`Remove ${m.label}`}
                                className="p-0.5 text-slate-400 hover:text-red-600 rounded shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                      <span>
                        <strong className="text-emerald-700">{formDuePreview.paidCount} Paid</strong>
                        {' · '}
                        <strong
                          className={
                            formDuePreview.dueCount > 0 ? 'text-red-700' : 'text-emerald-700'
                          }
                        >
                          {formDuePreview.dueCount} Due
                        </strong>
                        {Number(monthlyFee) > 0 && formDuePreview.dueCount > 0 && (
                          <span className="text-slate-500 font-mono-num">
                            {' '}
                            ({formatINR(formDuePreview.dueAmount)})
                          </span>
                        )}
                      </span>
                      {formDuePreview.dueLabels.length > 0 && (
                        <span className="text-red-600 truncate max-w-[260px]">
                          Unpaid: {formDuePreview.dueLabels.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* Course: 100% Manual Fee & Payment Control */
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        5. Date of Joining <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={joiningDate}
                        onChange={(e) => setJoiningDate(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        6. Total Course Fee (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        value={totalCourseFee}
                        onChange={(e) => setTotalCourseFee(e.target.value)}
                        placeholder="e.g. 6000"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                      />
                    </div>
                  </div>

                  {/* Manual Payment History Section */}
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-700">
                        7. Manual Payment History
                      </label>
                      <span className="text-[11px] font-medium text-blue-800">
                        Auto-syncs to <strong>Profit &amp; Loss → Course</strong>
                      </span>
                    </div>

                    {/* Add Payment Form Row */}
                    <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-4">
                          <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                            Date
                          </label>
                          <input
                            type="date"
                            value={manualPayDate}
                            onChange={(e) => setManualPayDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono-num"
                          />
                        </div>
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                            Payment Description / Note
                          </label>
                          <input
                            type="text"
                            autoComplete="off"
                            value={manualPayNote}
                            onChange={(e) => setManualPayNote(e.target.value)}
                            placeholder="e.g. Admission, 1st Installment"
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                            Amount Paid (₹)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={manualPayAmount}
                            onChange={(e) => setManualPayAmount(e.target.value)}
                            placeholder="1000"
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono-num"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddManualCoursePayment}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Payment
                      </button>
                    </div>

                    {/* Live Manual Payments List */}
                    {coursePayments.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl px-3.5 py-3 text-center">
                        No manual payments added yet. Use the row above to record any fee payment.
                      </p>
                    ) : (
                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                        {coursePayments.map((p) => (
                          <div
                            key={p.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">
                                {p.remarks || p.monthLabel || 'Course Payment'}
                              </p>
                              <p className="font-mono-num text-[11px] text-slate-500">
                                {formatReadableDate(p.paidDate)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono-num font-bold text-emerald-700">
                                {formatINR(p.amountPaid)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveCoursePayment(p.id)}
                                aria-label="Remove payment"
                                title="Delete payment"
                                className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Auto-Calculated Course Fee Summary Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono-num">
                      <span>
                        Total Course Fee:{' '}
                        <strong className="text-[#0F172A]">
                          {formatINR(courseFeePreview.total)}
                        </strong>
                      </span>
                      <span>
                        Total Paid:{' '}
                        <strong className="text-emerald-700">
                          {formatINR(courseFeePreview.paid)}
                        </strong>
                      </span>
                      <span>
                        Due Balance:{' '}
                        <strong
                          className={
                            courseFeePreview.due > 0 ? 'text-red-700' : 'text-emerald-700'
                          }
                        >
                          {formatINR(Math.max(0, courseFeePreview.due))}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* 8. Student Status Dropdown */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  8. Student Status
                </label>
                <select
                  value={status}
                  onChange={(e) => handleStatusChangeInModal(e.target.value as CourseStatus)}
                  className="w-full px-3.5 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Active">Active (Full read-only dashboard &amp; MCQ exams)</option>
                  <option value="Inactive">Inactive (Blocks access with polite contact notice)</option>
                  <option value="Completed">Completed (Auto-generates Certificate No &amp; Certificate)</option>
                </select>
              </div>

              {/* 8b. Interactive Course Syllabus Completion Checklist (Synced with Student Portal) */}
              {(() => {
                const rawCourse = data.courses.find((c) => c.id === courseId);
                if (!rawCourse) return null;
                const displayCourse = getEffectiveCourseForDisplay(rawCourse);
                const modules = getCourseSyllabusModules(displayCourse);
                if (modules.length === 0) return null;
                const progress = computeSyllabusProgress(displayCourse, completedSyllabusModules);
                const toggleModule = (modId: string) => {
                  setCompletedSyllabusModules((prev) =>
                    prev.includes(modId) ? prev.filter((x) => x !== modId) : [...prev, modId]
                  );
                };
                return (
                  <div className="pt-3 border-t border-slate-200 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4" />
                        Course Syllabus Progress ({modules.length} Modules)
                      </p>
                      <span className="font-mono-num text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        {progress.completed} / {progress.total} Completed ({progress.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                        style={{ width: `${progress.percentage}%` }}
                      />
                    </div>
                    <div className="max-h-52 overflow-y-auto space-y-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                      {modules.map((mod, idx) => {
                        const checked = completedSyllabusModules.includes(mod.id);
                        return (
                          <label
                            key={mod.id}
                            className={`flex items-start gap-2.5 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleModule(mod.id)}
                              className="w-4 h-4 accent-emerald-600 rounded shrink-0 mt-0.5"
                            />
                            <span className="leading-snug min-w-0">
                              <strong className="font-mono-num text-[#1E3A8A] mr-1">
                                {String(idx + 1).padStart(2, '0')}.
                              </strong>
                              <span className="font-semibold">
                                {mod.titleBn ? `${mod.titleEn} / ${mod.titleBn}` : mod.titleEn}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* 9. Official Certificate Details (Saved Upfront — Auto-Issued on Completed) */}
              <div className="pt-3 border-t border-slate-200 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#1E3A8A] uppercase tracking-wide flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    Certificate Details (Saved Upfront)
                  </p>
                  {status === 'Completed' ? (
                    <span className="text-[11px] font-semibold font-mono-num text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      Auto-issues {certificateNo.trim() || generateNextCertificateNo(data.students)}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-500">
                      Auto-fills certificate when marked Completed
                    </span>
                  )}
                </div>

                {/* Passport-size Photo Upload */}
                <div className="flex items-center gap-3.5">
                  <div className="w-16 h-20 rounded-lg border border-slate-300 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center">
                    {photoDataUrl ? (
                      <img src={photoDataUrl} alt="Student preview" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs font-semibold text-slate-700">Student Passport Photo</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        {photoDataUrl ? 'Change Photo' : 'Upload Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                      {photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPhotoDataUrl(undefined)}
                          className="text-xs font-medium text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Certificate No
                    </label>
                    <input
                      type="text"
                      value={certificateNo}
                      onChange={(e) => setCertificateNo(e.target.value)}
                      placeholder="Auto (e.g. JITCTI 0112)"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Course Duration
                    </label>
                    <input
                      type="text"
                      value={certificateDuration}
                      onChange={(e) => setCertificateDuration(e.target.value)}
                      placeholder="e.g. 12 months / 24 months"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Grade</label>
                    <select
                      value={certificateGrade}
                      onChange={(e) => setCertificateGrade(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold"
                    >
                      <option value="A+">A+</option>
                      <option value="A">A</option>
                      <option value="B+">B+</option>
                      <option value="B">B</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Certificate Issued Year
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={certificateIssuedYear}
                      onChange={(e) => setCertificateIssuedYear(e.target.value)}
                      placeholder="e.g. 2026"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg"
                >
                  {editingId ? 'Save Changes' : 'Add Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PREVIEW & DOWNLOAD CERTIFICATE MODAL */}
      {previewStudent && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#0F172A] text-white flex items-center justify-between gap-3 shrink-0 no-print">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm sm:text-base truncate">
                  Official Certificate — {previewStudent.name}
                </h3>
                <p className="text-xs text-slate-300 font-mono-num">
                  {previewStudent.certificateNo || 'JITCTI 0112'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewStudent(null)}
                aria-label="Close certificate preview"
                className="p-1.5 text-slate-300 hover:text-white rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto bg-slate-100">
              <CertificateRenderer
                student={previewStudent}
                course={data.courses.find((c) => c.id === previewStudent.courseId)}
                config={data.certificateConfig}
                showActions={true}
                onActionSuccess={(msg) => onNotify('success', 'Certificate Ready', msg)}
              />
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-[#0F172A]">Delete Student Record?</h3>
                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                  Are you sure you want to permanently delete <strong>{deleteTarget.name}</strong>? This action cannot be undone.
                </p>
                <p className="text-xs text-slate-500 mt-2">
                  Unrelated Profit &amp; Loss manual expenses and Cyber Café income entries will remain untouched.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteStudent(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Yes, Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
