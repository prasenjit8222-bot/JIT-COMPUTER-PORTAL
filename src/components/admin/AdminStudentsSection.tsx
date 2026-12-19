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
} from 'lucide-react';
import { AppData, CourseStatus, Student } from '../../types';
import {
  calculateStudentPaymentSummary,
  formatINR,
  formatReadableDate,
  getMonthSequence,
  getTodayISO,
  normalizePhone,
} from '../../utils/helpers';

export interface StudentFormPayload {
  id?: string;
  name: string;
  phone: string;
  email: string;
  courseId: string;
  admissionDate: string;
  monthlyFee: number;
  paidMonths: string[];
  courseStatus: CourseStatus;
}

interface AdminStudentsSectionProps {
  data: AppData;
  onSaveStudent: (payload: StudentFormPayload) => void;
  onSetStudentStatus: (studentId: string, status: CourseStatus) => void;
  onDeleteStudent: (studentId: string) => void;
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
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CourseStatus>('all');

  // Add / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [email, setEmail] = useState('');
  const [courseId, setCourseId] = useState(data.courses[0]?.id || '');
  const [joiningDate, setJoiningDate] = useState(getTodayISO());
  const [monthlyFee, setMonthlyFee] = useState('0');
  const [paidMonths, setPaidMonths] = useState<string[]>([]);
  const [extraFutureMonths, setExtraFutureMonths] = useState(0);
  const [status, setStatus] = useState<CourseStatus>('Active');

