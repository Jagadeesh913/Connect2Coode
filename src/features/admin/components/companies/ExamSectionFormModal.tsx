import React, { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { AdminModal } from '../AdminModal';
import { FormFieldError } from '../../../../shared/components/ui/FormFieldError';
import { C2CSelect } from '../../../../shared/components/ui/C2CSelect';
import { RequestStatus } from '../../../../shared/components/ui/RequestStatus';
import type { CompanyExamSectionItem } from '../../../companies/types/companyExam';
import {
  getCandidateParentSections,
  getNextSectionSequenceNumber,
  resolveSectionTypeIdForParent,
} from '../../../companies/utils/examSectionHierarchy';
import { ListTree, Clock, FileText, Award, Hash } from 'lucide-react';
import { useReferenceGroup } from '../../../references/hooks/useReferenceGroup';

export interface ExamSectionFormData {
  id: number | null;
  companyExamId: number;
  parentSectionId: number | null;
  sectionName: string;
  sectionTypeId: number;
  questionTypeId: number | null;
  questionCount: number | null;
  durationMinutes: number | null;
  totalMarks: number | null;
  sequenceNumber: number;
}

interface ExamSectionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: ExamSectionFormData) => Promise<void>;
  companyExamId: number;
  examName?: string;
  existingSections?: CompanyExamSectionItem[];
  initialData?: CompanyExamSectionItem | null;
  defaultParentId?: number | null;
  submitting?: boolean;
}

