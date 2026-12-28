import { RequestStatus } from '../../../shared/components/ui/RequestStatus';
import { C2CSelect } from '../../../shared/components/ui/C2CSelect';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AdminPageHeader } from '../components/AdminPageHeader';
import { AdminBadge } from '../components/AdminBadge';
import { Pagination } from '../../../shared/components/ui/Pagination';
import { QuestionFormModal, QuestionFormData } from '../components/questions/QuestionFormModal';
import { QuestionDetailsModal } from '../components/questions/QuestionDetailsModal';
import { TestCaseModal } from '../components/questions/TestCaseModal';
import { AdminCodeTestModal } from '../components/questions/AdminCodeTestModal';
import { QuestionPayload, QuestionTestCase } from '../../../services/questionService';
import { adminQuestionService } from '../../../services/admin/adminQuestionService';
import type { QuestionListItem } from '../../../core/types/domain';
import { adminCompanyService, type CompanyItem } from '../../../services/admin/adminCompanyService';
import {
  CodingQuestionTable,
  type CodingQuestionListItem,
} from '../../problems/components/CodingQuestionTable';
import { toast } from '@/shared/notifications/toast';
import { getActionableErrorMessage } from '../../../core/validation';
import { extractTestCasesFromProblem, extractConstraintsFromDescription } from '../utils/testCaseUtils';
import {
  Plus,
  RotateCw,
  Search,
  Eye,
  Edit3,
  Layers,
  Terminal,
} from 'lucide-react';
import { useReferenceGroup } from '../../references/hooks/useReferenceGroup';
import { useAppDispatch } from '../../../app/hooks';
import { invalidateProblemCache } from '../../problems/redux/problemSlice';

