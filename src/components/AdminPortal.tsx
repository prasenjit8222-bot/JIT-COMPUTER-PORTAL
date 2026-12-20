import React, { useMemo, useState } from 'react';
import {
  Users,
  UserCheck,
  ClipboardCheck,
  Award,
  BookOpen,
  TrendingUp,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { INSTITUTE_LOGO_IMAGE } from '../data/seedData';
import {
  AppData,
  CertificateConfig,
  Course,
  CourseStatus,
  CustomQuestion,
  ExamQuestion,
} from '../types';
import { BackupStats } from '../utils/helpers';
import { AdminStudentsSection, StudentFormPayload } from './admin/AdminStudentsSection';
import { AdminApprovalsSection } from './admin/AdminApprovalsSection';
import { AdminCoursesExamsSection } from './admin/AdminCoursesExamsSection';
import { AdminCertificateSection } from './admin/AdminCertificateSection';
import { AdminProfitLossSection } from './admin/AdminProfitLossSection';

interface AdminPortalProps {
  data: AppData;
  onLogout: () => void;
  onSaveStudent: (payload: StudentFormPayload) => void;
  onSetStudentStatus: (studentId: string, status: CourseStatus) => void;
  onDeleteStudent: (studentId: string) => void;
  onRestoreBackup: (restoredData: AppData, stats: BackupStats) => void;
  onApproveStudent: (studentId: string) => void;
  onRejectStudent: (studentId: string) => void;
  onSaveCourse: (course: Course, isEdit: boolean) => void;
  onDeleteCourse: (courseId: string) => void;
  onAddQuestion: (question: Omit<ExamQuestion, 'id'>) => void;
  onDeleteQuestion: (questionId: string) => void;
  onSaveCustomQuestions: (items: CustomQuestion[]) => void;
  onDeleteCustomQuestion: (questionId: string) => void;
  onTriggerMandatoryExamForCourse: (courseId: string, label: string) => void;
  onToggleGlobalMandatoryLock: (enabled: boolean, label: string) => void;
  onToggleStudentMandatoryLock: (studentId: string, lock: boolean, label?: string) => void;
  onUpdateCertificateConfig: (config: CertificateConfig) => void;
  onSaveCyberCafeIncome: (payload: {
    id?: string;
    monthKey: string;
    date: string;
    amount: number;
    note: string;
  }) => void;
  onDeleteIncomeEntry: (entryId: string) => void;
  onSaveSpendEntry: (payload: {
    id?: string;
    date: string;
    purpose: string;
    amount: number;
    note: string;
  }) => void;
  onDeleteSpendEntry: (spendId: string) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, description?: string) => void;
}

type AdminTab = 'students' | 'approvals' | 'exams' | 'certificates' | 'courses' | 'profit_loss';

