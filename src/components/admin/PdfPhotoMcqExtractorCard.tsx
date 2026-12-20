import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Save,
  X,
} from 'lucide-react';
import { CustomQuestion, QuizCategory } from '../../types';

const ALLOWED_EXTENSIONS = /\.(pdf|jpe?g|png|webp)$/i;
const MAX_FILE_BYTES = 13 * 1024 * 1024; // 13 MB raw limit (fits cleanly inside 20mb JSON limit)

const CATEGORY_OPTIONS: QuizCategory[] = [
  'Basic Computer',
  'Computer Hardware',
  'MS Office',
  'General Knowledge',
  'Googly / Logic',
];

function resolveMimeType(file: File): string {
  const lower = file.type.toLowerCase();
  if (
    lower === 'application/pdf' ||
    lower === 'image/jpeg' ||
    lower === 'image/png' ||
    lower === 'image/webp'
  ) {
    return lower;
  }
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  return '';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file from device.'));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface PdfPhotoMcqExtractorCardProps {
  savedQuestions: CustomQuestion[];
  onSaveAll: (items: CustomQuestion[]) => void;
  onDeleteSaved: (questionId: string) => void;
  onNotify: (
    type: 'success' | 'info' | 'warning' | 'error',
    title: string,
    description?: string
  ) => void;
}