  // Delete Confirmation Modal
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

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizePhone(q);
    return approvedStudents.filter((s) => {
      if (statusFilter !== 'all' && s.courseStatus !== statusFilter) return false;
      if (!q) return true;
      const c = data.courses.find((item) => item.id === s.courseId);
      return (
        s.name.toLowerCase().includes(q) ||
        (qDigits.length > 0 && normalizePhone(s.phone).includes(qDigits)) ||
        s.phone.includes(q) ||
        (c?.name.toLowerCase().includes(q) ?? false) ||
        (c?.code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [approvedStudents, data.courses, search, statusFilter]);

  const formMonths = useMemo(
    () => getMonthSequence(joiningDate, paidMonths, extraFutureMonths),
    [joiningDate, paidMonths, extraFutureMonths]
  );

  const formDuePreview = useMemo(() => {
    const nowKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const paidSet = new Set(paidMonths);
    const dueMonths = formMonths.filter((m) => m.key <= nowKey && !paidSet.has(m.key));
    const feeVal = Math.max(0, Number(monthlyFee) || 0);
    return {
      paidCount: paidMonths.length,
      dueCount: dueMonths.length,
      dueLabels: dueMonths.map((m) => m.label),
      dueAmount: dueMonths.length * feeVal,
    };
  }, [formMonths, paidMonths, monthlyFee]);

  const openAddModal = () => {
    setEditingId(null);
    setFullName('');
    setContactPhone('');
    setEmail('');
    setCourseId(data.courses[0]?.id || '');
    setJoiningDate(getTodayISO());
    setMonthlyFee('');
    setPaidMonths([]);
    setExtraFutureMonths(0);
    setStatus('Active');
    setModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingId(student.id);
    setFullName(student.name);
    setContactPhone(student.phone);
    setEmail(student.email || '');
    setCourseId(student.courseId || data.courses[0]?.id || '');
    setJoiningDate(student.admissionDate || getTodayISO());
    setMonthlyFee(student.monthlyFee ? String(student.monthlyFee) : '');
    setPaidMonths(Array.isArray(student.paidMonths) ? [...student.paidMonths] : []);
    setExtraFutureMonths(0);
    setStatus(student.courseStatus);
    setModalOpen(true);
  };

  const togglePaidMonth = (key: string) => {
    setPaidMonths((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort()
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = fullName.trim();
    const cleanedPhone = normalizePhone(contactPhone);
    const cleanedEmail = email.trim().toLowerCase();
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
      (s) => s.id !== editingId && normalizePhone(s.phone) === cleanedPhone
    );
    if (duplicate) {
      onNotify(
        'error',
        'Contact Number Already Exists',
        `This Contact Number is already registered to ${duplicate.name}.`
      );
      return;
    }

    onSaveStudent({
      id: editingId || undefined,
      name: cleanedName,
      phone: cleanedPhone,
      email: cleanedEmail,
      courseId,
      admissionDate: joiningDate,
      monthlyFee: numericFee,
      paidMonths,
      courseStatus: status,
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
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              Add Student
            </button>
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
            {/* Mobile & Tablet Cards */}
            <div className="xl:hidden divide-y divide-slate-100">
              {filteredStudents.map((st) => {
                const c = data.courses.find((item) => item.id === st.courseId);
                const summary = calculateStudentPaymentSummary(st);
                return (
                  <div key={st.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display font-bold text-[#0F172A]">{st.name}</p>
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
                        <span className="text-slate-400 block">Monthly Fees &amp; Status</span>
                        <span className="font-mono-num font-bold text-[#1E3A8A]">
                          {formatINR(st.monthlyFee)}/mo
                        </span>
                        <span className="block mt-0.5">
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
                        </span>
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

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(st)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(st)}
                          aria-label={`Delete ${st.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-200"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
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
                    <th className="py-3 px-4 text-right">Monthly Fee</th>
                    <th className="py-3 px-4">Paid / Due Months</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredStudents.map((st) => {
                    const summary = calculateStudentPaymentSummary(st);
                    return (
                      <tr key={st.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-[#0F172A]">{st.name}</p>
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
                        <td className="py-3.5 px-4 text-right font-mono-num font-semibold text-[#1E3A8A] whitespace-nowrap">
                          {formatINR(st.monthlyFee)}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-xs font-semibold">
                            <span className="text-emerald-700">
                              {summary.paidMonthLabels.length} Paid
                            </span>
                            <span className="text-slate-300 mx-1.5">·</span>
                            <span
                              className={summary.dueCount > 0 ? 'text-red-700' : 'text-slate-500'}
                            >
                              {summary.dueCount} Due
                            </span>
                          </div>
                          {summary.dueCount > 0 && (
                            <p className="text-[11px] text-red-600 truncate max-w-[160px]">
                              {summary.dueMonthLabels.join(', ')}
                            </p>
                          )}
                        </td>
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
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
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
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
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

              {/* 4. Course Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  4. Course Name <span className="text-red-600">*</span>
                </label>
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {data.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name} ({c.duration})
                    </option>
                  ))}
                </select>
              </div>

              {/* 5. Date of Joining & 6. Monthly Fees (₹) */}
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
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    6. Monthly Fees (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(e.target.value)}
                    placeholder="e.g. 500"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
                  />
                </div>
              </div>

              {/* 7. Payment History / Paid Months */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    7. Payment History / Paid Months
                  </label>
                  <button
                    type="button"
                    onClick={() => setExtraFutureMonths((n) => Math.min(n + 1, 12))}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    Add Advance Month
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                  {formMonths.map((m) => {
                    const checked = paidMonths.includes(m.key);
                    return (
                      <label
                        key={m.key}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePaidMonth(m.key)}
                          className="w-3.5 h-3.5 accent-emerald-600 rounded"
                        />
                        <span className="truncate">{m.label}</span>
                      </label>
                    );
                  })}
                </div>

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

              {/* 8. Student Status Dropdown */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  8. Student Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CourseStatus)}
                  className="w-full px-3.5 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Active">Active (Full read-only dashboard &amp; MCQ exams)</option>
                  <option value="Inactive">Inactive (Blocks access with polite contact notice)</option>
                  <option value="Completed">Completed (Shows only completion message &amp; certificate)</option>
                </select>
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

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-[#0F172A]">Delete Student Record?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  This will permanently remove <strong>{deleteTarget.name}</strong> ({deleteTarget.phone}) from JIT STUDENTS PORTAL.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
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
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Delete Student
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