export const AdminPortal: React.FC<AdminPortalProps> = (props) => {
  const { data, onLogout } = props;
  const [activeTab, setActiveTab] = useState<AdminTab>('students');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const pendingCount = useMemo(
    () => data.students.filter((s) => s.approvalStatus === 'Pending').length,
    [data.students]
  );

  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      id: 'students',
      label: 'Students Details',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'approvals',
      label: 'New Admission Approvals',
      icon: <UserCheck className="w-4 h-4" />,
      count: pendingCount > 0 ? pendingCount : undefined,
    },
    {
      id: 'exams',
      label: 'MCQ Exam & Lock Control',
      icon: <ClipboardCheck className="w-4 h-4" />,
    },
    {
      id: 'certificates',
      label: 'Certificate Generator',
      icon: <Award className="w-4 h-4" />,
    },
    {
      id: 'courses',
      label: 'Courses Catalog',
      icon: <BookOpen className="w-4 h-4" />,
    },
    {
      id: 'profit_loss',
      label: 'Profit & Loss',
      icon: <TrendingUp className="w-4 h-4" />,
    },
  ];

  const activeTitle = navItems.find((n) => n.id === activeTab)?.label || 'Admin Panel';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* TOP BAR */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 no-print">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle admin menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <img
              src={INSTITUTE_LOGO_IMAGE}
              alt="Jharna Institute of Technology (JIT) Official Logo"
              referrerPolicy="no-referrer"
              className="h-10 sm:h-11 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display font-bold text-sm sm:text-base text-[#0F172A] truncate">
                JIT STUDENTS PORTAL · Admin
              </p>
              <p className="text-xs text-slate-500 truncate">
                Jharna Institute of Technology (JIT) · {activeTitle}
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

      {/* MOBILE DRAWER NAV */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1 no-print">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono-num text-xs font-bold px-2 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* WORKSPACE */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 no-print">
          <nav className="sticky top-22 bg-white border border-slate-200 rounded-2xl p-2.5 space-y-1 shadow-xs">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0F172A] text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-[#0F172A]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0 truncate">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono-num text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Institute Contact Card */}
          <div className="mt-4 bg-white border border-slate-200 rounded-2xl p-4 text-xs text-slate-600 space-y-1.5 shadow-xs">
            <p className="font-display font-bold text-[#0F172A] text-sm">Institute Contact</p>
            <p className="font-mono-num font-semibold text-[#1E3A8A]">{data.instituteContact.phone}</p>
            <p className="truncate">{data.instituteContact.email}</p>
          </div>
        </aside>

        {/* Mobile Horizontal Tabs */}
        <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 no-print">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#0F172A] border-[#0F172A] text-white'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {item.icon}
                {item.label}
                {item.count !== undefined && (
                  <span
                    className={`font-mono-num px-1.5 py-0.2 rounded-full text-[11px] ${
                      isActive ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* MAIN CONTENT AREA */}
        <main className="flex-1 min-w-0">
          {activeTab === 'students' && (
            <AdminStudentsSection
              data={data}
              onSaveStudent={props.onSaveStudent}
              onSetStudentStatus={props.onSetStudentStatus}
              onDeleteStudent={props.onDeleteStudent}
              onRestoreBackup={props.onRestoreBackup}
              onNotify={props.onNotify}
            />
          )}

          {activeTab === 'approvals' && (
            <AdminApprovalsSection
              data={data}
              onApproveStudent={props.onApproveStudent}
              onRejectStudent={props.onRejectStudent}
            />
          )}

          {activeTab === 'exams' && (
            <AdminCoursesExamsSection
              mode="exams"
              data={data}
              onSaveCourse={props.onSaveCourse}
              onDeleteCourse={props.onDeleteCourse}
              onAddQuestion={props.onAddQuestion}
              onDeleteQuestion={props.onDeleteQuestion}
              onSaveCustomQuestions={props.onSaveCustomQuestions}
              onDeleteCustomQuestion={props.onDeleteCustomQuestion}
              onTriggerMandatoryExamForCourse={props.onTriggerMandatoryExamForCourse}
              onToggleGlobalMandatoryLock={props.onToggleGlobalMandatoryLock}
              onToggleStudentMandatoryLock={props.onToggleStudentMandatoryLock}
              onNotify={props.onNotify}
            />
          )}

          {activeTab === 'certificates' && (
            <AdminCertificateSection
              data={data}
              onUpdateCertificateConfig={props.onUpdateCertificateConfig}
              onNotify={props.onNotify}
            />
          )}

          {activeTab === 'courses' && (
            <AdminCoursesExamsSection
              mode="courses"
              data={data}
              onSaveCourse={props.onSaveCourse}
              onDeleteCourse={props.onDeleteCourse}
              onAddQuestion={props.onAddQuestion}
              onDeleteQuestion={props.onDeleteQuestion}
              onTriggerMandatoryExamForCourse={props.onTriggerMandatoryExamForCourse}
              onToggleGlobalMandatoryLock={props.onToggleGlobalMandatoryLock}
              onToggleStudentMandatoryLock={props.onToggleStudentMandatoryLock}
              onNotify={props.onNotify}
            />
          )}

          {activeTab === 'profit_loss' && (
            <AdminProfitLossSection
              data={data}
              onSaveCyberCafeIncome={props.onSaveCyberCafeIncome}
              onDeleteIncomeEntry={props.onDeleteIncomeEntry}
              onSaveSpendEntry={props.onSaveSpendEntry}
              onDeleteSpendEntry={props.onDeleteSpendEntry}
              onNotify={props.onNotify}
            />
          )}
        </main>
      </div>
    </div>
  );
};
