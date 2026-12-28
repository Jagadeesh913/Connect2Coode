import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  MessageSquareText,
  Calendar,
  ArrowRight,
  Search,
  X,
  Briefcase,
  GraduationCap,
  Plus,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { openAuthModal } from '../../auth/redux/authSlice';
import { companyService } from '../../../services/companyService';
import { isRequestCanceled } from '../../../core/api/apiClient';
import { useReferenceGroup } from '../../references/hooks/useReferenceGroup';
import { useAccessibleDialog } from '../../../shared/hooks/useAccessibleDialog';
import { C2CSelect } from '../../../shared/components/ui/C2CSelect';
import { Pagination } from '../../../shared/components/ui/Pagination';
import { RequestStatus } from '../../../shared/components/ui/RequestStatus';
import { EmptyState } from '../../../shared/components/ui/EmptyState';
import { getActionableErrorMessage } from '../../../core/validation';
import { toast } from '@/shared/notifications/toast';
import type {
  CompanyExamExperienceItem,
  CompanyExamItem,
} from '../types/companyExam';

interface CompanyExperiencesSectionProps {
  companyId: number;
  companyName?: string;
  examId?: number;
  examOptions?: CompanyExamItem[];
  heading?: string;
  subtitle?: string;
  onTotalChange?: (total: number) => void;
}

const EXPERIENCE_PAGE_SIZE = 10;
const MIN_EXPERIENCE_LENGTH = 20;
const MAX_EXPERIENCE_LENGTH = 10000;

