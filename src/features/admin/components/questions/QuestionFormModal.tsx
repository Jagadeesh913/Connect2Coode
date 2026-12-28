import { RequestStatus } from '../../../../shared/components/ui/RequestStatus';
import React, { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { AdminModal } from '../AdminModal';
import { AdminBadge } from '../AdminBadge';
import { C2CSelect } from '../../../../shared/components/ui/C2CSelect';
import { QuestionPayload, QuestionHint, QuestionTestCase } from '../../../../services/questionService';
import type { CompanyItem } from '../../../../services/admin/adminCompanyService';
import { toast } from '@/shared/notifications/toast';
import { adminQuestionSchema, AdminQuestionFormData } from '../../../../core/validation';
import { FormFieldError } from '../../../../shared/components/ui/FormFieldError';
import {
  extractTestCasesFromProblem,
  extractConstraintsFromDescription,
  resolveTestCaseType,
  reconcileTestCasesWithReferenceTypes,
  validateTestCase,
} from '../../utils/testCaseUtils';
import { Code2, Building2, Plus, Trash2, X, Calendar, Globe } from 'lucide-react';
import { useReferenceGroup } from '../../../references/hooks/useReferenceGroup';
import type { ReferenceItem } from '../../../../core/types/domain';

export type QuestionFormData = AdminQuestionFormData & {
  questionHints?: QuestionHint[];
  testCases?: QuestionTestCase[];
  companies?: CompanyItem[];
};
type QuestionFormInput = z.input<typeof adminQuestionSchema> & {
  questionHints?: QuestionHint[];
  testCases?: QuestionTestCase[];
  companies?: CompanyItem[];
};

interface QuestionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: QuestionFormData) => Promise<void>;
  initialData?: QuestionPayload | null;
  submitting?: boolean;
  companyOptions: CompanyItem[];
  companyOptionsLoading: boolean;
  companyOptionsError: string | null;
  onRetryCompanyOptions: () => void;
}

