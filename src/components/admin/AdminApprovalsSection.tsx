import React, { useMemo } from 'react';
import { CheckCircle2, XCircle, Clock, Inbox } from 'lucide-react';
import { AppData } from '../../types';
import { formatReadableDate } from '../../utils/helpers';

interface AdminApprovalsSectionProps {
  data: AppData;
  onApproveStudent: (studentId: string) => void;
  onRejectStudent: (studentId: string) => void;
}

export const AdminApprovalsSection: React.FC<AdminApprovalsSectionProps> = ({
  data,
  onApproveStudent,
  onRejectStudent,
}) => {
  const pendingStudents = useMemo(
    () => data.students.filter((s) => s.approvalStatus === 'Pending'),
    [data.students]
  );

  const rejectedStudents = useMemo(
    () => data.students.filter((s) => s.approvalStatus === 'Rejected'),
    [data.students]
  );

  const getCourseLabel = (cId: string) => {
    const c = data.courses.find((item) => item.id === cId);
    return c ? `${c.code} — ${c.name}` : '—';
  };

  return (
    <div className="space-y-6">
      {/* Pending Queue */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 sm:px-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              New Admission Approvals ({pendingStudents.length})
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Approving moves the student automatically into Students Details as Active.
            </p>
          </div>
          {pendingStudents.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              <Clock className="w-3.5 h-3.5" />
              {pendingStudents.length} Waiting Review
            </span>
          )}
        </div>

        {pendingStudents.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3.5">
              <Inbox className="w-6 h-6" />
            </div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              No pending admission requests
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              New requests submitted from the Student Portal admission form will appear here for approval.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingStudents.map((st) => (
              <div
                key={st.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display font-bold text-[#0F172A]">{st.name}</p>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                      Pending
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Course: <strong className="text-slate-800">{getCourseLabel(st.courseId)}</strong>
                  </p>
                  <p className="text-xs text-slate-500 font-mono-num">
                    Contact: {st.phone}
                    {st.email ? ` · ${st.email}` : ''} · Submitted {formatReadableDate(st.admissionDate)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onApproveStudent(st.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectStudent(st.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rejected Requests */}
      {rejectedStudents.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 sm:px-6 border-b border-slate-200 bg-slate-50">
            <h3 className="font-display text-sm font-bold text-slate-700">
              Rejected Requests ({rejectedStudents.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {rejectedStudents.map((st) => (
              <div
                key={st.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-slate-800">{st.name}</p>
                  <p className="text-xs text-slate-500 font-mono-num">
                    {st.phone} · {getCourseLabel(st.courseId)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onApproveStudent(st.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve Now
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
