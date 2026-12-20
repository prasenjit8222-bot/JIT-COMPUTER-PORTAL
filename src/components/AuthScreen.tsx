import React, { useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  Phone,
  MessageCircle,
  Clock,
  UserPlus,
  LogIn,
  CheckCircle2,
  XCircle,
  X,
  AlertCircle,
  Trophy,
  Medal,
  Award,
} from 'lucide-react';
import { AppData, Student } from '../types';
import { CAMPUS_LAB_IMAGE, INSTITUTE_LOGO_IMAGE } from '../data/seedData';
import { buildWhatsAppHref, canonicalPhone, formatReadableDate } from '../utils/helpers';
import { computeHallOfFame } from '../utils/awards';

const AUTHORIZED_ADMIN_MOBILE_ID = '8017462677';
const SECRET_CLICK_TARGET = 5;
const SECRET_CLICK_WINDOW_MS = 3000;

interface AuthScreenProps {
  data: AppData;
  onStudentLoginSuccess: (studentId: string) => void;
  onAdminLoginSuccess: () => void;
  onNewAdmissionRequest: (payload: {
    name: string;
    phone: string;
    email: string;
    courseId: string;
  }) => Student;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, description?: string) => void;
}

type AuthTab = 'student_login' | 'new_admission';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  data,
  onStudentLoginSuccess,
  onAdminLoginSuccess,
  onNewAdmissionRequest,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<AuthTab>('student_login');
  const [labImgError, setLabImgError] = useState(false);

  // Student Login State — Contact Number only
  const [contactNumber, setContactNumber] = useState('');
  const [loginError, setLoginError] = useState('');
  const [statusViewStudent, setStatusViewStudent] = useState<Student | null>(null);

  // New Admission Form State (Email is optional)
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regCourseId, setRegCourseId] = useState(data.courses[0]?.id || '');

  // Secret 5-Click Admin Verification Modal State
  const clickTimestampsRef = useRef<number[]>([]);
  const [secretAdminModalOpen, setSecretAdminModalOpen] = useState(false);
  const [adminMobileId, setAdminMobileId] = useState('');
  const [adminError, setAdminError] = useState('');

  const hallOfFame = useMemo(() => computeHallOfFame(data), [data]);

  const handleSecretBrandClick = () => {
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter((ts) => now - ts <= SECRET_CLICK_WINDOW_MS);
    recent.push(now);
    clickTimestampsRef.current = recent;

    if (recent.length >= SECRET_CLICK_TARGET) {
      clickTimestampsRef.current = [];
      setAdminMobileId('');
      setAdminError('');
      setSecretAdminModalOpen(true);
    }
  };

  const handleAdminVerificationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = adminMobileId.trim();
    if (cleaned === AUTHORIZED_ADMIN_MOBILE_ID) {
      setAdminError('');
      setSecretAdminModalOpen(false);
      setAdminMobileId('');
      onAdminLoginSuccess();
      onNotify(
        'success',
        'Admin Verification Successful',
        'Signed in to JIT STUDENTS PORTAL Admin Console.'
      );
    } else {
      const msg = 'Invalid Admin ID. Access denied. Please enter the authorized Admin ID.';
      setAdminError(msg);
      onNotify('error', 'Admin Verification Failed', 'The entered Admin ID is not authorized.');
    }
  };

  const handleStudentLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = canonicalPhone(contactNumber);
    if (digits.length < 10) {
      const msg = 'Please enter your registered 10-digit Contact Number.';
      setLoginError(msg);
      onNotify('warning', 'Invalid Contact Number', msg);
      return;
    }

    const found = data.students.find((s) => canonicalPhone(s.phone) === digits);

    if (!found) {
      const msg =
        'No student record found for this Contact Number. Please verify your number or submit a New Admission request.';
      setLoginError(msg);
      onNotify('error', 'Number Not Registered', 'Contact JIT Office (+91 8961260151) or apply via New Admission.');
      return;
    }

    setLoginError('');

    if (found.approvalStatus === 'Pending' || found.approvalStatus === 'Rejected') {
      setStatusViewStudent(found);
      return;
    }

    onStudentLoginSuccess(found.id);
    if (found.courseStatus === 'Inactive') {
      onNotify('warning', 'Account Inactive', 'Please contact JIT Computer Training Institute for assistance.');
    } else if (found.courseStatus === 'Completed') {
      onNotify('success', `Congratulations, ${found.name}!`, 'Your course completion certificate is ready.');
    } else {
      onNotify('success', `Welcome back, ${found.name}`, 'Signed in to JIT STUDENTS PORTAL.');
    }
  };

  const handleNewAdmissionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = regName.trim();
    const cleanedPhone = canonicalPhone(regPhone);
    const trimmedEmail = regEmail.trim().toLowerCase();

    if (!trimmedName || cleanedPhone.length < 10 || !regCourseId) {
      onNotify(
        'warning',
        'Complete Required Fields',
        'Please provide your Full Name, 10-digit Contact Number, and Course Name.'
      );
      return;
    }

    if (trimmedEmail && !trimmedEmail.includes('@')) {
      onNotify('warning', 'Check Email Format', 'Please enter a valid Email ID or leave the field blank.');
      return;
    }

    const duplicate = data.students.find((s) => canonicalPhone(s.phone) === cleanedPhone);
    if (duplicate) {
      onNotify(
        'info',
        'Contact Number Already Registered',
        'An admission record with this Contact Number already exists.'
      );
      if (duplicate.approvalStatus === 'Approved') {
        onStudentLoginSuccess(duplicate.id);
      } else {
        setStatusViewStudent(duplicate);
      }
      return;
    }

    const created = onNewAdmissionRequest({
      name: trimmedName,
      phone: cleanedPhone,
      email: trimmedEmail,
      courseId: regCourseId,
    });

    setRegName('');
    setRegPhone('');
    setRegEmail('');
    setStatusViewStudent(created);
    onNotify(
      'success',
      'Admission Request Submitted',
      'Your request is now awaiting approval from Jharna Institute of Technology (JIT).'
    );
  };

  const secretAdminModal = secretAdminModalOpen && (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-verification-title"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <h2 id="admin-verification-title" className="font-display font-bold text-base">
              Admin Portal Login
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setSecretAdminModalOpen(false);
              setAdminError('');
              setAdminMobileId('');
            }}
            aria-label="Close Admin Login"
            className="p-1 text-slate-300 hover:text-white rounded-md transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdminVerificationSubmit} className="p-6 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <img
              src={INSTITUTE_LOGO_IMAGE}
              alt="Jharna Institute of Technology (JIT) Official Logo"
              referrerPolicy="no-referrer"
              className="h-10 w-auto object-contain shrink-0"
            />
            <div>
              <p className="font-display font-bold text-sm text-[#0F172A]">JIT STUDENTS PORTAL</p>
              <p className="text-xs text-slate-500">Jharna Institute of Technology (JIT)</p>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            Authorized institute personnel only. Enter your <strong>Admin ID</strong> to open the Admin Dashboard.
          </p>

          <div>
            <label
              htmlFor="secret-admin-mobile-id"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Admin ID
            </label>
            <input
              id="secret-admin-mobile-id"
              type="tel"
              inputMode="numeric"
              autoFocus
              required
              value={adminMobileId}
              onChange={(e) => {
                setAdminMobileId(e.target.value);
                if (adminError) setAdminError('');
              }}
              placeholder="Enter 10-digit Admin ID"
              className={`w-full px-3.5 py-2.5 text-sm font-mono-num border rounded-lg text-slate-900 placeholder:text-slate-400 ${
                adminError ? 'border-red-500 bg-red-50/40' : 'border-slate-300 bg-white'
              }`}
            />
          </div>

          {adminError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{adminError}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSecretAdminModalOpen(false);
                setAdminError('');
                setAdminMobileId('');
              }}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              Verify &amp; Enter
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  // Polite Pending / Rejected Admission Status Screen
  if (statusViewStudent) {
    const course = data.courses.find((c) => c.id === statusViewStudent.courseId);
    const isRejected = statusViewStudent.approvalStatus === 'Rejected';
    const whatsappText = `Hello JIT Computer Training Institute, I submitted an admission request for ${statusViewStudent.name} (${statusViewStudent.phone}) for ${course?.name || 'a course'}. Please review my approval status.`;

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
            <div
              onClick={handleSecretBrandClick}
              className="flex items-center gap-3 select-none cursor-default min-w-0"
            >
              <img
                src={INSTITUTE_LOGO_IMAGE}
                alt="Jharna Institute of Technology (JIT) Official Logo"
                referrerPolicy="no-referrer"
                className="h-11 w-auto object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display font-bold text-sm sm:text-base text-[#0F172A] tracking-tight truncate">
                  JIT STUDENTS PORTAL
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  Jharna Institute of Technology (JIT)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStatusViewStudent(null)}
              className="text-sm font-semibold text-[#1E3A8A] hover:text-[#0F172A] whitespace-nowrap shrink-0"
            >
              Back to Login
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center mb-5 ${
                isRejected ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
              }`}
            >
              {isRejected ? <XCircle className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
            </div>

            <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
              {isRejected ? 'Admission Request Not Approved' : 'Admission Awaiting Approval'}
            </h1>

            <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
              {isRejected
                ? `Dear ${statusViewStudent.name}, your recent admission request could not be processed at this time. Please contact Jharna Institute of Technology (JIT) for assistance.`
                : `Thank you for applying, ${statusViewStudent.name}. Your admission request is awaiting approval from JIT Admin. Once approved, you can sign in anytime using your registered Contact Number.`}
            </p>

            <div className="mt-6 pt-5 border-t border-slate-200 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Applicant Name</span>
                <span className="font-semibold text-slate-900">{statusViewStudent.name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Contact Number</span>
                <span className="font-mono-num font-semibold text-slate-900">{statusViewStudent.phone}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Desired Course</span>
                <span className="font-medium text-slate-900 text-right">{course?.name || '—'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Submitted On</span>
                <span className="font-mono-num text-slate-700">
                  {formatReadableDate(statusViewStudent.admissionDate)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Status</span>
                <span className={`font-semibold ${isRejected ? 'text-red-700' : 'text-amber-700'}`}>
                  {isRejected ? 'Rejected' : 'Pending Approval'}
                </span>
              </div>
            </div>

            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <a
                href={`tel:${data.instituteContact.phone.replace(/\s+/g, '')}`}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors whitespace-nowrap"
              >
                <Phone className="w-4 h-4" />
                Call {data.instituteContact.phone}
              </a>
              <a
                href={buildWhatsAppHref(data.instituteContact.whatsapp, whatsappText)}
                target="_blank"
                rel="noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp Office
              </a>
            </div>
            <p className="mt-4 text-center text-xs text-slate-500">
              Email:{' '}
              <a
                href={`mailto:${data.instituteContact.email}`}
                className="font-mono-num font-medium text-[#1E3A8A] hover:underline"
              >
                {data.instituteContact.email}
              </a>
            </p>
          </div>
        </main>

        {secretAdminModal}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Header — Institute Logo (5-Click Secret Admin Trigger) */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-6">
          <div
            onClick={handleSecretBrandClick}
            className="flex items-center gap-3 shrink-0 select-none cursor-default"
          >
            <img
              src={INSTITUTE_LOGO_IMAGE}
              alt="Jharna Institute of Technology (JIT) Official Logo"
              referrerPolicy="no-referrer"
              className="h-11 sm:h-12 w-auto object-contain shrink-0"
            />
            <div>
              <p className="font-display font-extrabold text-sm sm:text-lg tracking-tight text-[#0F172A] leading-tight">
                JIT STUDENTS PORTAL
              </p>
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 leading-tight">
                Jharna Institute of Technology (JIT)
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-4 text-sm text-slate-600">
            <a
              href={`tel:${data.instituteContact.phone.replace(/\s+/g, '')}`}
              className="hover:text-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 font-mono-num font-medium"
            >
              {data.instituteContact.phone}
            </a>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <a
              href={`mailto:${data.instituteContact.email}`}
              className="hover:text-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 text-xs"
            >
              {data.instituteContact.email}
            </a>
          </div>
        </div>
      </header>

      {/* Main Content: 2-Column Hero/Login + Hall of Fame Leaderboard */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 lg:py-10 flex flex-col justify-center gap-8">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Institutional Panel */}
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-slate-200 bg-[#0F172A] min-h-[260px] sm:min-h-[320px] lg:min-h-[520px] flex flex-col justify-end">
            {!labImgError ? (
              <img
                src={CAMPUS_LAB_IMAGE}
                alt="Jharna Institute of Technology computer laboratory"
                referrerPolicy="no-referrer"
                onError={() => setLabImgError(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#0F172A] via-[#1E3A8A] to-[#0F172A]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/92 via-[#0F172A]/45 to-[#0F172A]/15" />

            <div className="relative z-10 p-6 sm:p-8 lg:p-10 text-white space-y-3">
              <p className="text-xs font-semibold text-emerald-300 tracking-wide uppercase">
                Jharna Institute of Technology (JIT)
              </p>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
                JIT STUDENTS PORTAL
              </h1>
              <p className="text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
                Sign in with your registered Contact Number to view your course details, monthly fee status, paid and pending months, attempt MCQ exams, and download your completion certificate.
              </p>
            </div>
          </div>

          {/* Right Login / New Admission Card */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between shadow-xs">
            <div>
              {/* Official Logo (5-Click Secret Admin Trigger) */}
              <div
                onClick={handleSecretBrandClick}
                className="flex flex-col items-center text-center mb-5 select-none cursor-default"
              >
                <img
                  src={INSTITUTE_LOGO_IMAGE}
                  alt="Jharna Institute of Technology (JIT) Official Logo"
                  referrerPolicy="no-referrer"
                  className="h-16 sm:h-20 w-auto object-contain"
                />
              </div>

              {/* 2-Tab Switcher: Student Login | New Admission */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('student_login');
                    setLoginError('');
                  }}
                  className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    activeTab === 'student_login'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Student Login
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('new_admission')}
                  className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    activeTab === 'new_admission'
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  New Admission
                </button>
              </div>

              {/* TAB 1: STUDENT LOGIN (Contact Number ONLY, No Password) */}
              {activeTab === 'student_login' && (
                <form onSubmit={handleStudentLogin} className="space-y-5">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0F172A]">Student Sign In</h2>
                    <p className="text-sm text-slate-600 mt-1">
                      Enter your registered Contact Number to access your portal. No password required.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="student-contact-number"
                      className="block text-sm font-semibold text-slate-800 mb-1.5"
                    >
                      Registered Contact Number
                    </label>
                    <input
                      id="student-contact-number"
                      type="tel"
                      inputMode="numeric"
                      value={contactNumber}
                      onChange={(e) => {
                        setContactNumber(e.target.value);
                        if (loginError) setLoginError('');
                      }}
                      placeholder="Enter 10-digit mobile number"
                      className={`w-full px-3.5 py-2.5 text-sm font-mono-num bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#1E3A8A] ${
                        loginError ? 'border-red-500 bg-red-50/30' : 'border-slate-300'
                      }`}
                    />
                  </div>

                  {loginError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                    >
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{loginError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    Sign In with Contact Number
                  </button>

                  <div className="pt-4 border-t border-slate-100 text-xs text-slate-600 space-y-2">
                    <p className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Active students can check course info, monthly fees, paid/due months, and take MCQ exams.</span>
                    </p>
                    <p className="flex items-start gap-2">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>Completed students can download their official course completion certificate directly.</span>
                    </p>
                  </div>
                </form>
              )}

              {/* TAB 2: NEW ADMISSION REQUEST */}
              {activeTab === 'new_admission' && (
                <form onSubmit={handleNewAdmissionSubmit} className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0F172A]">New Admission Request</h2>
                    <p className="text-sm text-slate-600 mt-1">
                      Submit your details below. Once approved by Admin, sign in using your Contact Number.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1">
                      Full Name <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700 mb-1">
                        Contact Number <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="reg-phone"
                        type="tel"
                        inputMode="numeric"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="10-digit mobile"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 font-mono-num"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1">
                        Email ID <span className="text-slate-400 font-normal">(Optional)</span>
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="student@email.com"
                        className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-course" className="block text-sm font-medium text-slate-700 mb-1">
                      Course Name <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="reg-course"
                      value={regCourseId}
                      onChange={(e) => setRegCourseId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 bg-white"
                    >
                      {data.courses.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.code} — {course.name} ({course.duration})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    Submit Admission Request
                  </button>
                </form>
              )}
            </div>

            {/* Institute Contact Footer */}
            <div className="mt-8 pt-5 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
              <p className="font-semibold text-slate-700">Jharna Institute of Technology (JIT) Helpdesk</p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-num">
                <a
                  href={`tel:${data.instituteContact.phone.replace(/\s+/g, '')}`}
                  className="text-[#1E3A8A] hover:underline font-medium"
                >
                  {data.instituteContact.phone}
                </a>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <a
                  href={`https://wa.me/${data.instituteContact.whatsapp}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-700 hover:underline font-medium"
                >
                  WhatsApp
                </a>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <a
                  href={`mailto:${data.instituteContact.email}`}
                  className="text-[#1E3A8A] hover:underline font-medium"
                >
                  {data.instituteContact.email}
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Hall of Fame / Achievers Leaderboard (Student of the Year & Student of the Month) */}
        <section
          aria-label="Hall of Fame Achievers"
          className="w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1E3A8A]">
                  Jharna Institute of Technology (JIT)
                </p>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A]">
                  Hall of Fame &amp; Top Achievers
                </h2>
              </div>
            </div>
            <p className="text-xs text-slate-500">
              Ranked by Exam Points, Average % &amp; Up-to-Date Fee Regularity
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Student of the Year (Top 2) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-600 shrink-0" />
                  <h3 className="font-display font-bold text-base text-[#0F172A]">
                    Student of the Year
                  </h3>
                </div>
                <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#0F172A] text-amber-300">
                  {hallOfFame.yearLabel}
                </span>
              </div>

              {hallOfFame.studentOfTheYear.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 py-4 text-center">
                  Rankings update automatically as students complete MCQ exams and keep fees current.
                </p>
              ) : (
                <div className="space-y-3">
                  {hallOfFame.studentOfTheYear.map((entry) => (
                    <div
                      key={`year-${entry.student.id}`}
                      className={`bg-white border rounded-xl p-4 flex items-center justify-between gap-3 ${
                        entry.rank === 1 ? 'border-amber-300 shadow-xs' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono-num font-bold text-sm shrink-0 border ${
                            entry.rank === 1
                              ? 'bg-amber-50 text-amber-700 border-amber-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          #{entry.rank}
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-sm sm:text-base text-[#0F172A] truncate">
                            {entry.student.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {entry.courseCode}
                            {entry.isPaymentRegular ? ' · Fees Up to Date ✓' : ''}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-num text-xs sm:text-sm font-bold text-[#1E3A8A]">
                          {entry.points} Pts · {entry.averagePercentage}%
                        </p>
                        <span
                          className={`inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            entry.isPaymentRegular
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {entry.isPaymentRegular ? '0 Due ✓' : `${entry.examCount} Exams`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Student of the Month (Top 2) */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Medal className="w-5 h-5 text-[#1E3A8A] shrink-0" />
                  <h3 className="font-display font-bold text-base text-[#0F172A]">
                    Student of the Month
                  </h3>
                </div>
                <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] border border-blue-200">
                  {hallOfFame.monthLabel}
                </span>
              </div>

              {hallOfFame.studentOfTheMonth.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 py-4 text-center">
                  Active students qualify automatically through monthly exams and timely fee payments.
                </p>
              ) : (
                <div className="space-y-3">
                  {hallOfFame.studentOfTheMonth.map((entry) => (
                    <div
                      key={`month-${entry.student.id}`}
                      className={`bg-white border rounded-xl p-4 flex items-center justify-between gap-3 ${
                        entry.rank === 1 ? 'border-blue-300 shadow-xs' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono-num font-bold text-sm shrink-0 border ${
                            entry.rank === 1
                              ? 'bg-blue-50 text-[#1E3A8A] border-blue-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          #{entry.rank}
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-sm sm:text-base text-[#0F172A] truncate">
                            {entry.student.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {entry.courseCode}
                            {entry.isPaymentRegular ? ' · Fees Paid ✓' : ' · Fee Pending'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono-num text-xs sm:text-sm font-bold text-[#1E3A8A]">
                          {entry.examCount > 0
                            ? `${entry.points} Pts · ${entry.averagePercentage}%`
                            : entry.isPaymentRegular
                            ? 'Regular Payer'
                            : 'Active'}
                        </p>
                        <span
                          className={`inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            entry.isPaymentRegular
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {entry.isPaymentRegular ? '0 Due ✓' : 'Payment Due'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 text-center">
            Winners can sign in with their registered mobile number to claim their one-time official Award Certificate.
          </p>
        </section>
      </main>

      {secretAdminModal}
    </div>
  );
};