export const ExamSectionFormModal: React.FC<ExamSectionFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  companyExamId,
  examName,
  existingSections = [],
  initialData,
  defaultParentId = null,
  submitting = false,
}) => {
  const isEditing = Boolean(initialData && initialData.id);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    getValues,
    setValue,
    formState: { errors, dirtyFields },
  } = useForm<ExamSectionFormData>({
    defaultValues: {
      id: null,
      companyExamId,
      parentSectionId: null,
      sectionName: '',
      sectionTypeId: 0,
      questionTypeId: null,
      questionCount: null,
      durationMinutes: null,
      totalMarks: null,
      sequenceNumber: 1,
    },
  });

  useEffect(() => {
    register('sectionTypeId', {
      validate: (value) => Number(value) > 0 || 'Section classification is required',
    });
    register('parentSectionId');
    register('questionTypeId');
  }, [register]);
  const {
    items: sectionTypeReferences,
    loading: sectionTypesLoading,
    error: sectionTypesError,
    retry: retrySectionTypes,
  } = useReferenceGroup('EXAM SECTION TYPE', isOpen);
  const {
    items: questionTypeReferences,
    loading: questionTypesLoading,
    error: questionTypesError,
    retry: retryQuestionTypes,
  } = useReferenceGroup('QUESTION TYPE', isOpen);
  const sectionTypes = useMemo(
    () =>
      initialData?.sectionType &&
      !sectionTypeReferences.some((item) => item.id === initialData.sectionType.id)
        ? [initialData.sectionType, ...sectionTypeReferences]
        : sectionTypeReferences,
    [initialData?.sectionType, sectionTypeReferences]
  );
  const questionTypes = useMemo(
    () =>
      initialData?.questionType &&
      !questionTypeReferences.some((item) => item.id === initialData.questionType?.id)
        ? [initialData.questionType, ...questionTypeReferences]
        : questionTypeReferences,
    [initialData?.questionType, questionTypeReferences]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      reset({
        id: initialData.id ? Number(initialData.id) : null,
        companyExamId: initialData.companyExamId ? Number(initialData.companyExamId) : companyExamId,
        parentSectionId: initialData.parentSectionId ? Number(initialData.parentSectionId) : null,
        sectionName: initialData.sectionName || '',
        sectionTypeId: initialData.sectionType?.id || 0,
        questionTypeId: initialData.questionType?.id || null,
        questionCount: initialData.questionCount ?? null,
        durationMinutes: initialData.durationMinutes ?? null,
        totalMarks: initialData.totalMarks ?? null,
        sequenceNumber: initialData.sequenceNumber || 1,
      });
    } else {
      const resolvedParentId = defaultParentId ?? null;
      reset({
        id: null,
        companyExamId,
        parentSectionId: resolvedParentId,
        sectionName: '',
        sectionTypeId: 0,
        questionTypeId: null,
        questionCount: null,
        durationMinutes: null,
        totalMarks: null,
        sequenceNumber: getNextSectionSequenceNumber(existingSections, resolvedParentId),
      });
    }
  }, [isOpen, initialData, companyExamId, existingSections, defaultParentId, reset]);

  const toOptionalNonNegativeNumber = (value: number | null | undefined): number | null =>
    value !== null && value !== undefined && Number.isFinite(Number(value))
      ? Number(value)
      : null;

  const handleFormSubmit = (data: ExamSectionFormData) => {
    if (submitting) return;
    onSubmit({
      ...data,
      companyExamId: Number(companyExamId),
      parentSectionId: data.parentSectionId ? Number(data.parentSectionId) : null,
      sectionTypeId: Number(data.sectionTypeId),
      questionTypeId: data.questionTypeId ? Number(data.questionTypeId) : null,
      questionCount: toOptionalNonNegativeNumber(data.questionCount),
      durationMinutes: toOptionalNonNegativeNumber(data.durationMinutes),
      totalMarks: toOptionalNonNegativeNumber(data.totalMarks),
      sequenceNumber: Number(data.sequenceNumber) || 1,
    });
  };

  // Build ordered parent options while excluding the edited branch to prevent cycles.
  const candidateParents = useMemo(
    () => getCandidateParentSections(existingSections, initialData?.id),
    [existingSections, initialData?.id]
  );

  // Auto-select ROUND for top-level or SECTION for nested entries when opened or once references load.
  useEffect(() => {
    if (!isOpen || sectionTypes.length === 0) return;
    const currentSectionTypeId = Number(getValues('sectionTypeId'));
    if (currentSectionTypeId > 0) return;
    const resolvedId = resolveSectionTypeIdForParent(sectionTypes, getValues('parentSectionId'));
    if (resolvedId > 0) {
      setValue('sectionTypeId', resolvedId, { shouldValidate: true });
    }
  }, [isOpen, initialData, defaultParentId, sectionTypes, getValues, setValue]);

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Section #${initialData?.id}` : 'Add Exam Section / Round'}
      subtitle={examName ? `For Exam: ${examName}` : `Exam #${companyExamId}`}
      icon={<ListTree className="w-5 h-5 text-blue-600" />}
      maxWidth="lg"
      footer={
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-all cursor-pointer font-sans shadow-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit(handleFormSubmit)}
            disabled={submitting || sectionTypesLoading || questionTypesLoading || sectionTypes.length === 0}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs hover:shadow-md cursor-pointer font-sans disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting ? 'Saving...' : isEditing ? 'Update Section' : 'Save Section'}
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4 font-sans text-left">
        <RequestStatus
          pending={sectionTypesLoading || questionTypesLoading}
          error={sectionTypesError || questionTypesError}
          onRetry={() => {
            void retrySectionTypes();
            void retryQuestionTypes();
          }}
          label="Loading API reference types…"
        />
        {/* Section Name & Sequence */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-3 space-y-1.5">
            <label htmlFor="exam-section-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Section / Round Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="exam-section-name"
              type="text"
              {...register('sectionName', { required: 'Section name is required' })}
              placeholder="e.g. Cognitive Skills, SQL, Coding Round"
              className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition-all"
            />
            <FormFieldError error={errors.sectionName?.message} />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exam-section-sequence" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Sequence # <span className="text-rose-500">*</span>
            </label>
            <div className="relative flex items-center">
              <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                id="exam-section-sequence"
                type="number"
                min={1}
                {...register('sequenceNumber', {
                  required: 'Sequence # is required',
                  valueAsNumber: true,
                  min: { value: 1, message: 'Sequence # must be at least 1' },
                })}
                className="w-full pl-8 pr-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
            <FormFieldError error={errors.sequenceNumber?.message} />
          </div>
        </div>

        {/* Parent Round Selector (Hierarchy) */}
        <div className="space-y-1.5">
          <label htmlFor="exam-section-parent" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
            Parent Section / Round
          </label>
          {candidateParents.length === 0 ? (
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                -- None (Top-Level Assessment Round) --
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                {isEditing ? 'Top-Level Round' : 'Initial Round'}
              </span>
            </div>
          ) : (
            <C2CSelect
              id="exam-section-parent"
              value={watch('parentSectionId') !== null && watch('parentSectionId') !== undefined ? String(watch('parentSectionId')) : ''}
              onChange={(val) => {
                const nextParentId = val === '' ? null : Number(val);
                setValue('parentSectionId', nextParentId, { shouldValidate: true });
                const resolvedTypeId = resolveSectionTypeIdForParent(sectionTypes, nextParentId);
                if (resolvedTypeId > 0) {
                  setValue('sectionTypeId', resolvedTypeId, { shouldValidate: true });
                }
                if (!isEditing && !dirtyFields.sequenceNumber) {
                  setValue(
                    'sequenceNumber',
                    getNextSectionSequenceNumber(existingSections, nextParentId),
                    { shouldValidate: true }
                  );
                }
              }}
              options={[
                { value: '', label: '-- None (Top-Level Assessment Round) --' },
                ...candidateParents.map((parent) => ({
                  value: String(parent.section.id),
                  label: parent.label,
                })),
              ]}
              className="w-full"
              buttonClassName="w-full justify-between px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white"
            />
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {candidateParents.length === 0
              ? isEditing
                ? 'No other rounds or sections are available to act as a parent.'
                : 'No previous rounds exist in this exam yet. This entry will be created as a top-level assessment round.'
              : 'Select a round or section to add a child section beneath it.'}
          </p>
        </div>

        {/* Section Type & Question Type */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="exam-section-type" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Section Classification <span className="text-rose-500">*</span>
              </label>
              {sectionTypesError && (
                <button
                  type="button"
                  onClick={() => void retrySectionTypes()}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Retry loading
                </button>
              )}
            </div>
            <C2CSelect
              id="exam-section-type"
              value={watch('sectionTypeId') ? String(watch('sectionTypeId')) : '0'}
              onChange={(val) => {
                setValue('sectionTypeId', Number(val), { shouldValidate: true });
              }}
              options={[
                {
                  value: '0',
                  label: sectionTypesLoading
                    ? 'Loading classifications...'
                    : sectionTypesError
                    ? 'Failed to load options (click Retry)'
                    : '-- Select classification --',
                },
                ...sectionTypes.map((item) => ({
                  value: String(item.id),
                  label: item.refName,
                })),
              ]}
              disabled={sectionTypesLoading || sectionTypes.length === 0}
              busy={sectionTypesLoading}
              className="w-full"
              buttonClassName="w-full justify-between px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white"
            />
            {sectionTypesError && (
              <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium">
                {sectionTypesError}
              </p>
            )}
            <FormFieldError error={errors.sectionTypeId?.message} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="exam-section-question-type" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Question Type Focus
              </label>
              {questionTypesError && (
                <button
                  type="button"
                  onClick={() => void retryQuestionTypes()}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Retry loading
                </button>
              )}
            </div>
            <C2CSelect
              id="exam-section-question-type"
              value={watch('questionTypeId') !== null && watch('questionTypeId') !== undefined ? String(watch('questionTypeId')) : ''}
              onChange={(val) => {
                setValue('questionTypeId', val === '' ? null : Number(val), { shouldValidate: true });
              }}
              options={[
                {
                  value: '',
                  label: questionTypesLoading
                    ? 'Loading question types...'
                    : questionTypesError
                    ? 'Failed to load types (click Retry)'
                    : '-- General / Multi-disciplinary --',
                },
                ...questionTypes.map((item) => ({
                  value: String(item.id),
                  label: item.refName,
                })),
              ]}
              disabled={questionTypesLoading}
              busy={questionTypesLoading}
              className="w-full"
              buttonClassName="w-full justify-between px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white"
            />
            {questionTypesError && (
              <p className="text-[11px] text-rose-500 dark:text-rose-400 font-medium">
                {questionTypesError}
              </p>
            )}
          </div>
        </div>

        {/* Duration, Questions Count, Total Marks */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="exam-section-duration-minutes" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Duration (Minutes)
            </label>
            <div className="relative flex items-center">
              <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                id="exam-section-duration-minutes"
                type="number"
                min={0}
                {...register('durationMinutes', {
                  setValueAs: (v) => (v === '' ? null : Number(v)),
                  validate: (v) => v === null || v === undefined || (Number.isFinite(v) && v >= 0) || 'Must be 0 or greater',
                })}
                placeholder="e.g. 15"
                className="w-full pl-8 pr-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
            <FormFieldError error={errors.durationMinutes?.message} />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exam-section-question-count" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Question Count
            </label>
            <div className="relative flex items-center">
              <FileText className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                id="exam-section-question-count"
                type="number"
                min={0}
                {...register('questionCount', {
                  setValueAs: (v) => (v === '' ? null : Number(v)),
                  validate: (v) => v === null || v === undefined || (Number.isFinite(v) && v >= 0) || 'Must be 0 or greater',
                })}
                placeholder="e.g. 10"
                className="w-full pl-8 pr-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
            <FormFieldError error={errors.questionCount?.message} />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exam-section-total-marks" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Total Marks
            </label>
            <div className="relative flex items-center">
              <Award className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                id="exam-section-total-marks"
                type="number"
                min={0}
                {...register('totalMarks', {
                  setValueAs: (v) => (v === '' ? null : Number(v)),
                  validate: (v) => v === null || v === undefined || (Number.isFinite(v) && v >= 0) || 'Must be 0 or greater',
                })}
                placeholder="e.g. 10"
                className="w-full pl-8 pr-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
            <FormFieldError error={errors.totalMarks?.message} />
          </div>
        </div>
      </form>
    </AdminModal>
  );
};
