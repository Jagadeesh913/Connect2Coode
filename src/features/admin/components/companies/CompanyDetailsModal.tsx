import { RequestStatus } from '../../../../shared/components/ui/RequestStatus';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AdminModal } from '../AdminModal';
import { ConfirmDialog } from '../../../../shared/components/ui/ConfirmDialog';
import { AdminBadge } from '../AdminBadge';
import { CompanyItem, adminCompanyService } from '../../../../services/admin/adminCompanyService';
import { companyService } from '../../../../services/companyService';
import { CompanyBrandLogo } from '../../../companies/components/CompanyBrandLogo';
import { CodingQuestionTable } from '../../../problems/components/CodingQuestionTable';
import { Skeleton } from '../../../../shared/components/ui/Skeleton';
import {
  CompanyExamFormModal,
  CompanyExamFormData,
} from './CompanyExamFormModal';
import {
  CompanyRoleFormModal,
  CompanyRoleFormData,
} from './CompanyRoleFormModal';
import {
  ExamSectionFormModal,
  ExamSectionFormData,
} from './ExamSectionFormModal';
import type {
  CompanyExamItem,
  CompanyRoleItem,
  CompanyExamSectionItem,
  CompanyExamDetailsData,
} from '../../../companies/types/companyExam';
import { toast } from '@/shared/notifications/toast';
import { getActionableErrorMessage } from '../../../../core/validation';
import { getSafeExternalUrl } from '../../../../core/security/externalUrl';
import type { Problem } from '../../../../core/types/domain';
import {
  Building2,
  ExternalLink,
  Globe,
  Hash,
  Code2,
  FileText,
  GraduationCap,
  Plus,
  Edit3,
  Clock,
  Award,
  Briefcase,
  ListTree,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  RotateCw,
  Trash2,
} from 'lucide-react';

interface CompanyDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  company: CompanyItem | null;
  loading?: boolean;
  initialTab?: 'overview' | 'exams';
}