export const PdfPhotoMcqExtractorCard: React.FC<PdfPhotoMcqExtractorCardProps> = ({
  savedQuestions,
  onSaveAll,
  onDeleteSaved,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [previewQuestions, setPreviewQuestions] = useState<CustomQuestion[]>([]);
  const [previewSourceName, setPreviewSourceName] = useState<string>('');
  const [bankExpanded, setBankExpanded] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const filteredSaved = useMemo(() => {
    if (categoryFilter === 'ALL') return savedQuestions;
    return savedQuestions.filter((q) => q.category === categoryFilter);
  }, [savedQuestions, categoryFilter]);

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    setExtractError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const mime = resolveMimeType(file);
    if (!mime && !ALLOWED_EXTENSIONS.test(file.name)) {
      setSelectedFile(null);
      setExtractError('Unsupported file format. Please upload a PDF, JPG, PNG, or WEBP file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setExtractError('File is too large. Please upload a PDF or image under 13 MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setExtractError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleExtract = async () => {
    if (!selectedFile) {
      onNotify(
        'warning',
        'Select a PDF or Photo First',
        'Choose a JPG, PNG, WEBP image or PDF document to generate MCQs.'
      );
      return;
    }

    const mimeType = resolveMimeType(selectedFile);
    if (!mimeType) {
      setExtractError('Could not detect a valid PDF/image MIME type for this file.');
      return;
    }

    setIsExtracting(true);
    setExtractError(null);

    try {
      const dataUrl = await readFileAsDataUrl(selectedFile);
      const response = await fetch('/api/extract-mcqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileDataBase64: dataUrl,
          mimeType,
          fileName: selectedFile.name,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        questions?: CustomQuestion[];
        error?: string;
        fileName?: string;
      };

      if (!response.ok) {
        const msg = payload.error || 'Could not extract MCQs from this file.';
        setExtractError(msg);
        onNotify('error', 'Extraction Failed', msg);
        return;
      }

      if (!Array.isArray(payload.questions) || payload.questions.length === 0) {
        const msg = 'No clear MCQs could be extracted from this file. Try a sharper photo or PDF.';
        setExtractError(msg);
        onNotify('warning', 'No Questions Found', msg);
        return;
      }

      setPreviewQuestions(payload.questions);
      setPreviewSourceName(payload.fileName || selectedFile.name);
      onNotify(
        'success',
        `Generated ${payload.questions.length} Bilingual MCQs`,
        'Review or delete unwanted questions below, then click Save All to Question Bank.'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Network error while sending file for extraction.';
      setExtractError(msg);
      onNotify('error', 'Extraction Error', msg);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleDeletePreviewItem = (id: string) => {
    setPreviewQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const handleSaveAllPreview = () => {
    if (previewQuestions.length === 0) return;
    onSaveAll(previewQuestions);
    setPreviewQuestions([]);
    setPreviewSourceName('');
    clearSelectedFile();
    setBankExpanded(true);
  };

  const isPdfSelected = selectedFile
    ? resolveMimeType(selectedFile) === 'application/pdf'
    : false;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-900 shrink-0" />
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Generate MCQs from PDF / Photo
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Upload a study note PDF or question paper photo (JPG, PNG, WEBP) to auto-generate bilingual (English &amp; বাংলা) MCQs with explanations.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-900 whitespace-nowrap self-start sm:self-auto font-mono-num">
          Saved Custom Questions: {savedQuestions.length}
        </span>
      </div>

      {/* File Upload + Extract Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,image/jpeg,image/png,image/webp"
          onChange={handleFilePicked}
          className="hidden"
          aria-label="Upload PDF or photo for MCQ generation"
        />

        <div className="flex-1 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 min-w-0">
          {selectedFile ? (
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  isPdfSelected
                    ? 'bg-red-100 text-red-700'
                    : 'bg-blue-100 text-blue-800'
                }`}
              >
                {isPdfSelected ? (
                  <FileText className="w-5 h-5" />
                ) : (
                  <ImageIcon className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-slate-500 font-mono-num">
                  {isPdfSelected ? 'PDF Document' : 'Image File'} · {formatFileSize(selectedFile.size)}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-500 flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800">
                  Choose a PDF or Photo
                </p>
                <p className="text-xs text-slate-500">
                  Supports PDF, JPG, PNG, WEBP (up to 13 MB)
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {selectedFile && !isExtracting && (
              <button
                type="button"
                onClick={clearSelectedFile}
                aria-label="Clear selected file"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              disabled={isExtracting}
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              {selectedFile ? 'Change File' : 'Browse File'}
            </button>
          </div>
        </div>

        <button
          type="button"
          disabled={!selectedFile || isExtracting}
          onClick={() => void handleExtract()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          {isExtracting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Reading &amp; Generating...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate &amp; Save Questions
            </>
          )}
        </button>
      </div>

      {/* Inline Error Alert */}
      {extractError && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <p className="min-w-0 flex-1">{extractError}</p>
        </div>
      )}

      {/* Preview List Before Saving to Cloud */}
      {previewQuestions.length > 0 && (
        <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 bg-emerald-50 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-display font-bold text-sm text-emerald-950">
                Preview Extracted Questions ({previewQuestions.length})
              </p>
              <p className="text-xs text-emerald-800 truncate">
                Source: {previewSourceName || 'Uploaded file'} · Delete any unwanted question before saving.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPreviewQuestions([]);
                  setPreviewSourceName('');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={handleSaveAllPreview}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Save All to Question Bank
              </button>
            </div>
          </div>

          <div className="divide-y divide-emerald-100 max-h-[520px] overflow-y-auto bg-white">
            {previewQuestions.map((q, idx) => (
              <div key={q.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-bold text-blue-900">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {q.category}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{q.questionEn}</p>
                    <p className="text-xs font-medium text-slate-600">{q.questionBn}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeletePreviewItem(q.id)}
                    aria-label="Remove preview question"
                    className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {q.optionsEn.map((optEn, optIdx) => {
                    const isCorrect = optIdx === q.correctIndex;
                    return (
                      <div
                        key={optIdx}
                        className={`px-2.5 py-1.5 rounded-lg border ${
                          isCorrect
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <div className="flex items-start gap-1.5">
                          <span className="font-mono-num font-bold shrink-0">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          <div className="min-w-0">
                            <p className="leading-snug">{optEn}</p>
                            {q.optionsBn[optIdx] && q.optionsBn[optIdx] !== optEn && (
                              <p className="text-[11px] opacity-80 leading-snug">
                                {q.optionsBn[optIdx]}
                              </p>
                            )}
                          </div>
                          {isCorrect && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 ml-auto mt-0.5" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 space-y-0.5">
                  <p>
                    <strong className="text-slate-800">Explanation:</strong> {q.explanationEn}
                  </p>
                  <p>
                    <strong className="text-slate-800">ব্যাখ্যা:</strong> {q.explanationBn}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Saved Custom Questions Manager */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setBankExpanded((prev) => !prev)}
            className="flex items-center gap-2 text-sm font-bold text-slate-900"
          >
            {bankExpanded ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
            <span>Saved Custom Questions ({savedQuestions.length})</span>
          </button>

          {savedQuestions.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter saved custom questions by category"
              className="px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="ALL">All Categories ({savedQuestions.length})</option>
              {CATEGORY_OPTIONS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat} ({savedQuestions.filter((q) => q.category === cat).length})
                </option>
              ))}
            </select>
          )}
        </div>

        {bankExpanded &&
          (savedQuestions.length === 0 ? (
            <div className="px-6 py-8 text-center text-xs sm:text-sm text-slate-500">
              No custom questions saved yet. Upload a PDF or photo above to build your cloud bilingual question bank.
            </div>
          ) : filteredSaved.length === 0 ? (
            <div className="px-6 py-6 text-center text-xs text-slate-500">
              No saved questions in "{categoryFilter}".
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
              {filteredSaved.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-3.5 sm:px-4 flex items-start justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-num text-[11px] font-bold text-blue-900">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        {q.category}
                      </span>
                      {q.sourceFileName && (
                        <span className="text-[10px] text-slate-500 truncate max-w-[180px]">
                          {q.sourceFileName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900">
                      {q.questionEn}
                    </p>
                    <p className="text-xs text-slate-600">{q.questionBn}</p>
                    <p className="text-[11px] text-emerald-800 font-medium">
                      Ans ({String.fromCharCode(65 + q.correctIndex)}):{' '}
                      {q.optionsEn[q.correctIndex]}
                      {q.optionsBn[q.correctIndex] &&
                      q.optionsBn[q.correctIndex] !== q.optionsEn[q.correctIndex]
                        ? ` / ${q.optionsBn[q.correctIndex]}`
                        : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteSaved(q.id)}
                    aria-label="Delete saved custom question"
                    className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          ))}
      </div>
    </section>
  );
};
