import React, { useMemo, useState } from 'react';
import { Upload, Save, Trash2, Eye } from 'lucide-react';
import { AppData, CertificateConfig } from '../../types';
import { CertificateRenderer } from '../CertificateRenderer';

interface AdminCertificateSectionProps {
  data: AppData;
  onUpdateCertificateConfig: (config: CertificateConfig) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, description?: string) => void;
}

export const AdminCertificateSection: React.FC<AdminCertificateSectionProps> = ({
  data,
  onUpdateCertificateConfig,
  onNotify,
}) => {
  const [draft, setDraft] = useState<CertificateConfig>(data.certificateConfig);

  const approvedStudents = useMemo(
    () =>
      data.students
        .filter((s) => s.approvalStatus === 'Approved')
        .sort((a, b) => {
          if (a.courseStatus === 'Completed' && b.courseStatus !== 'Completed') return -1;
          if (a.courseStatus !== 'Completed' && b.courseStatus === 'Completed') return 1;
          return a.name.localeCompare(b.name);
        }),
    [data.students]
  );

  const defaultPreviewStudent = useMemo(
    () =>
      approvedStudents.find((s) => s.courseStatus === 'Completed') ||
      approvedStudents[0] ||
      data.students[0],
    [approvedStudents, data.students]
  );

  const [previewStudentId, setPreviewStudentId] = useState<string>(defaultPreviewStudent?.id || '');

  const previewStudent = useMemo(
    () => data.students.find((s) => s.id === previewStudentId) || defaultPreviewStudent,
    [data.students, previewStudentId, defaultPreviewStudent]
  );

  const previewCourse = useMemo(
    () => data.courses.find((c) => c.id === previewStudent?.courseId),
    [data.courses, previewStudent]
  );

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'isoBadgeDataUrl' | 'accreditationCrestDataUrl' | 'customBackgroundDataUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify('warning', 'Image File Too Large', 'Please choose an image under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : undefined;
      if (!result) return;
      setDraft((prev) => ({
        ...prev,
        [field]: result,
        ...(field === 'customBackgroundDataUrl' ? { templateMode: 'custom' as const } : {}),
      }));
      onNotify(
        'info',
        'Image Loaded',
        'Click "Save Official Template Settings" to apply across all certificates.'
      );
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCertificateConfig(draft);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Official Template Settings Form */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 h-fit no-print shadow-xs"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Official Certificate Template
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Matches the official JIT Computer Training Institute Portrait A4 certificate. Sequential Certificate Nos start after <strong className="font-mono-num">JITCTI 0111</strong>.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Template Mode</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, templateMode: 'official_jit' }))}
                className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  draft.templateMode !== 'custom'
                    ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Official JIT Frame
              </button>
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, templateMode: 'custom' }))}
                className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  draft.templateMode === 'custom'
                    ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Custom Background
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Institute Heading</label>
            <input
              type="text"
              required
              value={draft.instituteName}
              onChange={(e) => setDraft({ ...draft, instituteName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">ISO 9001:2015 Line</label>
            <input
              type="text"
              value={draft.isoLine}
              onChange={(e) => setDraft({ ...draft, isoLine: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Register Office Address</label>
            <textarea
              rows={2}
              value={draft.registerOffice}
              onChange={(e) => setDraft({ ...draft, registerOffice: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              QR Code Target (Phone / Portal URL)
            </label>
            <input
              type="text"
              value={draft.qrTargetUrl}
              onChange={(e) => setDraft({ ...draft, qrTargetUrl: e.target.value })}
              placeholder="tel:+918961260151"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Closing Message Line 1</label>
            <input
              type="text"
              value={draft.closingLine1}
              onChange={(e) => setDraft({ ...draft, closingLine1: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Closing Message Line 2</label>
            <input
              type="text"
              value={draft.closingLine2}
              onChange={(e) => setDraft({ ...draft, closingLine2: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {/* Static Seal & Crest Upload Slots */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700">Official Seals &amp; Crests (Optional Override)</p>

            <div className="flex items-center gap-2">
              <label className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                {draft.isoBadgeDataUrl ? 'Replace ISO 9001:2015 Badge' : 'Upload ISO 9001:2015 Badge'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'isoBadgeDataUrl')}
                  className="hidden"
                />
              </label>
              {draft.isoBadgeDataUrl && (
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, isoBadgeDataUrl: undefined }))}
                  aria-label="Reset ISO badge"
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg border border-slate-200"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                {draft.accreditationCrestDataUrl
                  ? 'Replace Scotland Crest'
                  : 'Upload Scotland Accredited Crest'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'accreditationCrestDataUrl')}
                  className="hidden"
                />
              </label>
              {draft.accreditationCrestDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, accreditationCrestDataUrl: undefined }))
                  }
                  aria-label="Reset Scotland crest"
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg border border-slate-200"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {draft.templateMode === 'custom' && (
              <div className="flex items-center gap-2">
                <label className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  {draft.customBackgroundDataUrl
                    ? 'Replace Custom Frame Image'
                    : 'Upload Custom A4 Background'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'customBackgroundDataUrl')}
                    className="hidden"
                  />
                </label>
                {draft.customBackgroundDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        customBackgroundDataUrl: undefined,
                        templateMode: 'official_jit',
                      }))
                    }
                    aria-label="Remove custom background"
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg border border-slate-200"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#0F172A] rounded-lg transition-colors"
          >
            <Save className="w-4 h-4" />
            Save Official Template Settings
          </button>
        </form>

        {/* Right Live Portrait A4 Preview & Downloader */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 no-print">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#1E3A8A]" />
              <h3 className="font-display text-base font-bold text-[#0F172A]">
                Live A4 Portrait Certificate Preview
              </h3>
            </div>
            {approvedStudents.length > 0 ? (
              <div className="flex items-center gap-2">
                <label htmlFor="preview-student" className="text-xs font-medium text-slate-500 whitespace-nowrap">
                  Student:
                </label>
                <select
                  id="preview-student"
                  value={previewStudent?.id || ''}
                  onChange={(e) => setPreviewStudentId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {approvedStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.courseStatus})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="text-xs text-slate-500">
                Sample Layout Preview
              </span>
            )}
          </div>

          <CertificateRenderer
            student={
              previewStudent || {
                id: 'template-placeholder',
                rollId: 'JIT-2026-101',
                name: 'Prasenjit Biswas',
                phone: '+91 8961260151',
                email: '',
                courseId: data.courses[0]?.id || '',
                admissionDate: new Date().toISOString().slice(0, 10),
                completionDate: new Date().toISOString().slice(0, 10),
                monthlyFee: 0,
                paidMonths: [],
                approvalStatus: 'Approved',
                courseStatus: 'Completed',
                certificateNo: 'JITCTI 0112',
                certificateDuration: '24 months',
                certificateGrade: 'A+',
                certificateIssuedYear: String(new Date().getFullYear()),
                scheduledDays: [],
                attendance: [],
                feeStatus: 'Paid',
                autoReminderEnabled: false,
                feeHistory: [],
                examPoints: 160,
                examHistory: [],
                mandatoryExamDue: false,
                notifications: [],
              }
            }
            course={previewCourse || data.courses[0]}
            config={draft}
            showActions={true}
            onActionSuccess={(msg) => onNotify('success', 'Certificate Ready', msg)}
          />
        </section>
      </div>
    </div>
  );
};