export const QuestionFormModal: React.FC<QuestionFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  submitting = false,
  companyOptions,
  companyOptionsLoading,
  companyOptionsError,
  onRetryCompanyOptions,
}) => {
  const isEditing = Boolean(initialData?.id);
  const [activeTab, setActiveTab] = useState<'METADATA' | 'TESTCASES'>('METADATA');

  // Dynamic Reference Libraries fetched from the shared Redux-backed API cache.
  const difficultyQuery = useReferenceGroup('DIFF', isOpen);
  const topicQuery = useReferenceGroup('TOPIC', isOpen);
  const qpfQuery = useReferenceGroup('QPF', isOpen);
  const testCaseTypeQuery = useReferenceGroup('TESTCASETYPE', isOpen);
  const difficulties = difficultyQuery.items;
  const topics = topicQuery.items;
  const qpfs = qpfQuery.items;
  const testCaseTypes = testCaseTypeQuery.items;
  const allCompanies = companyOptions;
  const [selectedCompanies, setSelectedCompanies] = useState<CompanyItem[]>([]);

  // Question Hints State
  const [hints, setHints] = useState<QuestionHint[]>([]);

  // Inline Test Cases State
  const [testCases, setTestCases] = useState<QuestionTestCase[]>([
    {
      input: '',
      expectedOutput: '',
      explanation: '',
      isHidden: false,
      displayOrder: 1,
      typeRefGroupCode: 'TESTCASETYPE',
      typeRefCode: '',
      typeRefName: '',
    },
  ]);
  const [testCaseErrors, setTestCaseErrors] = useState<Record<number, { input?: string; expectedOutput?: string; typeRefCode?: string }>>({});

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    clearErrors,
    watch,
    formState: { errors },
  } = useForm<QuestionFormInput, unknown, QuestionFormData>({
    resolver: zodResolver(adminQuestionSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      id: null,
      difficultyRefGroupCode: 'DIFF',
      difficultyRefCode: '',
      difficultyRefName: '',
      topicRefGroupCode: null,
      topicRefCode: '',
      topicRefName: '',
      qpfRefGroupCode: null,
      qpfRefCode: '',
      qpfRefName: '',
      timeLimit: undefined,
      memoryLimit: undefined,
      isOwnProblem: true,
      isActive: true,
      askedDate: '',
    },
  });

  const referenceLoading =
    companyOptionsLoading ||
    difficultyQuery.loading ||
    topicQuery.loading ||
    qpfQuery.loading ||
    testCaseTypeQuery.loading;
  const referenceError =
    companyOptionsError ||
    difficultyQuery.error ||
    topicQuery.error ||
    qpfQuery.error ||
    testCaseTypeQuery.error;

  const initializedFormIdentity = useRef<string | null>(null);

  // Initialize once per modal session. Reference retries must never reset dirty fields.
  useEffect(() => {
    if (!isOpen) {
      initializedFormIdentity.current = null;
      setTestCaseErrors({});
      return;
    }
    const formIdentity = initialData?.id == null ? 'create' : `edit:${initialData.id}`;
    if (initializedFormIdentity.current === formIdentity) return;
    initializedFormIdentity.current = formIdentity;

    if (initialData) {
      const initRec = initialData as unknown as Record<string, unknown> | null;
      const diffName = (
        initialData.difficultyRefName ||
        (initRec?.difficultyName as string | undefined) ||
        (initRec?.difficulty as string | undefined) ||
        ''
      ).toLowerCase();
      const matchedDiff = difficulties.find(
        (d) =>
          (initialData.difficultyRefCode && d.refCode === initialData.difficultyRefCode) ||
          initRec?.difficultyId === d.id ||
          (diffName && d.refName.toLowerCase() === diffName) ||
          (diffName && d.refCode.toLowerCase() === diffName)
      );

      const topicName = (
        initialData.topicRefName ||
        (initRec?.topicName as string | undefined) ||
        (initRec?.category as string | undefined) ||
        (initRec?.topic as string | undefined) ||
        ''
      ).toLowerCase();
      const hasInitialTopic = Boolean(initialData.topicRefCode || initRec?.topicId || topicName);
      const matchedTopic = hasInitialTopic
        ? topics.find(
            (t) =>
              (initialData.topicRefCode && t.refCode === initialData.topicRefCode) ||
              initRec?.topicId === t.id ||
              (topicName && t.refName.toLowerCase() === topicName) ||
              (topicName && t.refCode.toLowerCase() === topicName)
          )
        : undefined;

      const platformObj =
        initialData.questionPlatform && typeof initialData.questionPlatform === 'object'
          ? initialData.questionPlatform
          : null;
      const platformString =
        typeof initialData.questionPlatform === 'string'
          ? initialData.questionPlatform
          : '';
      const qpfCode = initialData.qpfRefCode || platformObj?.refCode || '';
      const qpfGroupCode = initialData.qpfRefGroupCode || platformObj?.refGroupCode || null;
      const qpfName = (
        initialData.qpfRefName ||
        platformObj?.refName ||
        platformString ||
        (initRec?.platformName as string | undefined) ||
        (initRec?.platform as string | undefined) ||
        ''
      ).toLowerCase().trim();
      const hasInitialPlatform = Boolean(qpfCode || qpfName);
      const matchedQpf = hasInitialPlatform
        ? qpfs.find(
            (q) =>
              (qpfCode && q.refCode.toUpperCase() === qpfCode.toUpperCase()) ||
              (qpfName && q.refName.toLowerCase() === qpfName) ||
              (qpfName && q.refCode.toLowerCase() === qpfName) ||
              (qpfName && (qpfName.includes(q.refName.toLowerCase()) || q.refName.toLowerCase().includes(qpfName)))
          )
        : undefined;

      const resolvedTimeLimit =
        initialData.timeLimit !== undefined && initialData.timeLimit !== null
          ? initialData.timeLimit
          : initialData.timeLimitSeconds !== undefined && initialData.timeLimitSeconds !== null
          ? initialData.timeLimitSeconds
          : undefined;
      const resolvedMemoryLimit =
        initialData.memoryLimit !== undefined && initialData.memoryLimit !== null
          ? initialData.memoryLimit
          : initialData.memoryLimitMb !== undefined && initialData.memoryLimitMb !== null
          ? initialData.memoryLimitMb
          : undefined;

      reset({
        id: initialData.id,
        title: initialData.title || '',
        description: initialData.description || '',
        constraints: initialData.constraints || extractConstraintsFromDescription(initialData.description),
        inputFormat: initialData.inputFormat || '',
        outputFormat: initialData.outputFormat || '',
        timeLimit: resolvedTimeLimit,
        memoryLimit: resolvedMemoryLimit,
        difficultyRefGroupCode: matchedDiff?.refGroupCode || initialData.difficultyRefGroupCode || 'DIFF',
        difficultyRefCode: matchedDiff?.refCode || initialData.difficultyRefCode || '',
        difficultyRefName: matchedDiff?.refName || initialData.difficultyRefName || '',
        topicRefGroupCode: hasInitialTopic ? (matchedTopic?.refGroupCode || initialData.topicRefGroupCode || 'TOPIC') : null,
        topicRefCode: hasInitialTopic ? (matchedTopic?.refCode || initialData.topicRefCode || '') : '',
        topicRefName: hasInitialTopic ? (matchedTopic?.refName || initialData.topicRefName || '') : '',
        qpfRefGroupCode: hasInitialPlatform ? (matchedQpf?.refGroupCode || qpfGroupCode || 'QPF') : null,
        qpfRefCode: hasInitialPlatform ? (matchedQpf?.refCode || qpfCode) : '',
        qpfRefName: hasInitialPlatform ? (matchedQpf?.refName || initialData.qpfRefName || platformObj?.refName || platformString || '') : '',
        leetCodeUrl: initialData.leetCodeUrl || '',
        gfgUrl: initialData.gfgUrl || '',
        hackerRankUrl: initialData.hackerRankUrl || '',
        isOwnProblem: initialData.isOwnProblem ?? true,
        isActive: initialData.isActive ?? true,
        askedDate: initialData.askedDate ? initialData.askedDate.split('T')[0] : '',
      });

      setHints(
        Array.isArray(initialData.questionHints) && initialData.questionHints.length > 0
          ? initialData.questionHints.map((h: unknown) => {
              const hRec = h as { id?: number | null; hintText?: string; hint?: string };
              return {
                id: hRec.id ?? null,
                hintText: hRec.hintText || hRec.hint || '',
              };
            })
          : []
      );

      if (Array.isArray(initialData.companies)) {
        const mapped = initialData.companies
          .map((c: unknown) => {
            const cRec = c as { id?: string | number | null; name?: string; companyName?: string } | null;
            const cName = typeof c === 'object' && c !== null ? cRec?.name || cRec?.companyName || '' : String(c).trim();
            if (!cName) return null;
            const found = allCompanies.find((ac) => ac.name.toLowerCase() === cName.toLowerCase());
            return (
              found || {
                id: typeof c === 'object' && cRec?.id ? cRec.id : null,
                name: cName,
              }
            );
          })
          .filter((c): c is { id?: string | number | null; name: string } => c !== null);
        setSelectedCompanies(mapped);
      } else {
        setSelectedCompanies([]);
      }

      const isExternalInit = initialData.isOwnProblem === false;
      const resolvedTestCases = isExternalInit
        ? []
        : extractTestCasesFromProblem(initialData, testCaseTypes);
      setTestCases(
        isExternalInit
          ? []
          : testCaseTypes.length > 0
          ? reconcileTestCasesWithReferenceTypes(resolvedTestCases, testCaseTypes)
          : resolvedTestCases
      );
    } else {
      const defaultDiff = difficulties[0];

      reset({
        id: null,
        title: '',
        description: '',
        constraints: '',
        inputFormat: '',
        outputFormat: '',
        timeLimit: undefined,
        memoryLimit: undefined,
        difficultyRefGroupCode: defaultDiff?.refGroupCode || 'DIFF',
        difficultyRefCode: defaultDiff?.refCode || '',
        difficultyRefName: defaultDiff?.refName || '',
        topicRefGroupCode: null,
        topicRefCode: '',
        topicRefName: '',
        qpfRefGroupCode: null,
        qpfRefCode: '',
        qpfRefName: '',
        leetCodeUrl: '',
        gfgUrl: '',
        hackerRankUrl: '',
        isOwnProblem: true,
        isActive: true,
        askedDate: '',
      });
      setHints([]);
      setSelectedCompanies([]);
      const defaultCreateType = resolveTestCaseType(testCaseTypes, false);
      setTestCases([
        {
          input: '',
          expectedOutput: '',
          explanation: '',
          isHidden: false,
          displayOrder: 1,
          typeRefGroupCode: defaultCreateType?.refGroupCode || 'TESTCASETYPE',
          typeRefCode: defaultCreateType?.refCode || '',
          typeRefName: defaultCreateType?.refName || '',
        },
      ]);
    }
    setActiveTab('METADATA');
  }, [isOpen, initialData, difficulties, topics, qpfs, allCompanies, testCaseTypes, reset]);

  // Fill unresolved reference fields after options arrive without touching user-entered content.
  useEffect(() => {
    if (!isOpen) return;

    const resolveReference = (
      options: ReferenceItem[],
      codeField: 'difficultyRefCode' | 'topicRefCode' | 'qpfRefCode',
      groupField: 'difficultyRefGroupCode' | 'topicRefGroupCode' | 'qpfRefGroupCode',
      nameField: 'difficultyRefName' | 'topicRefName' | 'qpfRefName',
      fallbackName: string,
      defaultGroup: string,
      fallbackId?: unknown
    ) => {
      if (getValues(codeField) || options.length === 0) return;
      const numericFallbackId =
        typeof fallbackId === 'number' && Number.isFinite(fallbackId)
          ? fallbackId
          : undefined;
      const normalized = fallbackName.toLowerCase().trim();
      const match = options.find((item) =>
        (numericFallbackId !== undefined && item.id === numericFallbackId) ||
        (normalized && (item.refName.toLowerCase() === normalized || item.refCode.toLowerCase() === normalized))
      ) || (!initialData && codeField !== 'qpfRefCode' && codeField !== 'topicRefCode' ? options[0] : undefined);
      if (!match) return;
      setValue(groupField, match.refGroupCode || defaultGroup, { shouldDirty: false });
      setValue(codeField, match.refCode, { shouldDirty: false });
      setValue(nameField, match.refName, { shouldDirty: false });
    };

    const initRec = initialData as Record<string, unknown> | null;
    resolveReference(
      difficulties,
      'difficultyRefCode',
      'difficultyRefGroupCode',
      'difficultyRefName',
      initialData?.difficultyRefName || (initRec?.difficultyName as string | undefined) || (initRec?.difficulty as string | undefined) || '',
      'DIFF',
      initRec?.difficultyId
    );
    resolveReference(
      topics,
      'topicRefCode',
      'topicRefGroupCode',
      'topicRefName',
      initialData?.topicRefName || (initRec?.topicName as string | undefined) || (initRec?.topic as string | undefined) || '',
      'TOPIC',
      initRec?.topicId
    );
    const initialPlatformObj =
      initialData?.questionPlatform && typeof initialData.questionPlatform === 'object'
        ? initialData.questionPlatform
        : null;
    const initialPlatformStr =
      typeof initialData?.questionPlatform === 'string'
        ? initialData.questionPlatform
        : '';
    resolveReference(
      qpfs,
      'qpfRefCode',
      'qpfRefGroupCode',
      'qpfRefName',
      initialData?.qpfRefName ||
        initialPlatformObj?.refName ||
        initialPlatformObj?.refCode ||
        initialPlatformStr ||
        (initRec?.platformName as string | undefined) ||
        '',
      'QPF',
      initialPlatformObj?.id
    );

    if (allCompanies.length > 0) {
      setSelectedCompanies((current) => current.map((selected) =>
        allCompanies.find((company) => company.name.toLowerCase() === selected.name.toLowerCase()) || selected
      ));
    }
    if (testCaseTypes.length > 0) {
      setTestCases((current) => reconcileTestCasesWithReferenceTypes(current, testCaseTypes));
    }
  }, [isOpen, initialData, difficulties, topics, qpfs, allCompanies, testCaseTypes, getValues, setValue]);

  const isOwnProblem = watch('isOwnProblem') ?? true;

  useEffect(() => {
    if (!isOwnProblem && activeTab === 'TESTCASES') {
      setActiveTab('METADATA');
    }
  }, [isOwnProblem, activeTab]);

  const handleDifficultySelect = (selectedCode: string) => {
    const match = difficulties.find((d) => d.refCode === selectedCode);
    if (match) {
      setValue('difficultyRefGroupCode', match.refGroupCode || 'DIFF');
      setValue('difficultyRefCode', match.refCode);
      setValue('difficultyRefName', match.refName);
    }
  };

  const handleTopicSelect = (selectedCode: string) => {
    if (!selectedCode) {
      setValue('topicRefGroupCode', null, { shouldDirty: true });
      setValue('topicRefCode', '', { shouldDirty: true });
      setValue('topicRefName', '', { shouldDirty: true });
      return;
    }
    const match = topics.find((t) => t.refCode === selectedCode);
    if (match) {
      setValue('topicRefGroupCode', match.refGroupCode || 'TOPIC', { shouldDirty: true });
      setValue('topicRefCode', match.refCode, { shouldDirty: true });
      setValue('topicRefName', match.refName, { shouldDirty: true });
    }
  };

  const handleQpfSelect = (selectedCode: string) => {
    if (!selectedCode) {
      setValue('qpfRefGroupCode', null, { shouldDirty: true });
      setValue('qpfRefCode', '', { shouldDirty: true });
      setValue('qpfRefName', '', { shouldDirty: true });
      return;
    }
    const match = qpfs.find((q) => q.refCode === selectedCode);
    if (match) {
      setValue('qpfRefGroupCode', match.refGroupCode || 'QPF', { shouldDirty: true });
      setValue('qpfRefCode', match.refCode, { shouldDirty: true });
      setValue('qpfRefName', match.refName, { shouldDirty: true });
    }
  };

  const handleAddHint = () => {
    setHints((prev) => [...prev, { id: null, hintText: '' }]);
  };

  const handleRemoveHint = (index: number) => {
    setHints((prev) => prev.filter((_, i) => i !== index));
  };

  const handleHintChange = (index: number, text: string) => {
    setHints((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], hintText: text };
      return updated;
    });
  };

  const handleSelectCompanyFromDropdown = (val: string) => {
    if (!val) return;
    const match = allCompanies.find((c) => String(c.id) === val || c.name.toLowerCase() === val.toLowerCase());
    if (match && !selectedCompanies.some((c) => (c.id && c.id === match.id) || c.name.toLowerCase() === match.name.toLowerCase())) {
      setSelectedCompanies((prev) => [...prev, match]);
    }
  };

  const handleRemoveCompany = (company: CompanyItem) => {
    setSelectedCompanies((current) => current.filter((candidate) =>
      candidate.name.toLowerCase() !== company.name.toLowerCase()
    ));
  };

  const handleAddTestCase = () => {
    const defaultType = resolveTestCaseType(testCaseTypes, false);
    setTestCases((prev) => [
      ...prev,
      {
        input: '',
        expectedOutput: '',
        explanation: '',
        isHidden: false,
        displayOrder: prev.length + 1,
        typeRefGroupCode: defaultType?.refGroupCode || 'TESTCASETYPE',
        typeRefCode: defaultType?.refCode || '',
        typeRefName: defaultType?.refName || '',
      },
    ]);
  };

  const handleRemoveTestCase = (index: number) => {
    if (testCases.length === 1) {
      toast.error('At least one testcase is required.');
      return;
    }
    setTestCases((prev) => prev.filter((_, i) => i !== index));
    setTestCaseErrors((prev) => {
      const next: Record<number, { input?: string; expectedOutput?: string; typeRefCode?: string }> = {};
      Object.entries(prev).forEach(([key, value]) => {
        const idx = Number(key);
        if (idx < index) next[idx] = value;
        else if (idx > index) next[idx - 1] = value;
      });
      return next;
    });
  };

  const handleTestCaseChange = <K extends keyof QuestionTestCase>(index: number, field: K, value: QuestionTestCase[K]) => {
    setTestCases((prev) => {
      const updated = [...prev];
      const target = { ...updated[index], [field]: value };

      if (field === 'typeRefCode') {
        const matched = testCaseTypes.find((t) => t.refCode === value);
        target.typeRefCode = (value as string) || '';
        target.typeRefGroupCode = matched?.refGroupCode || 'TESTCASETYPE';
        target.typeRefName = matched?.refName || '';
        if (matched?.refCode === 'SAMPLE' || matched?.refCode.toLowerCase().includes('sample')) {
          target.isHidden = false;
        } else if (
          matched?.refCode === 'NECESSARY' ||
          matched?.refCode.toLowerCase().includes('necessary') ||
          matched?.refCode.toLowerCase().includes('hidden')
        ) {
          target.isHidden = true;
        }
      }
      if (field === 'isHidden') {
        const isHidden = Boolean(value);
        target.isHidden = isHidden;
        const currentCode = target.typeRefCode?.toUpperCase();
        const isCurrentlySample = currentCode === 'SAMPLE';
        const isCurrentlyHidden = currentCode === 'NECESSARY' || currentCode === 'HIDDEN';
        if (isHidden && isCurrentlySample) {
          const hiddenOption = resolveTestCaseType(testCaseTypes, true);
          if (hiddenOption) {
            target.typeRefCode = hiddenOption.refCode;
            target.typeRefGroupCode = hiddenOption.refGroupCode || 'TESTCASETYPE';
            target.typeRefName = hiddenOption.refName;
          }
        } else if (!isHidden && isCurrentlyHidden) {
          const sampleOption = resolveTestCaseType(testCaseTypes, false);
          if (sampleOption) {
            target.typeRefCode = sampleOption.refCode;
            target.typeRefGroupCode = sampleOption.refGroupCode || 'TESTCASETYPE';
            target.typeRefName = sampleOption.refName;
          }
        }
      }

      updated[index] = target;
      return updated;
    });

    if (field === 'input' || field === 'expectedOutput' || field === 'typeRefCode') {
      setTestCaseErrors((prev) => {
        const current = { ...prev[index] };
        if (field === 'input' && typeof value === 'string' && value.trim()) delete current.input;
        if (field === 'expectedOutput' && typeof value === 'string' && value.trim()) delete current.expectedOutput;
        if (field === 'typeRefCode' && typeof value === 'string' && value.trim()) delete current.typeRefCode;
        if (Object.keys(current).length === 0) {
          const next = { ...prev };
          delete next[index];
          return next;
        }
        return { ...prev, [index]: current };
      });
    }
  };

  const handleFormSubmit = (data: QuestionFormData) => {
    const isNew = !data.id;
    const finalIsActive = isNew ? (data.isActive !== false) : (data.isActive ?? true);
    const isOwn = data.isOwnProblem === true;

    let sanitizedTestCases: QuestionTestCase[] = [];

    if (isOwn) {
      if (testCaseTypes.length === 0) {
        setActiveTab('TESTCASES');
        toast.error('Test case taxonomy options are loading or unavailable. Please retry.');
        return;
      }

      // Validate test cases for native problems
      const newErrors: Record<number, { input?: string; expectedOutput?: string; typeRefCode?: string }> = {};
      let hasError = false;
      for (let i = 0; i < testCases.length; i++) {
        const tc = testCases[i];
        const tcErr = validateTestCase(tc, testCaseTypes);
        if (tcErr) {
          newErrors[i] = tcErr;
          hasError = true;
        }
      }

      if (hasError) {
        setTestCaseErrors(newErrors);
        setActiveTab('TESTCASES');
        toast.error('Please resolve missing or invalid test case fields before saving.');
        return;
      }

      sanitizedTestCases = testCases
        .filter((tc) => tc.input?.trim() && tc.expectedOutput?.trim())
        .map((tc, idx) => {
          const typeCode = tc.typeRefCode.trim();
          const matched = testCaseTypes.find((t) => t.refCode === typeCode);
          return {
            ...tc,
            input: tc.input.trim(),
            expectedOutput: tc.expectedOutput.trim(),
            explanation: tc.explanation ? tc.explanation.trim() : '',
            displayOrder: idx + 1,
            typeRefGroupCode: matched?.refGroupCode || tc.typeRefGroupCode || 'TESTCASETYPE',
            typeRefCode: typeCode,
            typeRefName: matched?.refName || tc.typeRefName || '',
          };
        });
    }

    const resolvedCompanies = selectedCompanies.map((c) => {
      const match = allCompanies.find((ac) => ac.name.toLowerCase() === c.name.toLowerCase());
      return {
        id: c.id || match?.id || null,
        name: c.name,
      };
    });

    const keepExistingHiddenFields = isEditing && !isOwn && initialData?.isOwnProblem === false;
    const initialAskedDateOnly = initialData?.askedDate ? initialData.askedDate.split('T')[0] : '';
    const submittedAskedDate = data.askedDate ? data.askedDate.trim() : '';
    const finalAskedDate = !submittedAskedDate
      ? null
      : initialData?.askedDate && submittedAskedDate === initialAskedDateOnly
      ? initialData.askedDate
      : submittedAskedDate;

    onSubmit({
      ...data,
      description: isOwn
        ? (data.description || '').trim()
        : keepExistingHiddenFields
        ? initialData?.description || ''
        : '',
      constraints: isOwn
        ? (data.constraints ? data.constraints.trim() : '')
        : keepExistingHiddenFields
        ? initialData?.constraints || ''
        : '',
      inputFormat: isOwn
        ? (data.inputFormat ? data.inputFormat.trim() : '')
        : keepExistingHiddenFields
        ? initialData?.inputFormat || ''
        : '',
      outputFormat: isOwn
        ? (data.outputFormat ? data.outputFormat.trim() : '')
        : keepExistingHiddenFields
        ? initialData?.outputFormat || ''
        : '',
      timeLimit: isOwn
        ? data.timeLimit
        : keepExistingHiddenFields
        ? (initialData?.timeLimit ?? initialData?.timeLimitSeconds ?? undefined)
        : undefined,
      memoryLimit: isOwn
        ? data.memoryLimit
        : keepExistingHiddenFields
        ? (initialData?.memoryLimit ?? initialData?.memoryLimitMb ?? undefined)
        : undefined,
      isOwnProblem: isOwn,
      isActive: finalIsActive,
      askedDate: finalAskedDate,
      leetCodeUrl: !isOwn
        ? (data.leetCodeUrl ? data.leetCodeUrl.trim() : '')
        : isEditing
        ? (initialData?.leetCodeUrl || '')
        : '',
      gfgUrl: !isOwn
        ? (data.gfgUrl ? data.gfgUrl.trim() : '')
        : isEditing
        ? (initialData?.gfgUrl || '')
        : '',
      hackerRankUrl: !isOwn
        ? (data.hackerRankUrl ? data.hackerRankUrl.trim() : '')
        : isEditing
        ? (initialData?.hackerRankUrl || '')
        : '',
      questionHints: isOwn
        ? hints
            .filter((h) => h.hintText.trim() !== '')
            .map((h, idx) => ({
              id: h.id ?? null,
              hintText: h.hintText.trim(),
              displayOrder: idx + 1,
            }))
        : keepExistingHiddenFields
        ? initialData?.questionHints || []
        : [],
      testCases: sanitizedTestCases,
      companies: resolvedCompanies,
    });
  };

  const handleInvalidSubmit: Parameters<typeof handleSubmit>[1] = (validationErrors) => {
    setActiveTab('METADATA');
    const firstError = Object.values(validationErrors).find((error) => error?.message);
    toast.error(firstError?.message || 'Please correct the problem metadata before saving.');
  };

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Problem #${initialData?.id}` : 'Create New Problem'}
      subtitle={
        isOwnProblem
          ? 'Configure native problem statement, limits, hints, and test cases'
          : 'Configure external problem metadata and platform challenge links'
      }
      icon={<Code2 className="w-5 h-5" />}
      maxWidth="4xl"
      footer={
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between w-full gap-3">
          {isOwnProblem ? (
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveTab('METADATA')}
                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                  activeTab === 'METADATA'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                1. Metadata &amp; Content
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('TESTCASES')}
                className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                  activeTab === 'TESTCASES'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                2. Test Cases ({testCases.length})
              </button>
            </div>
          ) : (
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              External problem: users will see links to the provided platforms instead of a Solve button.
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 sm:flex-initial px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-all cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit(handleFormSubmit, handleInvalidSubmit)}
              disabled={submitting || referenceLoading || Boolean(referenceError)}
              className="flex-1 sm:flex-initial px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs hover:shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 text-center"
            >
              {submitting ? 'Saving Problem...' : isEditing ? 'Update Problem' : 'Create Problem'}
            </button>
          </div>
        </div>
      }
    >
      <form aria-busy={referenceLoading || submitting} onSubmit={handleSubmit(handleFormSubmit, handleInvalidSubmit)} className="space-y-5 font-sans text-left">
        <RequestStatus
          pending={referenceLoading}
          error={referenceError}
          onRetry={() => {
            void difficultyQuery.retry();
            void topicQuery.retry();
            void qpfQuery.retry();
            void testCaseTypeQuery.retry();
            onRetryCompanyOptions();
          }}
          label="Loading form options…"
        />
        {activeTab === 'METADATA' && (
          <div className="space-y-4">
            {/* Native vs External Problem Selector (First Decision at Top) */}
            <div className="space-y-2 p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl">
              <div className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Is this a Connect 2 Code Native Problem? <span className="text-rose-500">*</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Problem type">
                <button
                  type="button"
                  role="radio"
                  aria-checked={isOwnProblem}
                  onClick={() => {
                    setValue('isOwnProblem', true, { shouldDirty: true, shouldValidate: false });
                    clearErrors(['leetCodeUrl', 'gfgUrl', 'hackerRankUrl']);
                  }}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isOwnProblem
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Yes — Native Problem
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Solve directly on Connect 2 Code with description, limits, hints, and test cases.
                  </div>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isOwnProblem}
                  onClick={() => {
                    setValue('isOwnProblem', false, { shouldDirty: true, shouldValidate: false });
                    clearErrors(['description', 'timeLimit', 'memoryLimit']);
                    setTestCaseErrors({});
                  }}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    !isOwnProblem
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    No — External Problem
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Only show external links (LeetCode, GFG, HackerRank) instead of a Solve button.
                  </div>
                </button>
              </div>
              <input type="checkbox" {...register('isOwnProblem')} className="sr-only" aria-hidden="true" tabIndex={-1} />
            </div>

            {/* Title */}
            <div className="space-y-1.5">
              <label htmlFor="question-title" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Problem Title <span className="text-rose-500">*</span>
              </label>
              <input
                id="question-title"
                type="text"
                {...register('title')}
                placeholder="e.g. Two Sum, Reverse Linked List"
                className={`w-full px-3.5 py-2.5 text-xs font-bold rounded-xl border ${
                  errors.title
                    ? 'border-rose-500 bg-rose-50/20'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                } text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition-all`}
              />
              <FormFieldError error={errors.title?.message} />
            </div>

            {/* Classification: Difficulty, Topic, Platform */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="question-difficulty" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Difficulty <span className="text-rose-500">*</span>
                </label>
                <C2CSelect
                  id="question-difficulty"
                  value={watch('difficultyRefCode') || ''}
                  onChange={handleDifficultySelect}
                  placeholder="Select Difficulty"
                  options={difficulties.map((d) => ({ value: d.refCode, label: d.refName }))}
                  ariaLabel="Difficulty"
                  className="w-full"
                  buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <FormFieldError error={errors.difficultyRefCode?.message} />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="question-topic" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Category / Topic
                </label>
                <C2CSelect
                  id="question-topic"
                  value={watch('topicRefCode') || ''}
                  onChange={handleTopicSelect}
                  placeholder="No Select"
                  options={[
                    { value: '', label: 'No Select' },
                    ...topics.map((t) => ({ value: t.refCode, label: t.refName })),
                  ]}
                  ariaLabel="Category / Topic"
                  className="w-full"
                  buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <FormFieldError error={errors.topicRefCode?.message} />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="question-platform" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Platform Origin
                </label>
                <C2CSelect
                  id="question-platform"
                  value={watch('qpfRefCode') || ''}
                  onChange={handleQpfSelect}
                  placeholder="No Select"
                  options={[
                    { value: '', label: 'No Select' },
                    ...qpfs.map((q) => ({ value: q.refCode, label: q.refName })),
                  ]}
                  ariaLabel="Platform Origin"
                  className="w-full"
                  buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <FormFieldError error={errors.qpfRefCode?.message} />
              </div>
            </div>

            {/* Native-only fields: Description, Constraints, Limits */}
            {isOwnProblem && (
              <>
                {/* Description */}
                <div className="space-y-1.5">
                  <label htmlFor="question-description" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Problem Description <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="question-description"
                    rows={5}
                    {...register('description')}
                    placeholder="Full problem statement with input/output format, examples..."
                    className={`w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border ${
                      errors.description
                        ? 'border-rose-500 bg-rose-50/20'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                    } text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition-all`}
                  />
                  <FormFieldError error={errors.description?.message} />
                </div>

                {/* Constraints */}
                <div className="space-y-1.5">
                  <label htmlFor="question-constraints" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Constraints (e.g. 1 &lt;= N &lt;= 10^5)
                  </label>
                  <textarea
                    id="question-constraints"
                    rows={2}
                    {...register('constraints')}
                    placeholder="1 <= nums.length <= 10^4&#10;-10^9 <= nums[i] <= 10^9"
                    className="w-full px-3.5 py-2.5 text-xs font-mono font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition-all"
                  />
                </div>

                {/* Input & Output Format */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="question-input-format" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Input Format
                    </label>
                    <textarea
                      id="question-input-format"
                      rows={2}
                      {...register('inputFormat')}
                      placeholder="Describe standard input format..."
                      className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition-all"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="question-output-format" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Output Format
                    </label>
                    <textarea
                      id="question-output-format"
                      rows={2}
                      {...register('outputFormat')}
                      placeholder="Describe expected output format..."
                      className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="question-time-limit" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Time Limit (seconds) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="question-time-limit"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      {...register('timeLimit')}
                      placeholder="Enter API limit value"
                      className={`w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border ${
                        errors.timeLimit
                          ? 'border-rose-500 bg-rose-50/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                      } text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition-all`}
                    />
                    <FormFieldError error={errors.timeLimit?.message} />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="question-memory-limit" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Memory Limit (MB) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="question-memory-limit"
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      {...register('memoryLimit')}
                      placeholder="Enter API limit value"
                      className={`w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border ${
                        errors.memoryLimit
                          ? 'border-rose-500 bg-rose-50/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                      } text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 transition-all`}
                    />
                    <FormFieldError error={errors.memoryLimit?.message} />
                  </div>
                </div>
              </>
            )}

            {/* Company Tagging */}
            <div className="space-y-2 p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl">
              <div className="flex items-center justify-between">
                <label htmlFor="question-company" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Target Hiring Companies
                </label>
                <C2CSelect
                  id="question-company"
                  value=""
                  onChange={handleSelectCompanyFromDropdown}
                  placeholder="+ Associate Company"
                  options={allCompanies.map((c) => ({ value: String(c.id ?? c.name), label: c.name }))}
                  ariaLabel="Associate Company"
                  className="w-48"
                  buttonClassName="rounded-xl px-3 py-1.5 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              {selectedCompanies.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic">
                  No company tags added. Use the dropdown above to associate hiring partners.
                </p>
              ) : (
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {selectedCompanies.map((c) => (
                    <span
                      key={c.id || c.name}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-semibold"
                    >
                      <Building2 className="w-3 h-3" />
                      <span>{c.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${c.name} company association`}
                        title={`Remove ${c.name}`}
                        onClick={() => handleRemoveCompany(c)}
                        className="text-purple-400 hover:text-purple-700 dark:hover:text-purple-100 ml-1 cursor-pointer transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Hints Section (Native Problems only) */}
            {isOwnProblem && (
              <div className="space-y-2 p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl">
                <div className="flex items-center justify-between">
                  <div className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Problem Hints ({hints.length})
                  </div>
                  <button
                    type="button"
                    onClick={handleAddHint}
                    className="px-2.5 py-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Hint</span>
                  </button>
                </div>

                {hints.map((hint, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <label htmlFor={`question-hint-${idx}`} className="text-xs font-mono font-bold text-slate-400 w-12 shrink-0">
                      #{idx + 1}
                    </label>
                    <input
                      id={`question-hint-${idx}`}
                      type="text"
                      value={hint.hintText}
                      onChange={(e) => handleHintChange(idx, e.target.value)}
                      placeholder="Enter progressive hint guidance..."
                      className="flex-1 px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      aria-label={`Remove hint ${idx + 1}`}
                      onClick={() => handleRemoveHint(idx)}
                      className="p-2 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* External Challenge & Platform URLs (External Problems only) */}
            {!isOwnProblem && (
              <div className="space-y-3 p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>
                    External Challenge &amp; Platform URLs{' '}
                    <span className="text-rose-500">* (Provide at least one)</span>
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Whichever platform links you provide here will be displayed to users instead of a Solve button.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="question-leetcode-url" className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      LeetCode URL
                    </label>
                    <input
                      id="question-leetcode-url"
                      type="url"
                      {...register('leetCodeUrl')}
                      placeholder="https://leetcode.com/problems/..."
                      className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    <FormFieldError error={errors.leetCodeUrl?.message} />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="question-gfg-url" className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      GeeksforGeeks URL
                    </label>
                    <input
                      id="question-gfg-url"
                      type="url"
                      {...register('gfgUrl')}
                      placeholder="https://www.geeksforgeeks.org/..."
                      className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    <FormFieldError error={errors.gfgUrl?.message} />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="question-hackerrank-url" className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      HackerRank URL
                    </label>
                    <input
                      id="question-hackerrank-url"
                      type="url"
                      {...register('hackerRankUrl')}
                      placeholder="https://www.hackerrank.com/challenges/..."
                      className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    <FormFieldError error={errors.hackerRankUrl?.message} />
                  </div>
                </div>
              </div>
            )}

            {/* Status & Interview Date */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    {...register('isActive')}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                  />
                  <span>Active &amp; Published</span>
                </label>

                <div className="space-y-1">
                  <label htmlFor="question-asked-date" className="flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    <span>Interview Asked Date</span>
                  </label>
                  <input
                    id="question-asked-date"
                    type="date"
                    {...register('askedDate')}
                    className="w-full px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {isOwnProblem && activeTab === 'TESTCASES' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Test Case Assertions
                </h4>
                <p className="text-[11px] text-slate-500">
                  Provide at least one test case. Visible sample cases help user sandbox verification; hidden cases evaluate correctness on submission.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddTestCase}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Test Case</span>
              </button>
            </div>

            <div className="space-y-3.5 max-h-[50vh] overflow-y-auto pr-1">
              {testCases.map((tc, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 space-y-3 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                        #{idx + 1}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white text-xs">
                        Assertion #{idx + 1}
                      </span>
                      <AdminBadge variant={tc.isHidden ? 'neutral' : 'success'} size="sm">
                        {tc.isHidden ? 'Hidden Evaluation' : 'Visible Sample'}
                      </AdminBadge>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {/* Test Case Type Selection Option */}
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor={`tc-type-${idx}`}
                          className="text-[11px] font-bold text-slate-500 dark:text-slate-400"
                        >
                          Type:
                        </label>
                        <div className="flex flex-col">
                          <C2CSelect
                            id={`tc-type-${idx}`}
                            ariaLabel={`Test Case #${idx + 1} Type`}
                            value={tc.typeRefCode || ''}
                            onChange={(val) => handleTestCaseChange(idx, 'typeRefCode', val)}
                            options={testCaseTypes.map((t) => ({ value: t.refCode, label: t.refName || t.refCode }))}
                            placeholder={testCaseTypes.length === 0 ? 'No API types available' : 'Select Type'}
                            className="w-36"
                            buttonClassName={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border ${
                              testCaseErrors[idx]?.typeRefCode
                                ? 'border-rose-500 bg-rose-50/20'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                            } text-slate-900 dark:text-white`}
                          />
                          {testCaseErrors[idx]?.typeRefCode && (
                            <span className="text-[11px] text-rose-500 font-medium mt-0.5">
                              {testCaseErrors[idx]?.typeRefCode}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Hidden Case Toggle */}
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={tc.isHidden}
                          onChange={(e) => handleTestCaseChange(idx, 'isHidden', e.target.checked)}
                          className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                        />
                        <span>Hidden Test Case</span>
                      </label>

                      {testCases.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTestCase(idx)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                          title="Remove Test Case"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor={`question-test-input-${idx}`} className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                        Input Raw String <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        id={`question-test-input-${idx}`}
                        rows={3}
                        value={tc.input}
                        onChange={(e) => handleTestCaseChange(idx, 'input', e.target.value)}
                        placeholder="e.g. 5&#10;1 2 3 4 5"
                        className={`w-full px-3 py-2 text-xs font-mono font-medium rounded-xl border ${
                          testCaseErrors[idx]?.input
                            ? 'border-rose-500 bg-rose-50/20'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                        } text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500`}
                      />
                      <FormFieldError error={testCaseErrors[idx]?.input} />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor={`question-test-output-${idx}`} className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                        Expected Output <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        id={`question-test-output-${idx}`}
                        rows={3}
                        value={tc.expectedOutput}
                        onChange={(e) => handleTestCaseChange(idx, 'expectedOutput', e.target.value)}
                        placeholder="e.g. 5"
                        className={`w-full px-3 py-2 text-xs font-mono font-medium rounded-xl border ${
                          testCaseErrors[idx]?.expectedOutput
                            ? 'border-rose-500 bg-rose-50/20'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
                        } text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500`}
                      />
                      <FormFieldError error={testCaseErrors[idx]?.expectedOutput} />
                    </div>
                  </div>

                  {/* Test Case Explanation */}
                  <div className="space-y-1">
                    <label
                      htmlFor={`tc-explanation-${idx}`}
                      className="block text-[11px] font-bold text-slate-600 dark:text-slate-400"
                    >
                      Test Case Explanation (Optional)
                    </label>
                    <input
                      id={`tc-explanation-${idx}`}
                      type="text"
                      value={tc.explanation || ''}
                      onChange={(e) => handleTestCaseChange(idx, 'explanation', e.target.value)}
                      placeholder="e.g. Because nums[0] + nums[1] == 9, we return [0, 1]..."
                      className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>
    </AdminModal>
  );
};