export const CompanyDetailsModal: React.FC<CompanyDetailsModalProps> = ({
  isOpen,
  onClose,
  company,
  loading = false,
  initialTab = 'overview',
}) => {
  const safeCompanyWebsite = getSafeExternalUrl(company?.website);
  const tabSessionKey = isOpen ? `${company?.id ?? 'none'}:${initialTab}` : 'closed';
  const [tabState, setTabState] = useState<{
    sessionKey: string;
    tab: 'overview' | 'exams';
  }>({ sessionKey: tabSessionKey, tab: initialTab });
  const activeTab = tabState.sessionKey === tabSessionKey ? tabState.tab : initialTab;
  const setActiveTab = (tab: 'overview' | 'exams') => {
    setTabState({ sessionKey: tabSessionKey, tab });
  };

  // Tagged DSA Questions State
  const [problems, setProblems] = useState<Problem[]>([]);
  const [problemsLoading, setProblemsLoading] = useState<boolean>(false);

  // Recruitment Exams State
  const [exams, setExams] = useState<CompanyExamItem[]>([]);
  const [examsLoading, setExamsLoading] = useState<boolean>(false);
  const [expandedExamId, setExpandedExamId] = useState<number | null>(null);
  const [examDetailsMap, setExamDetailsMap] = useState<Record<number, CompanyExamDetailsData>>({});
  const [examDetailsLoadingMap, setExamDetailsLoadingMap] = useState<Record<number, boolean>>({});

  // Sub-modal states
  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [selectedExam, setSelectedExam] = useState<CompanyExamItem | null>(null);

  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [activeExamForRole, setActiveExamForRole] = useState<{ id: number; name: string } | null>(null);
  const [selectedRole, setSelectedRole] = useState<CompanyRoleItem | null>(null);

  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);
  const [activeExamForSection, setActiveExamForSection] = useState<{ id: number; name: string } | null>(null);
  const [selectedSection, setSelectedSection] = useState<CompanyExamSectionItem | null>(null);
  const [activeExamSections, setActiveExamSections] = useState<CompanyExamSectionItem[]>([]);
  const [defaultSectionParentId, setDefaultSectionParentId] = useState<number | null>(null);

  const [savingAction, setSavingAction] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'exam' | 'role' | 'section'; id: number; examId: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

  const readEpoch = useRef(0);
  const invalidateReads = useCallback(() => {
    readEpoch.current += 1;
  }, []);
  const [problemsError, setProblemsError] = useState<string | null>(null);
  const [examsError, setExamsError] = useState<string | null>(null);
  const [examErrors, setExamErrors] = useState<Record<number, string>>({});

  // Load tagged DSA problems
  const fetchProblems = useCallback(async (signal?: AbortSignal) => {
    if (!company?.id) return;
    const epoch = readEpoch.current;
    setProblemsLoading(true);
    setProblemsError(null);
    try {
      const res = await adminCompanyService.getCompanyProblems(company.id, signal);
      if (epoch !== readEpoch.current) return;
      setProblems(res.data);
    } catch {
      if (epoch === readEpoch.current) setProblemsError('Unable to load tagged questions.');
    } finally {
      if (epoch === readEpoch.current) setProblemsLoading(false);
    }
  }, [company?.id]);

  // Load recruitment exams
  const fetchExams = useCallback(async (signal?: AbortSignal) => {
    if (!company?.id) return;
    const companyId = Number(company.id);
    const epoch = readEpoch.current;
    setExamsLoading(true);
    setExamsError(null);
    try {
      const firstPage = await companyService.getCompanyExamsList(companyId, {
        pageSize: 50,
        pageNumber: 0,
      }, signal);
      const totalPages = firstPage.data.totalPages;
      if (!Number.isSafeInteger(totalPages) || totalPages < 0) {
        throw new Error('Unexpected company exam pagination metadata');
      }
      const pages = [firstPage];
      for (let pageNumber = 1; pageNumber < totalPages; pageNumber += 1) {
        signal?.throwIfAborted();
        pages.push(await companyService.getCompanyExamsList(
          companyId,
          { pageSize: 50, pageNumber },
          signal
        ));
      }
      if (epoch !== readEpoch.current) return;
      const seen = new Set<number>();
      const content = pages
        .flatMap((page) => page.data.content)
        .filter((exam) => {
          if (seen.has(exam.id)) return false;
          seen.add(exam.id);
          return true;
        });
      setExams(content);
    } catch {
      if (epoch === readEpoch.current) setExamsError('Unable to load company exams.');
    } finally {
      if (epoch === readEpoch.current) setExamsLoading(false);
    }
  }, [company?.id]);

  // Load specific exam details (roles & pattern sections)
  const fetchExamDetails = useCallback(async (examId: number) => {
    const epoch = readEpoch.current;
    setExamErrors((prev) => ({ ...prev, [examId]: '' }));
    setExamDetailsLoadingMap((prev) => ({ ...prev, [examId]: true }));
    try {
      const res = await companyService.getCompanyExamDetails(examId);
      if (epoch !== readEpoch.current) return;
      if (res?.data) {
        setExamDetailsMap((prev) => ({ ...prev, [examId]: res.data }));
      }
    } catch {
      if (epoch === readEpoch.current) setExamErrors((prev) => ({ ...prev, [examId]: 'Unable to load exam details.' }));
    } finally {
      if (epoch === readEpoch.current) setExamDetailsLoadingMap((prev) => ({ ...prev, [examId]: false }));
    }
  }, []);

  useEffect(() => {
    readEpoch.current++;
    setExamDetailsMap({});
    setExamDetailsLoadingMap({});
    setExamErrors({});
    setProblems([]);
    setExams([]);
    if (!isOpen || !company?.id) {
      setProblems([]);
      setExams([]);
      setExpandedExamId(null);
      return;
    }

    return invalidateReads;
  }, [isOpen, company?.id, invalidateReads]);

  useEffect(() => {
    if (!isOpen || !company?.id) return;
    const controller = new AbortController();
    if (activeTab === 'overview') {
      void fetchProblems(controller.signal);
    } else {
      void fetchExams(controller.signal);
    }
    return () => {
      controller.abort();
      invalidateReads();
    };
  }, [activeTab, company?.id, fetchExams, fetchProblems, invalidateReads, isOpen]);

  const toggleExpandExam = (examId: number) => {
    if (expandedExamId === examId) {
      setExpandedExamId(null);
    } else {
      setExpandedExamId(examId);
      if (!examDetailsMap[examId]) {
        fetchExamDetails(examId);
      }
    }
  };

  // --- Handlers: Company Exam CRUD ---
  const handleOpenCreateExam = () => {
    setSelectedExam(null);
    setIsExamModalOpen(true);
  };

  const handleOpenEditExam = (exam: CompanyExamItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedExam(exam);
    setIsExamModalOpen(true);
  };

  const handleSaveExam = async (formData: CompanyExamFormData) => {
    if (!company?.id) return;
    setSavingAction(true);
    try {
      await adminCompanyService.saveOrUpdateCompanyExam({
        id: formData.id,
        companyId: Number(company.id),
        examName: formData.examName,
        year: formData.year,
        description: formData.description,
        totalDurationMinutes: formData.totalDurationMinutes,
        totalQuestions: formData.totalQuestions,
        totalMarks: formData.totalMarks,
        sourceUrl: formData.sourceUrl,
        isActive: formData.isActive,
      });
      toast.success(formData.id ? 'Company Exam updated successfully' : 'Company Exam created successfully');
      setIsExamModalOpen(false);
      await fetchExams();
    } catch (err: unknown) {
      toast.error(getActionableErrorMessage(err, 'Failed to save company exam.'));
    } finally {
      setSavingAction(false);
    }
  };

  // --- Handlers: Company Role CRUD ---
  const handleOpenCreateRole = (examId: number, examName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveExamForRole({ id: examId, name: examName });
    setSelectedRole(null);
    setIsRoleModalOpen(true);
  };

  const handleOpenEditRole = (
    examId: number,
    examName: string,
    role: CompanyRoleItem,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    setActiveExamForRole({ id: examId, name: examName });
    setSelectedRole(role);
    setIsRoleModalOpen(true);
  };

  const handleSaveRole = async (formData: CompanyRoleFormData) => {
    if (!activeExamForRole) return;
    setSavingAction(true);
    try {
      await adminCompanyService.saveOrUpdateCompanyRole({
        id: formData.id,
        companyExamId: activeExamForRole.id,
        roleName: formData.roleName,
        roleCode: formData.roleCode,
        salary: formData.salary,
        description: formData.description,
      });
      toast.success(formData.id ? 'Company Role updated successfully' : 'Company Role added successfully');
      setIsRoleModalOpen(false);
      await fetchExamDetails(activeExamForRole.id);
    } catch (err: unknown) {
      toast.error(getActionableErrorMessage(err, 'Failed to save company role.'));
    } finally {
      setSavingAction(false);
    }
  };

  // --- Handlers: Exam Section CRUD ---
  const handleOpenCreateSection = (
    examId: number,
    examName: string,
    existingSections: CompanyExamSectionItem[],
    e: React.MouseEvent,
    parentId: number | null = null
  ) => {
    e.stopPropagation();
    setActiveExamForSection({ id: examId, name: examName });
    setActiveExamSections(existingSections);
    setDefaultSectionParentId(parentId);
    setSelectedSection(null);
    setIsSectionModalOpen(true);
  };

  const handleOpenEditSection = (
    examId: number,
    examName: string,
    section: CompanyExamSectionItem,
    existingSections: CompanyExamSectionItem[],
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    setActiveExamForSection({ id: examId, name: examName });
    setActiveExamSections(existingSections);
    setDefaultSectionParentId(null);
    setSelectedSection(section);
    setIsSectionModalOpen(true);
  };

  const handleSaveSection = async (formData: ExamSectionFormData) => {
    if (!activeExamForSection) return;
    setSavingAction(true);
    try {
      await adminCompanyService.saveOrUpdateExamSection({
        id: formData.id,
        companyExamId: activeExamForSection.id,
        parentSectionId: formData.parentSectionId,
        sectionName: formData.sectionName,
        sectionTypeId: formData.sectionTypeId,
        questionTypeId: formData.questionTypeId,
        questionCount: formData.questionCount,
        durationMinutes: formData.durationMinutes,
        totalMarks: formData.totalMarks,
        sequenceNumber: formData.sequenceNumber,
      });
      toast.success(formData.id ? 'Exam Section updated successfully' : 'Exam Section created successfully');
      setIsSectionModalOpen(false);
      setSelectedSection(null);
      setDefaultSectionParentId(null);
      await fetchExamDetails(activeExamForSection.id);
    } catch (err: unknown) {
      toast.error(getActionableErrorMessage(err, 'Failed to save exam section.'));
    } finally {
      setSavingAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'exam') {
        await adminCompanyService.deleteCompanyExam(deleteTarget.id);
        setExpandedExamId(null);
        setExamDetailsMap((previous) => {
          const next = { ...previous };
          delete next[deleteTarget.id];
          return next;
        });
        await fetchExams();
      } else {
        if (deleteTarget.kind === 'role') await adminCompanyService.deleteCompanyRole(deleteTarget.id);
        else await adminCompanyService.deleteExamSection(deleteTarget.id);
        await fetchExamDetails(deleteTarget.examId);
      }
      toast.success(`${deleteTarget.kind === 'exam' ? 'Exam' : deleteTarget.kind === 'role' ? 'Role' : 'Section'} deleted successfully.`);
      setDeleteTarget(null);
    } catch (err: unknown) {
      toast.error(getActionableErrorMessage(err, 'Failed to delete record.'));
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  if (!company && !loading) return null;

  return (
    <>
      <AdminModal
        isOpen={isOpen}
        onClose={onClose}
        title={company?.name ? company.name : 'Company Management'}
        subtitle="Manage entity profile, recruitment exams, hiring roles, and pattern sections"
        icon={<Building2 className="w-5 h-5 text-blue-600" />}
        maxWidth="2xl"
        footer={
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-mono text-slate-400">
              Company ID: #{company?.id}
            </span>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-all cursor-pointer font-sans shadow-xs"
            >
              Close
            </button>
          </div>
        }
      >
        {loading ? (
          <div role="status" aria-label="Loading company information" className="space-y-4 p-2">
            <div className="flex items-center gap-4"><Skeleton className="h-14 w-14 rounded-2xl" /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-3 w-3/4" /></div></div>
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-2xl" />
          </div>
        ) : company ? (
          <div className="flex flex-col gap-4 font-sans text-xs">
            {/* Header Banner */}
            <div className="flex items-center gap-4 p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl">
              <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-800 p-2.5 flex items-center justify-center shrink-0 overflow-hidden border border-slate-200 dark:border-slate-700 shadow-xs">
                <CompanyBrandLogo
                  name={company.name}
                  logo={company.logo}
                  website={company.website}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap justify-between">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {company.name}
                    </h3>
                    <AdminBadge
                      variant={company.isActive !== false ? 'success' : 'neutral'}
                      dot
                      size="sm"
                    >
                      {company.isActive !== false ? 'Active' : 'Inactive'}
                    </AdminBadge>
                  </div>

                  {safeCompanyWebsite && (
                    <a
                      href={safeCompanyWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline font-mono truncate flex items-center gap-1 shrink-0"
                    >
                      <span>{(company.website || safeCompanyWebsite).replace(/^https?:\/\//, '')}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                </div>

                {company.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {company.description}
                  </p>
                )}
              </div>
            </div>

            {/* TAB SELECTOR: Overview & DSA vs Recruitment Exams */}
            <div className="flex items-center gap-2 p-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  activeTab === 'overview'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Overview & Tagged DSA</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {problems.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('exams')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  activeTab === 'exams'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                <span>Recruitment Exams & Patterns</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {exams.length}
                </span>
              </button>
            </div>

            {/* TAB 1: OVERVIEW & TAGGED DSA */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800/80 rounded-xl flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold flex items-center gap-1">
                      <Hash className="w-3 h-3 text-purple-500" /> Database Identifier
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                      #{company.id}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800/80 rounded-xl flex flex-col gap-0.5">
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold flex items-center gap-1">
                      <Globe className="w-3 h-3 text-blue-500" /> Web Presence
                    </span>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate mt-0.5">
                      {company.website || 'No official URL configured'}
                    </span>
                  </div>
                </div>

                {/* Tagged Problems Section */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      <Code2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>Tagged DSA Questions ({problems.length})</span>
                    </div>
                  </div>

                  <CodingQuestionTable
                    questions={problems}
                    companies={company ? [company] : []}
                    loading={problemsLoading}
                    error={problemsError}
                    onRetry={() => void fetchProblems()}
                    emptyTitle="No tagged coding questions"
                    emptyDescription="No coding questions are currently tagged to this company."
                  />
                </div>
              </div>
            )}

            {/* TAB 2: RECRUITMENT EXAMS, ROLES & SECTIONS */}
            {activeTab === 'exams' && (
              <div className="space-y-4">
                {/* Action Bar */}
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Company Recruitment Exams ({exams.length})
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Configure drive blueprints, CTC packages, and section-wise syllabus.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void fetchExams()}
                      disabled={examsLoading}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                      title="Refresh Exams"
                    >
                      <RotateCw className={`w-3.5 h-3.5 ${examsLoading ? 'animate-spin text-blue-600' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenCreateExam}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Exam</span>
                    </button>
                  </div>
                </div>

                {/* Exams List */}
                <RequestStatus error={examsError} onRetry={fetchExams} />
                {examsLoading && exams.length === 0 ? (
                  <div role="status" aria-label="Loading company exams" className="space-y-3">
                    <Skeleton className="h-24 w-full rounded-2xl" count={3} />
                  </div>
                ) : examsError && exams.length === 0 ? null : exams.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
                    <GraduationCap className="w-8 h-8 text-slate-400 mx-auto" />
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                      No recruitment exams published for {company.name} yet.
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenCreateExam}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Recruitment Exam</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                    {exams.map((exam) => {
                      const isExpanded = expandedExamId === exam.id;
                      const details = examDetailsMap[exam.id];
                      const detailsLoading = examDetailsLoadingMap[exam.id];
                      const roles = details?.roles || [];
                      const rounds = details?.pattern || [];
                      const flatSections: CompanyExamSectionItem[] = [];
                      const collectSections = (items: CompanyExamSectionItem[]) => {
                        items.forEach((item) => {
                          flatSections.push(item);
                          collectSections(item.sections ?? []);
                        });
                      };
                      collectSections(rounds);
                      const renderChildren = (items: CompanyExamSectionItem[]): React.ReactNode => (
                        <div className="pl-4 sm:pl-5 space-y-1.5 border-l-2 border-blue-500/30">
                          {items.map((section, sIdx) => (
                            <div key={section.id || `sub-${sIdx}`} className="space-y-1.5">
                              <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/60 flex items-center justify-between gap-2 text-[11px]">
                                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                  <span className="w-5 h-5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                                    {section.sequenceNumber || sIdx + 1}
                                  </span>
                                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                    {section.sectionName}
                                  </span>
                                  {section.sectionType?.refName && (
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                      ({section.sectionType.refName})
                                    </span>
                                  )}
                                  {section.questionType && (
                                    <span className="px-1.5 py-0.2 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 text-[10px] font-bold border border-blue-200/60 dark:border-blue-900/40">
                                      {section.questionType.refName || section.questionType.refCode}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {(section.durationMinutes ?? 0) > 0 && (
                                    <span className="text-slate-500 font-mono text-[10px]">
                                      {section.durationMinutes}m
                                    </span>
                                  )}
                                  {section.questionCount !== null && section.questionCount !== undefined && (
                                    <span className="text-slate-500 font-mono text-[10px]">
                                      {section.questionCount} Qs
                                    </span>
                                  )}
                                  {(section.totalMarks ?? 0) > 0 && (
                                    <span className="text-slate-500 font-mono text-[10px]">
                                      {section.totalMarks} M
                                    </span>
                                  )}
                                  <button type="button" onClick={(e) => handleOpenCreateSection(exam.id, exam.examName, flatSections, e, section.id)} aria-label={`Add subsection under ${section.sectionName}`} title="Add Sub-section" className="p-1 text-blue-600 cursor-pointer"><Plus className="w-3 h-3" /></button>
                                  <button type="button" onClick={(e) => handleOpenEditSection(exam.id, exam.examName, section, flatSections, e)} aria-label={`Edit ${section.sectionName}`} title="Edit Section" className="p-1 text-slate-500 hover:text-amber-600 cursor-pointer"><Edit3 className="w-3 h-3" /></button>
                                  <button type="button" onClick={() => setDeleteTarget({ kind: 'section', id: section.id, examId: exam.id, name: section.sectionName })} disabled={deleting} aria-label={`Delete ${section.sectionName}`} title="Delete Section" className="p-1 text-slate-500 hover:text-red-600 cursor-pointer disabled:opacity-50"><Trash2 className="w-3 h-3" /></button>
                                </div>
                              </div>
                              {section.sections?.length ? renderChildren(section.sections) : null}
                            </div>
                          ))}
                        </div>
                      );

                      return (
                        <div
                          key={exam.id}
                          className="rounded-2xl bg-white dark:bg-[#0D1322] border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden transition-all"
                        >
                          {/* Exam Card Header */}
                          <div
                            onClick={() => toggleExpandExam(exam.id)}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <div className="flex items-start gap-3">
                              <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-900/50 flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                                {exam.year || '2026'}
                              </span>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h5 className="text-sm font-extrabold text-slate-900 dark:text-white">
                                    {exam.examName}
                                  </h5>
                                  <AdminBadge
                                    variant={exam.isActive !== false ? 'success' : 'neutral'}
                                    dot
                                    size="sm"
                                  >
                                    {exam.isActive !== false ? 'Active' : 'Inactive'}
                                  </AdminBadge>
                                </div>
                                <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex-wrap">
                                  <span className="flex items-center gap-1 font-mono">
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    {exam.totalDurationMinutes} mins
                                  </span>
                                  <span className="flex items-center gap-1 font-mono">
                                    <FileText className="w-3 h-3 text-slate-400" />
                                    {exam.totalQuestions} questions
                                  </span>
                                  <span className="flex items-center gap-1 font-mono">
                                    <Award className="w-3 h-3 text-slate-400" />
                                    {exam.totalMarks} marks
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-center" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={(e) => handleOpenEditExam(exam, e)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-600 hover:border-amber-400 transition-colors shadow-2xs cursor-pointer"
                                title="Edit Exam Specifications"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" onClick={() => setDeleteTarget({ kind: 'exam', id: exam.id, examId: exam.id, name: exam.examName })} disabled={deleting} aria-label={`Delete exam ${exam.examName}`} className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer disabled:opacity-50"><Trash2 className="w-3.5 h-3.5" /></button>
                              <button
                                type="button"
                                onClick={() => toggleExpandExam(exam.id)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 transition-colors shadow-2xs cursor-pointer flex items-center gap-1 text-[11px] font-semibold"
                              >
                                <span>{isExpanded ? 'Hide Structure' : 'Manage Roles & Pattern'}</span>
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>

                          {/* Expanded Nested Manager: Roles & Sections */}
                          {isExpanded && (
                            <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/30 space-y-5">
                              <RequestStatus error={examErrors[exam.id]} onRetry={() => fetchExamDetails(exam.id)} />
                              {detailsLoading ? (
                                <div role="status" aria-label="Loading exam roles and pattern" className="space-y-3 py-2">
                                  <Skeleton className="h-16 w-full rounded-xl" />
                                  <Skeleton className="h-28 w-full rounded-xl" />
                                </div>
                              ) : examErrors[exam.id] && !details ? null : (
                                <>
                                  {/* 1. ROLES MANAGER */}
                                  <div className="space-y-2.5">
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                        <Briefcase className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                        <span>Associated Roles & CTC Packages ({roles.length})</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => handleOpenCreateRole(exam.id, exam.examName, e)}
                                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-600 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3" />
                                        <span>Add Role</span>
                                      </button>
                                    </div>

                                    {roles.length === 0 ? (
                                      <div className="p-3 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 italic text-center">
                                        No roles added to this recruitment exam yet.
                                      </div>
                                    ) : (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        {roles.map((role) => (
                                          <div
                                            key={role.id}
                                            className="p-3 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-start justify-between gap-2"
                                          >
                                            <div className="space-y-0.5 min-w-0">
                                              <div className="flex items-center gap-1.5">
                                                <span className="font-extrabold text-slate-900 dark:text-white">
                                                  {role.roleName}
                                                </span>
                                                <span className="px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-mono font-bold">
                                                  {role.roleCode}
                                                </span>
                                              </div>
                                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                                <IndianRupee className="w-2.5 h-2.5" />
                                                {role.salary || 'Package details awaited'}
                                              </span>
                                              {role.description && (
                                                <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                                                  {role.description}
                                                </p>
                                              )}
                                            </div>

                                            <div className="flex items-center gap-1"><button
                                              type="button"
                                              onClick={(e) => handleOpenEditRole(exam.id, exam.examName, role, e)}
                                              className="p-1 rounded-md text-slate-400 hover:text-amber-600 transition-colors cursor-pointer"
                                              title="Edit Role"
                                            >
                                              <Edit3 className="w-3.5 h-3.5" />
                                            </button><button type="button" onClick={() => setDeleteTarget({ kind: 'role', id: role.id, examId: exam.id, name: role.roleName })} disabled={deleting} aria-label={`Delete role ${role.roleName}`} className="p-1 text-slate-400 hover:text-red-600 cursor-pointer disabled:opacity-50"><Trash2 className="w-3.5 h-3.5" /></button></div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  {/* 2. EXAM PATTERN & SECTIONS MANAGER */}
                                  <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                        <ListTree className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                        <span>Exam Rounds & Syllabus Sections ({flatSections.length})</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => handleOpenCreateSection(exam.id, exam.examName, flatSections, e)}
                                        className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-600 border border-blue-200 dark:border-blue-800 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                                      >
                                        <Plus className="w-3 h-3" />
                                        <span>Add Section / Round</span>
                                      </button>
                                    </div>

                                    {rounds.length === 0 ? (
                                      <div className="p-3 rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 italic text-center">
                                        No assessment rounds or sections configured yet.
                                      </div>
                                    ) : (
                                      <div className="space-y-2">
                                        {rounds.map((round, rIdx) => (
                                          <div
                                            key={round.id || `r-${rIdx}`}
                                            className="rounded-xl bg-white dark:bg-[#0D1322] border border-slate-200/90 dark:border-slate-800 p-3 space-y-2 shadow-2xs"
                                          >
                                            <div className="flex items-center justify-between gap-2">
                                              <div className="flex items-center gap-2">
                                                <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center justify-center">
                                                  {round.sequenceNumber || rIdx + 1}
                                                </span>
                                                <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                                                  {round.sectionName}
                                                </span>
                                                <span className="text-[10px] text-slate-400 font-mono">
                                                  ({round.sectionType?.refName || 'Round'})
                                                </span>
                                              </div>

                                              <div className="flex items-center gap-2">
                                                {(round.durationMinutes ?? 0) > 0 && (
                                                  <span className="text-[10px] text-slate-500 font-mono">
                                                    {round.durationMinutes}m
                                                  </span>
                                                )}
                                                <button type="button" onClick={(e) => handleOpenCreateSection(exam.id, exam.examName, flatSections, e, round.id)} aria-label={`Add section under ${round.sectionName}`} className="p-1 text-blue-600 cursor-pointer"><Plus className="w-3 h-3" /></button>
                                                <button
                                                  type="button"
                                                  onClick={(e) => handleOpenEditSection(exam.id, exam.examName, round, flatSections, e)}
                                                  className="p-1 text-slate-400 hover:text-amber-600 transition-colors cursor-pointer"
                                                  title="Edit Round"
                                                >
                                                  <Edit3 className="w-3 h-3" />
                                                </button>
                                                <button type="button" onClick={() => setDeleteTarget({ kind: 'section', id: round.id, examId: exam.id, name: round.sectionName })} disabled={deleting} aria-label={`Delete round ${round.sectionName}`} className="p-1 text-slate-400 hover:text-red-600 cursor-pointer disabled:opacity-50"><Trash2 className="w-3 h-3" /></button>
                                              </div>
                                            </div>

                                            {round.sections?.length ? renderChildren(round.sections) : null}
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : null}
      </AdminModal>

      {/* Sub-Modal: Create / Edit Company Exam */}
      {company?.id && (
        <CompanyExamFormModal
          isOpen={isExamModalOpen}
          onClose={() => setIsExamModalOpen(false)}
          onSubmit={handleSaveExam}
          companyId={Number(company.id)}
          companyName={company.name}
          initialData={selectedExam}
          submitting={savingAction}
        />
      )}

      {/* Sub-Modal: Create / Edit Company Role */}
      {activeExamForRole && (
        <CompanyRoleFormModal
          isOpen={isRoleModalOpen}
          onClose={() => setIsRoleModalOpen(false)}
          onSubmit={handleSaveRole}
          companyExamId={activeExamForRole.id}
          examName={activeExamForRole.name}
          initialData={selectedRole}
          submitting={savingAction}
        />
      )}

      {/* Sub-Modal: Create / Edit Exam Section / Round */}
      {activeExamForSection && (
        <ExamSectionFormModal
          isOpen={isSectionModalOpen}
          onClose={() => {
            if (savingAction) return;
            setIsSectionModalOpen(false);
            setSelectedSection(null);
            setDefaultSectionParentId(null);
          }}
          onSubmit={handleSaveSection}
          companyExamId={activeExamForSection.id}
          examName={activeExamForSection.name}
          existingSections={activeExamSections}
          defaultParentId={defaultSectionParentId}
          initialData={selectedSection}
          submitting={savingAction}
        />
      )}
      <ConfirmDialog isOpen={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)} onConfirm={handleConfirmDelete} title={`Delete ${deleteTarget?.kind ?? 'record'}?`} description={deleteTarget ? `Delete ${deleteTarget.name}? Related records may also be affected.` : ''} confirmLabel="Delete" variant="danger" submitting={deleting} />
    </>
  );
};