export const AdminQuestions: React.FC = () => {
  const dispatch = useAppDispatch();
  const [questions, setQuestions] = useState<QuestionListItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination State
  const [pageNumber, setPageNumber] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(10);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalElements, setTotalElements] = useState<number>(0);

  // Filter States
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('');
  const [selectedTopic, setSelectedTopic] = useState<string>('');
  const [selectedCompany, setSelectedCompany] = useState<string>('');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Reference Library & Companies Data for Filters
  const difficultyQuery = useReferenceGroup('DIFF');
  const topicQuery = useReferenceGroup('TOPIC');
  const platformQuery = useReferenceGroup('QPF');
  const difficulties = difficultyQuery.items;
  const topics = topicQuery.items;
  const qpfs = platformQuery.items;
  const [companies, setCompanies] = useState<CompanyItem[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [companiesError, setCompaniesError] = useState<string | null>(null);
  const [companiesRetry, setCompaniesRetry] = useState(0);
  const filterOptionsPending = difficultyQuery.loading || topicQuery.loading || platformQuery.loading || companiesLoading;
  const filterOptionsError = difficultyQuery.error || topicQuery.error || platformQuery.error || companiesError;

  const retryFilterOptions = useCallback(() => {
    if (difficultyQuery.error) void difficultyQuery.retry();
    if (topicQuery.error) void topicQuery.retry();
    if (platformQuery.error) void platformQuery.retry();
    if (companiesError) setCompaniesRetry((attempt) => attempt + 1);
  }, [companiesError, difficultyQuery, topicQuery, platformQuery]);

  // Modals State
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState<boolean>(false);
  const [isTestCaseOpen, setIsTestCaseOpen] = useState<boolean>(false);
  const [isTestCodeOpen, setIsTestCodeOpen] = useState<boolean>(false);
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionPayload | null>(null);
  const [targetQuestionForTestCases, setTargetQuestionForTestCases] = useState<QuestionPayload | null>(null);
  const [targetQuestionForTestCode, setTargetQuestionForTestCode] = useState<{ id: number | string; title: string; difficultyRefName?: string } | null>(null);
  const [detailsLoading, setDetailsLoading] = useState<boolean>(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | number | null>(null);
  const [loadingTestCasesId, setLoadingTestCasesId] = useState<string | number | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const mutationPendingRef = useRef(false);
  const detailRequestId = useRef(0);
  const detailAbortRef = useRef<AbortController | null>(null);

  // Search Debouncing
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPageNumber(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Companies use their own API/store domain; reference groups are shared by Redux.
  useEffect(() => {
    const controller = new AbortController();
    const fetchCompanies = async () => {
      setCompaniesLoading(true);
      setCompaniesError(null);
      try {
        const compRes = await adminCompanyService.getCompanies(controller.signal);
        if (controller.signal.aborted) return;
        const compList = compRes.data;
        setCompanies(Array.isArray(compList) ? compList : []);
      } catch {
        if (!controller.signal.aborted) setCompaniesError('Unable to load company options.');
      } finally {
        if (!controller.signal.aborted) setCompaniesLoading(false);
      }
    };
    void fetchCompanies();
    return () => controller.abort();
  }, [companiesRetry]);

  /**
   * REAL API ONLY — POST /api/v1/questions
   * Fetches paginated questions from Java Spring Boot Backend.
   */
  const fetchQuestions = useCallback(async () => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setLoading(true);
    setError(null);
    setQuestions([]);
    setTotalElements(0);
    setTotalPages(1);
    try {
      const levelArr: number[] | null = selectedDifficulty && !isNaN(Number(selectedDifficulty)) ? [Number(selectedDifficulty)] : null;
      const topicArr: number[] | null = selectedTopic && !isNaN(Number(selectedTopic)) ? [Number(selectedTopic)] : null;
      const compArr: number[] | null = selectedCompany && !isNaN(Number(selectedCompany)) ? [Number(selectedCompany)] : null;
      const platformArr: number[] | null = selectedPlatform && !isNaN(Number(selectedPlatform)) ? [Number(selectedPlatform)] : null;

      const res = await adminQuestionService.getQuestions(
        {
          level: levelArr,
          companies: compArr,
          topic: topicArr,
          questionPlatform: platformArr,
          searchText: debouncedSearch.trim() ? debouncedSearch.trim() : null,
          pageRequest: {
            pageNumber,
            pageSize,
            sortBy: 'id',
            sortDirection: 'ASC',
          },
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      const pageData = res.data;

      if (!pageData || !Array.isArray(pageData.content)) {
        throw new Error('Unexpected question list response format');
      }

      const contentList = pageData.content;

      const total = typeof pageData?.totalElements === 'number'
        ? pageData.totalElements
        : contentList.length;

      const computedPages = typeof pageData?.totalPages === 'number' && pageData.totalPages > 0
        ? pageData.totalPages
        : Math.max(1, Math.ceil(total / pageSize));

      if (total > 0 && pageNumber >= computedPages) {
        setPageNumber(computedPages - 1);
        return;
      }

      setQuestions(contentList);
      setTotalElements(total);
      setTotalPages(computedPages);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setError(getActionableErrorMessage(err, 'Failed to fetch question bank records.'));

    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [pageNumber, pageSize, selectedDifficulty, selectedTopic, selectedCompany, selectedPlatform, debouncedSearch]);

  useEffect(() => {
    fetchQuestions();
    return () => {
      searchAbortRef.current?.abort();
      detailAbortRef.current?.abort();
    };
  }, [fetchQuestions]);

  const handleInspect = async (questionOrId: QuestionListItem | string | number) => {
    const qId = typeof questionOrId === 'object' ? questionOrId.id : questionOrId;
    if (!qId) return;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const requestId = ++detailRequestId.current;
    setSelectedQuestion(null);
    setDetailsLoading(true);
    setIsDetailsOpen(true);
    try {
      const res = await adminQuestionService.getQuestionById(qId, controller.signal);
      if (requestId !== detailRequestId.current) return;
      const detailedData = res.data;
      const isExternal = detailedData.isOwnProblem === false;
      const cases = isExternal
        ? []
        : (detailedData.testCases && detailedData.testCases.length > 0)
        ? detailedData.testCases
        : extractTestCasesFromProblem(detailedData);
      setSelectedQuestion({
        ...detailedData,
        testCases: cases,
        constraints: isExternal
          ? (detailedData.constraints || '')
          : (detailedData.constraints || extractConstraintsFromDescription(detailedData.description)),
      });
    } catch (err: unknown) {
      if (controller.signal.aborted || requestId !== detailRequestId.current) return;
      setIsDetailsOpen(false);
      toast.error(getActionableErrorMessage(err, 'Failed to load question statement.'));
    } finally {
      if (requestId === detailRequestId.current) setDetailsLoading(false);
    }
  };

  const handleEditClick = async (question: QuestionListItem) => {
    if (!question.id) return;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const requestId = ++detailRequestId.current;
    setEditingQuestionId(question.id);
    try {
      const response = await adminQuestionService.getQuestionById(question.id, controller.signal);
      if (requestId !== detailRequestId.current) return;
      const detail = response.data;
      const isExternal = detail.isOwnProblem === false;
      const cases = isExternal
        ? []
        : (detail.testCases && detail.testCases.length > 0)
        ? detail.testCases
        : extractTestCasesFromProblem(detail);
      setSelectedQuestion({
        ...detail,
        testCases: cases,
        constraints: isExternal
          ? (detail.constraints || '')
          : (detail.constraints || extractConstraintsFromDescription(detail.description)),
      });
      setIsFormOpen(true);
    } catch (err: unknown) {
      if (controller.signal.aborted || requestId !== detailRequestId.current) return;
      toast.error(getActionableErrorMessage(err, 'Unable to load complete question data for editing.'));
    } finally {
      if (requestId === detailRequestId.current) setEditingQuestionId(null);
    }
  };

  const handleManageTestCases = async (question: QuestionListItem) => {
    if (!question.id) return;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const requestId = ++detailRequestId.current;
    setLoadingTestCasesId(question.id);
    try {
      const response = await adminQuestionService.getQuestionById(question.id, controller.signal);
      if (requestId !== detailRequestId.current) return;
      const detail = response.data;
      let cases = (detail.testCases && detail.testCases.length > 0)
        ? detail.testCases
        : [];
      if (cases.length === 0) {
        cases = extractTestCasesFromProblem(detail);
      }
      setTargetQuestionForTestCases({
        ...detail,
        testCases: cases,
        constraints: detail.constraints || extractConstraintsFromDescription(detail.description),
      });
      setIsTestCaseOpen(true);
    } catch (err: unknown) {
      if (controller.signal.aborted || requestId !== detailRequestId.current) return;
      toast.error(getActionableErrorMessage(err, 'Unable to load test cases for this problem.'));
    } finally {
      if (requestId === detailRequestId.current) setLoadingTestCasesId(null);
    }
  };

  const handleCreateClick = () => {
    setSelectedQuestion(null);
    setIsFormOpen(true);
  };

  const handleSaveQuestion = async (formData: QuestionFormData) => {
    if (mutationPendingRef.current) return;
    mutationPendingRef.current = true;
    setSubmitting(true);
    try {
      const questionId = formData.id ? Number(formData.id) : undefined;
      const isCreate = !questionId;
      const normalizedTopicCode = formData.topicRefCode?.trim() || '';
      const hasTopic = Boolean(normalizedTopicCode);
      const topicName = hasTopic ? (formData.topicRefName?.trim() || '') : '';
      const normalizedQpfCode = formData.qpfRefCode?.trim() || '';
      const hasPlatform = Boolean(normalizedQpfCode);
      const matchedQpf = hasPlatform
        ? qpfs.find(
            (q) =>
              q.refCode.toUpperCase() === normalizedQpfCode.toUpperCase() ||
              (formData.qpfRefName && q.refName.toLowerCase() === formData.qpfRefName.toLowerCase())
          )
        : undefined;
      const platformName = hasPlatform ? (formData.qpfRefName?.trim() || matchedQpf?.refName || '') : '';

      // Resolve company entities with IDs from companies list
      const resolvedCompanies: { id?: number; name: string }[] = [];
      for (const c of (formData.companies || [])) {
        const cRec = typeof c === 'object' && c !== null ? (c as unknown as Record<string, unknown>) : null;
        const cName = (typeof c === 'string' ? c : (cRec?.name as string | undefined) || (cRec?.companyName as string | undefined) || '').trim();
        if (!cName) continue;
        const match = companies.find((comp) => comp.name.toLowerCase() === cName.toLowerCase());
        const rawId = cRec?.id;
        const cId = rawId ? Number(rawId) : match?.id;
        resolvedCompanies.push({
          id: cId ? Number(cId) : undefined,
          name: cName,
        });
      }

      let companiesToSubmit: Array<{ id?: number; name: string }> | undefined = undefined;

      if (!questionId) {
        // Creating new question: submit all companies that have an ID
        const validCompanies = resolvedCompanies.filter((c) => typeof c.id === 'number' && c.id > 0);
        companiesToSubmit = validCompanies.length > 0 ? validCompanies : undefined;
      } else {
        // Updating existing question:
        // PostgreSQL join table "questionCompanies" has unique constraint "uk_questionCompanies_question_company".
        // Spring Boot executes "insert into questionCompanies (companyId, questionId) values (?,?)"
        // for each company in the payload. Resending already linked companies triggers a duplicate key error.
        // Therefore, we only send newly associated companies to the database.
        const originalQuestion =
          selectedQuestion?.id === questionId
            ? selectedQuestion
            : questions.find((q) => q.id === questionId);

        const originalCompanies = originalQuestion?.companies || [];
        const existingNames = new Set<string>();
        const existingIds = new Set<number>();

        originalCompanies.forEach((c: unknown) => {
          const cRec = typeof c === 'object' && c !== null ? (c as unknown as Record<string, unknown>) : null;
          const cName = (typeof c === 'string' ? c : (cRec?.name as string | undefined) || (cRec?.companyName as string | undefined) || '').toLowerCase().trim();
          if (cName) existingNames.add(cName);
          const rawId = cRec?.id;
          if (rawId) {
            existingIds.add(Number(rawId));
          } else if (cName) {
            const match = companies.find((comp) => comp.name.toLowerCase() === cName);
            if (match?.id) existingIds.add(Number(match.id));
          }
        });

        const selectedIds = new Set(
          resolvedCompanies
            .map((company) => company.id)
            .filter((id): id is number => typeof id === 'number' && id > 0)
        );
        const selectedNames = new Set(
          resolvedCompanies.map((company) => company.name.toLowerCase().trim())
        );
        const removesExistingAssociation =
          [...existingIds].some((id) => !selectedIds.has(id)) ||
          [...existingNames].some((name) => !selectedNames.has(name));

        const addsNewAssociation = resolvedCompanies.some(
          (c) =>
            typeof c.id === 'number' &&
            c.id > 0 &&
            !existingIds.has(c.id) &&
            !existingNames.has(c.name.toLowerCase())
        );

        // questionService.saveOrUpdate clears existing company links before re-saving
        // whenever payload.companies is non-empty. Send the FULL selected company list
        // when any association is added or removed; omit when unchanged so existing links
        // are never wiped.
        const companiesChanged = removesExistingAssociation || addsNewAssociation;
        companiesToSubmit = companiesChanged
          ? resolvedCompanies.filter((c) => typeof c.id === 'number' && c.id > 0)
          : undefined;
      }

      const resolvedTimeLimit = formData.timeLimit;
      const resolvedMemoryLimit = formData.memoryLimit;
      const resolvedInputFormat =
        formData.inputFormat && formData.inputFormat.trim() !== ''
          ? formData.inputFormat.trim()
          : null;
      const resolvedOutputFormat =
        formData.outputFormat && formData.outputFormat.trim() !== ''
          ? formData.outputFormat.trim()
          : null;

      const questionPayload: QuestionPayload = {
        id: questionId ?? undefined,
        title: formData.title.trim(),
        description: (formData.description || '').trim(),
        constraints: formData.constraints ? formData.constraints.trim() : '',
        inputFormat: resolvedInputFormat,
        outputFormat: resolvedOutputFormat,
        timeLimit: resolvedTimeLimit,
        memoryLimit: resolvedMemoryLimit,
        timeLimitSeconds: resolvedTimeLimit ?? null,
        memoryLimitMb: resolvedMemoryLimit ?? null,
        difficultyRefGroupCode: formData.difficultyRefGroupCode || 'DIFF',
        difficultyRefCode: formData.difficultyRefCode,
        difficultyRefName: formData.difficultyRefName,
        topicRefGroupCode: hasTopic ? (formData.topicRefGroupCode || 'TOPIC') : null,
        topicRefCode: hasTopic ? normalizedTopicCode : null,
        topicRefName: hasTopic ? (topicName || null) : null,
        qpfRefGroupCode: hasPlatform ? (formData.qpfRefGroupCode || matchedQpf?.refGroupCode || 'QPF') : null,
        qpfRefCode: hasPlatform ? normalizedQpfCode : null,
        qpfRefName: hasPlatform ? (platformName || null) : null,
        leetCodeUrl: formData.leetCodeUrl ? formData.leetCodeUrl.trim() : '',
        gfgUrl: formData.gfgUrl ? formData.gfgUrl.trim() : '',
        hackerRankUrl: formData.hackerRankUrl ? formData.hackerRankUrl.trim() : '',
        isOwnProblem: formData.isOwnProblem === true,
        isActive: formData.isActive ?? true,
        askedDate: formData.askedDate && formData.askedDate.trim() !== '' ? formData.askedDate.trim() : null,
        questionHints: formData.questionHints || [],
        ...(companiesToSubmit !== undefined ? { companies: companiesToSubmit } : {}),
      };

      const res = await adminQuestionService.saveOrUpdateQuestion(questionPayload);
      const savedQuestion = res.data;
      const targetQuestionId = savedQuestion.id;
      dispatch(invalidateProblemCache());

      // The question mutation is committed before the separate test-case call.
      // Transition a create form to the returned identity immediately so a
      // test-case retry updates the saved record instead of creating a duplicate.
      setSelectedQuestion({
        ...questionPayload,
        ...savedQuestion,
        id: targetQuestionId,
        companies: resolvedCompanies,
        testCases: formData.testCases || [],
      });

      // Attach test cases only for native problems
      if (
        formData.isOwnProblem === true &&
        targetQuestionId &&
        Array.isArray(formData.testCases) &&
        formData.testCases.length > 0
      ) {
        const invalidIndex = formData.testCases.findIndex((tc) => !tc.typeRefCode || !tc.typeRefCode.trim());
        if (invalidIndex !== -1) {
          toast.error(`Test case #${invalidIndex + 1} is missing a required test-case type. Please select a valid type.`);
          return;
        }
        try {
          const testCasesPayload: QuestionTestCase[] = formData.testCases.map((tc, idx) => ({
            id: tc.id,
            questionId: targetQuestionId,
            input: tc.input.trim(),
            expectedOutput: tc.expectedOutput.trim(),
            explanation: tc.explanation ? tc.explanation.trim() : '',
            isHidden: tc.isHidden === true,
            displayOrder: idx + 1,
            typeRefGroupCode: tc.typeRefGroupCode || 'TESTCASETYPE',
            typeRefCode: tc.typeRefCode.trim(),
            typeRefName: tc.typeRefName || '',
          }));
          await adminQuestionService.addTestCases(targetQuestionId, testCasesPayload);
        } catch (tcErr: unknown) {
          await fetchQuestions();
          toast.error(
            getActionableErrorMessage(
              tcErr,
              'Question saved, but its test cases were not attached. The form remains open so you can retry.'
            )
          );
          return;
        }
      }

      toast.success(formData.id ? 'Question updated successfully!' : 'Question published successfully!');
      setIsFormOpen(false);

      if (isCreate) {
        // Automatically switch to the last page so the admin can immediately see the newly created problem
        const targetLastPage = Math.max(0, Math.ceil((totalElements + 1) / pageSize) - 1);
        if (targetLastPage === pageNumber) {
          await fetchQuestions();
        } else {
          setPageNumber(targetLastPage);
        }
      } else {
        await fetchQuestions();
      }
    } catch (err: unknown) {
      toast.error(getActionableErrorMessage(err, 'Failed to save question entity.'));
    } finally {
      mutationPendingRef.current = false;
      setSubmitting(false);
    }
  };

  const adminQuestionRows = useMemo<Array<CodingQuestionListItem & { source: QuestionListItem }>>(
    () =>
      questions.map((question) => ({
        id: String(question.id),
        questionId: question.id,
        slug: String(question.id),
        title: question.title,
        difficulty: question.difficultyName,
        topic: question.topicName,
        category: question.topicName,
        companies: question.companies.map((company) => company.name),
        companyDetails: question.companies,
        questionPlatform: question.questionPlatform?.refName,
        qpfRefCode: question.questionPlatform?.refCode,
        qpfRefName: question.questionPlatform?.refName,
        platformLogoUrl: question.questionPlatform?.logoUrl,
        isOwnProblem: question.isOwnProblem,
        leetCodeUrl: question.leetCodeUrl,
        gfgUrl: question.gfgUrl,
        hackerRankUrl: question.hackerRankUrl,
        source: question,
      })),
    [questions]
  );

  const renderAdminActions = (row: CodingQuestionListItem & { source: QuestionListItem }) => {
    const question = row.source;
    const isNative = question.isOwnProblem !== false;
    return (
      <div className="flex min-w-[132px] items-center justify-end gap-1.5" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          onClick={() => void handleInspect(question)}
          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:border-blue-400 transition-colors shadow-2xs cursor-pointer"
          title="Inspect Details"
          aria-label={`Inspect question ${question.id}`}
        >
          <Eye className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void handleEditClick(question)}
          disabled={editingQuestionId !== null}
          aria-label={editingQuestionId === question.id ? `Loading question ${question.id} for editing` : `Edit question ${question.id}`}
          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-600 hover:border-amber-400 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
          title="Edit Problem"
        >
          {editingQuestionId === question.id ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Edit3 className="w-3.5 h-3.5" />}
        </button>
        {isNative && (
          <>
            <button
              type="button"
              onClick={() => void handleManageTestCases(question)}
              disabled={editingQuestionId !== null || loadingTestCasesId !== null}
              aria-label={loadingTestCasesId === question.id ? `Loading test cases for question ${question.id}` : `Manage test cases for question ${question.id}`}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-600 hover:border-emerald-400 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
              title="Manage Test Cases"
            >
              {loadingTestCasesId === question.id ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setTargetQuestionForTestCode({
                  id: question.id,
                  title: question.title,
                  difficultyRefName: question.difficultyName,
                });
                setIsTestCodeOpen(true);
              }}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-purple-600 hover:border-purple-400 transition-colors shadow-2xs cursor-pointer"
              title="Run Code Sandbox"
              aria-label={`Run question ${question.id} in code sandbox`}
            >
              <Terminal className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 font-sans text-left pb-12">
      <RequestStatus error={questions.length ? error : null} onRetry={fetchQuestions} />
      <RequestStatus
        pending={filterOptionsPending}
        error={filterOptionsError}
        onRetry={retryFilterOptions}
        label="Loading question filter options…"
      />
      {/* Page Header */}
      <AdminPageHeader
        title="DSA Problem Bank"
        description="Index coding challenges, manage Judge0 sample and hidden assertions, and configure company tags."
        badge={
          <AdminBadge variant="primary">
            {totalElements} Problems
          </AdminBadge>
        }
        actions={
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleCreateClick}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs hover:shadow-md transition-all cursor-pointer flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create Question</span>
            </button>
            <button
              onClick={fetchQuestions}
              disabled={loading}
              className="p-2 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 shadow-xs"
              title="Refresh"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-500' : ''}`} />
            </button>
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="p-4 bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-3 shadow-xs">
        {/* Search */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPageNumber(0);
            }}
            placeholder="Search problems by title..."
            className="w-full pl-10 pr-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Dropdowns */}
        <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap">
          {/* Difficulty */}
          <C2CSelect
            value={selectedDifficulty}
            onChange={(val) => {
              setSelectedDifficulty(val);
              setPageNumber(0);
            }}
            disabled={difficultyQuery.loading || (difficulties.length === 0 && Boolean(difficultyQuery.error))}
            options={[
              { value: '', label: 'All Difficulties' },
              ...difficulties.map((d) => ({ value: String(d.id), label: d.refName })),
            ]}
            aria-label="Filter questions by difficulty"
            className="w-full sm:w-40"
            buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-800 dark:text-white"
          />

          {/* Platform */}
          <C2CSelect
            value={selectedPlatform}
            onChange={(val) => {
              setSelectedPlatform(val);
              setPageNumber(0);
            }}
            disabled={platformQuery.loading || (qpfs.length === 0 && Boolean(platformQuery.error))}
            options={[
              { value: '', label: 'All Platforms' },
              ...qpfs.map((platform) => ({ value: String(platform.id), label: platform.refName })),
            ]}
            aria-label="Filter questions by platform"
            className="w-full sm:w-40"
            buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-800 dark:text-white"
          />

          {/* Topic */}
          <C2CSelect
            value={selectedTopic}
            onChange={(val) => {
              setSelectedTopic(val);
              setPageNumber(0);
            }}
            disabled={topicQuery.loading || (topics.length === 0 && Boolean(topicQuery.error))}
            options={[
              { value: '', label: 'All Categories' },
              ...topics.map((t) => ({ value: String(t.id), label: t.refName })),
            ]}
            aria-label="Filter questions by topic"
            className="w-full sm:w-40"
            buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-800 dark:text-white"
          />

          {/* Company */}
          <C2CSelect
            value={selectedCompany}
            onChange={(val) => {
              setSelectedCompany(val);
              setPageNumber(0);
            }}
            disabled={companiesLoading || (companies.length === 0 && Boolean(companiesError))}
            options={[
              { value: '', label: 'All Companies' },
              ...companies.map((c) => ({ value: String(c.id ?? ''), label: c.name })),
            ]}
            aria-label="Filter questions by company"
            className="w-full sm:w-40"
            buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-800 dark:text-white"
          />

          {/* Page Size */}
          <C2CSelect
            value={String(pageSize)}
            onChange={(val) => {
              setPageSize(Number(val));
              setPageNumber(0);
            }}
            options={[
              { value: '10', label: '10 / page' },
              { value: '20', label: '20 / page' },
              { value: '50', label: '50 / page' },
            ]}
            align="right"
            ariaLabel="Questions per page"
            className="w-full sm:w-32"
            buttonClassName="rounded-xl px-3 py-2 text-xs font-semibold border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 text-slate-800 dark:text-white"
          />
        </div>
      </div>

      {/* Questions Table */}
      <div className="space-y-4">
        <CodingQuestionTable
          questions={adminQuestionRows}
          loading={loading}
          error={error && questions.length === 0 ? error : null}
          onRetry={() => void fetchQuestions()}
          emptyTitle="No Questions Found"
          emptyDescription="There are currently no DSA problems matching your active filter criteria."
          renderTitle={(row) => (
            <div className={row.source.isActive === false ? 'rounded-xl border border-rose-400/80 bg-rose-50/40 p-2 dark:border-rose-500/70 dark:bg-rose-950/20' : ''}>
              <button
                type="button"
                onClick={() => void handleInspect(row.source)}
                className="text-left leading-snug transition-colors hover:text-blue-600 dark:hover:text-blue-400"
              >
                {row.title}
              </button>
              {row.source.isOwnProblem === false && (
                <span className="ml-2 inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  External
                </span>
              )}
              {row.source.isActive === false && (
                <span className="ml-2 inline-flex rounded-md border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:border-rose-700 dark:bg-rose-900/60 dark:text-rose-300">
                  Inactive
                </span>
              )}
            </div>
          )}
          renderAction={renderAdminActions}
        />

          {/* Pagination */}
          {totalElements > 0 && (
            <Pagination
              disabled={loading}
              currentPage={pageNumber + 1}
              totalPages={totalPages}
              totalElements={totalElements}
              pageSize={pageSize}
              onPageChange={(p) => setPageNumber(p - 1)}
            />
          )}
      </div>

      {/* Question Form Modal (Create / Edit) */}
      <QuestionFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSubmit={handleSaveQuestion}
        initialData={selectedQuestion}
        submitting={submitting}
        companyOptions={companies}
        companyOptionsLoading={companiesLoading}
        companyOptionsError={companiesError}
        onRetryCompanyOptions={() => setCompaniesRetry((attempt) => attempt + 1)}
      />

      {/* Question Details Modal */}
      <QuestionDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        question={selectedQuestion}
        loading={detailsLoading}
        onOpenTestCode={(q) => {
          setTargetQuestionForTestCode({
            id: q.id!,
            title: q.title,
            difficultyRefName: q.difficultyRefName,
          });
          setIsTestCodeOpen(true);
        }}
      />

      {/* TestCase Modal */}
      <TestCaseModal
        isOpen={isTestCaseOpen}
        onClose={() => {
          setIsTestCaseOpen(false);
          setTargetQuestionForTestCases(null);
        }}
        questionId={targetQuestionForTestCases?.id || null}
        questionTitle={targetQuestionForTestCases?.title}
        question={targetQuestionForTestCases}
        onSuccess={() => fetchQuestions()}
      />

      {/* Admin Code Test Modal */}
      <AdminCodeTestModal
        isOpen={isTestCodeOpen}
        onClose={() => {
          setIsTestCodeOpen(false);
          setTargetQuestionForTestCode(null);
        }}
        question={targetQuestionForTestCode}
      />
    </div>
  );
};