const formatExperienceDate = (raw: string): string => {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const getExperiencePreviewTitle = (text: string): string => {
  const firstLine = text
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  if (!firstLine) return 'Shared Experience';
  return firstLine.length > 90 ? `${firstLine.slice(0, 90).trim()}…` : firstLine;
};

export const CompanyExperiencesSection: React.FC<CompanyExperiencesSectionProps> = ({
  companyId,
  companyName,
  examId,
  examOptions = [],
  heading,
  subtitle,
  onTotalChange,
}) => {
  const dispatch = useAppDispatch();
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const {
    items: experienceTypes,
    loading: typesLoading,
    error: typesError,
  } = useReferenceGroup('EXPTYP');

  const [experiences, setExperiences] = useState<CompanyExamExperienceItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<number>(0);

  const [searchText, setSearchText] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [selectedTypeId, setSelectedTypeId] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [activeExperience, setActiveExperience] =
    useState<CompanyExamExperienceItem | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Share Experience Modal State
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [shareExamId, setShareExamId] = useState<string>('');
  const [shareTypeId, setShareTypeId] = useState<string>('');
  const [shareText, setShareText] = useState<string>('');
  const [shareError, setShareError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const shareDialogRef = useRef<HTMLDivElement>(null);

  useAccessibleDialog(
    Boolean(activeExperience),
    () => setActiveExperience(null),
    dialogRef
  );

  useAccessibleDialog(
    isShareOpen,
    () => {
      if (!submitting) setIsShareOpen(false);
    },
    shareDialogRef
  );

  // Debounce search input to avoid issuing redundant requests per keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  // Reset filters/page if parent company or exam changes
  useEffect(() => {
    setPage(1);
    setSelectedExamId('');
    setSelectedTypeId('');
    setSearchText('');
    setDebouncedSearch('');
    setActiveExperience(null);
    setIsShareOpen(false);
  }, [companyId, examId]);

  const effectiveExamIds = useMemo(() => {
    if (typeof examId === 'number' && Number.isSafeInteger(examId) && examId > 0) {
      return [examId];
    }
    const parsed = Number(selectedExamId);
    return Number.isSafeInteger(parsed) && parsed > 0 ? [parsed] : [];
  }, [examId, selectedExamId]);

  const effectiveTypeIds = useMemo(() => {
    const parsed = Number(selectedTypeId);
    return Number.isSafeInteger(parsed) && parsed > 0 ? [parsed] : [];
  }, [selectedTypeId]);

  useEffect(() => {
    if (!Number.isSafeInteger(companyId) || companyId <= 0) return;

    const controller = new AbortController();
    let active = true;

    async function loadExperiences() {
      setLoading(true);
      setError(null);
      try {
        const res = await companyService.getCompanyExamExperiences(
          {
            searchText: debouncedSearch,
            companies: [companyId],
            exams: effectiveExamIds,
            experienceTypes: effectiveTypeIds,
            pageRequestDto: {
              pageNumber: Math.max(0, page - 1),
              pageSize: EXPERIENCE_PAGE_SIZE,
              sortBy: 'createdAt',
              sortDirection: 'DESC',
            },
          },
          controller.signal
        );
        if (!active) return;
        const data = res.data;
        setExperiences(data.content);
        setTotalElements(data.totalElements);
        setTotalPages(Math.max(1, data.totalPages));
        if (
          !debouncedSearch &&
          effectiveExamIds.length === (examId ? 1 : 0) &&
          effectiveTypeIds.length === 0
        ) {
          onTotalChange?.(data.totalElements);
        }
      } catch (err: unknown) {
        if (!active || isRequestCanceled(err)) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to load candidate experiences.';
        setError(message);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadExperiences();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    companyId,
    debouncedSearch,
    effectiveExamIds,
    effectiveTypeIds,
    examId,
    onTotalChange,
    page,
    retry,
  ]);

  const handleOpenShareModal = () => {
    if (!isAuthenticated) {
      dispatch(openAuthModal({ mode: 'login' }));
      return;
    }
    setShareError(null);
    setShareExamId(
      examId ? String(examId) : examOptions[0] ? String(examOptions[0].id) : ''
    );
    setShareTypeId(experienceTypes[0] ? String(experienceTypes[0].id) : '');
    setShareText('');
    setIsShareOpen(true);
  };

  const handleSubmitExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const targetExamId = examId ?? Number(shareExamId);
    const targetTypeId = Number(shareTypeId);
    const trimmedText = shareText.trim();

    if (!Number.isSafeInteger(targetExamId) || targetExamId <= 0) {
      setShareError('Please select an exam.');
      return;
    }
    if (!Number.isSafeInteger(targetTypeId) || targetTypeId <= 0) {
      setShareError('Please select an experience type.');
      return;
    }
    if (trimmedText.length < MIN_EXPERIENCE_LENGTH) {
      setShareError(`Please share at least ${MIN_EXPERIENCE_LENGTH} characters.`);
      return;
    }

    setShareError(null);
    setSubmitting(true);
    try {
      await companyService.saveCompanyExamExperience({
        companyId,
        companyExamId: targetExamId,
        experienceType: { id: targetTypeId },
        experience: trimmedText,
      });
      toast.success('Experience shared successfully!');
      setIsShareOpen(false);
      setShareText('');
      setPage(1);
      setRetry((prev) => prev + 1);
    } catch (err: unknown) {
      setShareError(
        getActionableErrorMessage(err, 'Failed to submit experience. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const showExamFilter = !examId && examOptions.length > 0;
  const canShare = Boolean(examId || examOptions.length > 0);
  const isFiltered =
    Boolean(debouncedSearch) || Boolean(selectedTypeId) || Boolean(selectedExamId);

  return (
    <section className="space-y-5">
      {(heading || subtitle || canShare) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            {heading && (
              <div className="flex items-center gap-2.5">
                <MessageSquareText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {heading}
                </h2>
                {totalElements > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-800/70">
                    {totalElements}
                  </span>
                )}
              </div>
            )}
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                {subtitle}
              </p>
            )}
          </div>

          {canShare && (
            <button
              type="button"
              onClick={handleOpenShareModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-xs hover:shadow-md transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Share Experience</span>
            </button>
          )}
        </div>
      )}

      <div className="bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
        {/* Search & Filters Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 bg-slate-50 dark:bg-[#111A2E] border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-2.5">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              maxLength={120}
              placeholder="Search topics, rounds, or interview questions..."
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
              aria-label="Search experiences"
              className="w-full bg-transparent pl-7 pr-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <C2CSelect
              value={selectedTypeId}
              onChange={(val) => {
                setSelectedTypeId(val);
                setPage(1);
              }}
              disabled={typesLoading || Boolean(typesError)}
              options={[
                {
                  value: '',
                  label: typesError ? 'Types unavailable' : 'All Types',
                },
                ...experienceTypes.map((type) => ({
                  value: String(type.id),
                  label: type.refName,
                })),
              ]}
              align="right"
              ariaLabel="Filter experiences by type"
              className="w-full sm:w-48"
              buttonClassName="rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#111A2E] text-slate-900 dark:text-slate-200 hover:border-blue-500 focus:border-blue-500"
            />

            {showExamFilter && (
              <C2CSelect
                value={selectedExamId}
                onChange={(val) => {
                  setSelectedExamId(val);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'All Exams' },
                  ...examOptions.map((exam) => ({
                    value: String(exam.id),
                    label: exam.examName,
                  })),
                ]}
                align="right"
                ariaLabel="Filter experiences by exam"
                className="w-full sm:w-48"
                buttonClassName="rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#111A2E] text-slate-900 dark:text-slate-200 hover:border-blue-500 focus:border-blue-500"
              />
            )}
          </div>
        </div>

        <RequestStatus
          pending={loading}
          error={error}
          onRetry={() => setRetry((prev) => prev + 1)}
          label="Loading experiences…"
        />

        {/* Experiences List */}
        {!loading && !error && experiences.length === 0 ? (
          <EmptyState
            title={
              isFiltered
                ? 'No matching experiences found'
                : `No experiences shared yet${companyName ? ` for ${companyName}` : ''}`
            }
            description={
              isFiltered
                ? 'Try clearing your search or selecting a different filter.'
                : 'Be the first to share an exam or interview write-up to help other candidates prepare.'
            }
            actionText={!isFiltered && canShare ? 'Share Experience' : undefined}
            onAction={!isFiltered && canShare ? handleOpenShareModal : undefined}
            icon={<MessageSquareText className="w-10 h-10 text-slate-400" />}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {experiences.map((item) => {
              const isInterview = item.experienceType.refCode
                .toUpperCase()
                .includes('INTERVIEW');
              const formattedDate = formatExperienceDate(item.createdAt);
              const previewTitle = getExperiencePreviewTitle(item.experience);

              return (
                <article
                  key={item.id}
                  className="group flex flex-col justify-between p-5 rounded-2xl bg-slate-50/70 dark:bg-[#111A2E]/70 border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700/80 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          isInterview
                            ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/70'
                            : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70'
                        }`}
                      >
                        {isInterview ? (
                          <Briefcase className="w-3 h-3" />
                        ) : (
                          <GraduationCap className="w-3 h-3" />
                        )}
                        <span>{item.experienceType.refName}</span>
                      </span>

                      {formattedDate && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <Calendar className="w-3 h-3" />
                          <span>{formattedDate}</span>
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {previewTitle}
                      </h3>
                      <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mt-1">
                        {item.companyExamName}
                      </p>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line line-clamp-4 leading-relaxed">
                      {item.experience}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveExperience(item)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer transition-colors"
                    >
                      <span>Read Full Experience</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalElements={totalElements}
            pageSize={EXPERIENCE_PAGE_SIZE}
            itemLabel="experiences"
            disabled={loading}
            onPageChange={setPage}
          />
        )}
      </div>

      {/* Full Experience Reader Modal */}
      {activeExperience && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="experience-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setActiveExperience(null)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[85vh] flex flex-col bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/70">
                    {activeExperience.experienceType.refName}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {activeExperience.companyName} · {activeExperience.companyExamName}
                  </span>
                </div>
                <h3
                  id="experience-modal-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                >
                  {getExperiencePreviewTitle(activeExperience.experience)}
                </h3>
                {formatExperienceDate(activeExperience.createdAt) && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>Shared on {formatExperienceDate(activeExperience.createdAt)}</span>
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveExperience(null)}
                aria-label="Close experience details"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
              {activeExperience.experience}
            </div>

            <div className="p-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveExperience(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Experience Modal */}
      {isShareOpen && (
        <div
          ref={shareDialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-experience-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            if (!submitting) setIsShareOpen(false);
          }}
        >
          <form
            onSubmit={handleSubmitExperience}
            className="relative w-full max-w-xl max-h-[90vh] flex flex-col bg-white dark:bg-[#0D1322] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3
                  id="share-experience-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
                >
                  Share Experience{companyName ? ` — ${companyName}` : ''}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Help fellow candidates by sharing the exam pattern, coding questions, or interview rounds.
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsShareOpen(false)}
                aria-label="Close share experience dialog"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {!examId && examOptions.length > 0 && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="share-experience-exam"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    Recruitment Exam <span className="text-rose-500">*</span>
                  </label>
                  <C2CSelect
                    id="share-experience-exam"
                    value={shareExamId}
                    onChange={setShareExamId}
                    placeholder="Select Exam"
                    options={examOptions.map((exam) => ({
                      value: String(exam.id),
                      label: exam.examName,
                    }))}
                    ariaLabel="Select recruitment exam"
                    className="w-full"
                    buttonClassName="rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#111A2E] text-slate-900 dark:text-slate-200"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="share-experience-type"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                >
                  Experience Type <span className="text-rose-500">*</span>
                </label>
                <C2CSelect
                  id="share-experience-type"
                  value={shareTypeId}
                  onChange={setShareTypeId}
                  disabled={typesLoading || experienceTypes.length === 0}
                  placeholder={typesLoading ? 'Loading types…' : 'Select Experience Type'}
                  options={experienceTypes.map((type) => ({
                    value: String(type.id),
                    label: type.refName,
                  }))}
                  ariaLabel="Select experience type"
                  className="w-full"
                  buttonClassName="rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#111A2E] text-slate-900 dark:text-slate-200"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="share-experience-text"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    Your Experience <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {shareText.length}/{MAX_EXPERIENCE_LENGTH}
                  </span>
                </div>
                <textarea
                  id="share-experience-text"
                  rows={8}
                  maxLength={MAX_EXPERIENCE_LENGTH}
                  value={shareText}
                  onChange={(e) => setShareText(e.target.value)}
                  disabled={submitting}
                  placeholder={
                    'Example:\nTechnical Round\n1. Self Introduction.\n2. Coding question: ...\n\nHR Round\n1. Relocation & shift flexibility...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#111A2E] text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 resize-y"
                />
              </div>

              {shareError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {shareError}
                </p>
              )}
            </div>

            <div className="p-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsShareOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || typesLoading || experienceTypes.length === 0}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs hover:shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Submitting…' : 'Submit Experience'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
