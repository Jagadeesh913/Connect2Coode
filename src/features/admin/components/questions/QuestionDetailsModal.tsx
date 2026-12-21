import React from 'react';
import { AdminModal } from '../AdminModal';
import { AdminBadge } from '../AdminBadge';
import { QuestionPayload } from '../../../../services/questionService';
import { Skeleton } from '../../../../shared/components/ui/Skeleton';
import { getSafeExternalUrl, getSafeRemoteImageUrl } from '../../../../core/security/externalUrl';
import {
  Code2,
  Terminal,
  Lightbulb,
  Building2,
  Calendar,
  Layers,
  FileText,
  ExternalLink,
  Globe,
} from 'lucide-react';

interface QuestionDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  question: QuestionPayload | null;
  loading?: boolean;
  onOpenTestCode?: (question: QuestionPayload) => void;
}

export const QuestionDetailsModal: React.FC<QuestionDetailsModalProps> = ({
  isOpen,
  onClose,
  question,
  loading = false,
  onOpenTestCode,
}) => {
  if (!question && !loading) return null;

  const getDifficultyVariant = (diff?: string) => {
    const d = (diff || '').toLowerCase();
    if (d.includes('easy') || d.includes('basic')) return 'easy';
    if (d.includes('med')) return 'medium';
    if (d.includes('hard')) return 'hard';
    return 'neutral';
  };

  const formatAskedDate = (dateStr?: string | null) => {
    if (!dateStr) return null;
    try {
      const date = new Date(dateStr);
      if (!isNaN(date.getTime())) {
        return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
      }
    } catch {}
    return dateStr;
  };

  const formattedAskedDate = formatAskedDate(question?.askedDate);
  const qRec = question as Record<string, unknown> | null;
  const platformSummary =
    typeof question?.questionPlatform === 'object' && question.questionPlatform !== null
      ? question.questionPlatform
      : null;
  const platformLogo = getSafeRemoteImageUrl(platformSummary?.logoUrl);
  const safeLeetCodeUrl = getSafeExternalUrl(question?.leetCodeUrl);
  const safeGfgUrl = getSafeExternalUrl(question?.gfgUrl);
  const safeHackerRankUrl = getSafeExternalUrl(question?.hackerRankUrl);
  const platformDisplayName =
    question?.qpfRefName ||
    platformSummary?.refName ||
    (typeof question?.questionPlatform === 'string' ? question.questionPlatform : '') ||
    (qRec?.platformName as string | undefined) ||
    (qRec?.platform as string | undefined) ||
    '';

  const rawDifficulty =
    question?.difficultyRefName ||
    (qRec?.difficultyName as string | undefined) ||
    (qRec?.difficulty as string | undefined) ||
    question?.difficultyRefCode;

  const rawTopic =
    question?.topicRefName ||
    (qRec?.topicName as string | undefined) ||
    (qRec?.category as string | undefined) ||
    (qRec?.topic as string | undefined);

  return (
    <AdminModal
      isOpen={isOpen}
      onClose={onClose}
      title={question?.title ? `#${question.id || ''}: ${question.title}` : 'Question Details'}
      subtitle="Complete problem statement, constraints, attached test cases, and company tags"
      icon={<Code2 className="w-5 h-5" />}
      maxWidth="2xl"
      footer={
        <div className="flex items-center justify-between w-full">
          {question && question.isOwnProblem !== false && onOpenTestCode && (
            <button
              onClick={() => {
                onClose();
                onOpenTestCode(question);
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-2 shadow-xs hover:shadow-md cursor-pointer font-sans"
              title="Open Admin Code Runner & Tester"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Test Runtime Execution</span>
            </button>
          )}
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-all cursor-pointer font-sans ml-auto shadow-xs"
          >
            Close Inspector
          </button>
        </div>
      }
    >
      {loading ? (
        <div role="status" aria-label="Loading question details" className="space-y-4 p-2">
          <div className="flex gap-2"><Skeleton className="h-6 w-20 rounded-full" /><Skeleton className="h-6 w-24 rounded-full" /></div>
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : question ? (
        <div className="flex flex-col gap-5 font-sans text-xs">
          {/* Metadata Badges */}
          <div className="flex items-center gap-2 flex-wrap pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
            {question.id && (
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-mono text-[11px] font-bold">
                ID: #{question.id}
              </span>
            )}

            <AdminBadge
              variant={getDifficultyVariant(rawDifficulty)}
              size="sm"
            >
              {rawDifficulty || 'Medium'}
            </AdminBadge>

            {rawTopic && (
              <AdminBadge variant="primary" size="sm">
                {rawTopic}
              </AdminBadge>
            )}

            {platformDisplayName && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold">
                {platformLogo && (
                  <img
                    src={platformLogo}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-3.5 h-3.5 object-contain"
                  />
                )}
                <span>Platform: {platformDisplayName}</span>
              </span>
            )}

            <AdminBadge
              variant={question.isOwnProblem !== false ? 'primary' : 'neutral'}
              size="sm"
            >
              {question.isOwnProblem !== false ? 'Internal Native' : 'External Platform'}
            </AdminBadge>

            <AdminBadge
              variant={question.isActive !== false ? 'success' : 'neutral'}
              dot
              size="sm"
            >
              {question.isActive !== false ? 'Active' : 'Disabled'}
            </AdminBadge>

            {formattedAskedDate && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                <Calendar className="w-3 h-3 text-slate-400" /> Asked: {formattedAskedDate}
              </span>
            )}

            {question.isOwnProblem !== false && (question.timeLimitSeconds ?? question.timeLimit) !== undefined && (question.timeLimitSeconds ?? question.timeLimit) !== null && (
              <AdminBadge variant="neutral" size="sm">
                Time Limit: {question.timeLimitSeconds ?? question.timeLimit}s
              </AdminBadge>
            )}

            {question.isOwnProblem !== false && (question.memoryLimitMb ?? question.memoryLimit) !== undefined && (question.memoryLimitMb ?? question.memoryLimit) !== null && (
              <AdminBadge variant="neutral" size="sm">
                Memory Limit: {question.memoryLimitMb ?? question.memoryLimit} MB
              </AdminBadge>
            )}
          </div>

          {/* External Reference / Challenge Links */}
          {(question.isOwnProblem === false || safeLeetCodeUrl || safeGfgUrl || safeHackerRankUrl) && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <Globe className="w-3.5 h-3.5 text-blue-600" />
                <span>External Challenge Links</span>
              </div>
              {safeLeetCodeUrl || safeGfgUrl || safeHackerRankUrl ? (
                <div className="flex items-center gap-2.5 flex-wrap">
                  {safeLeetCodeUrl && (
                    <a
                      href={safeLeetCodeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-semibold text-xs hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
                    >
                      <span>LeetCode</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {safeGfgUrl && (
                    <a
                      href={safeGfgUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold text-xs hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
                    >
                      <span>GeeksforGeeks</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {safeHackerRankUrl && (
                    <a
                      href={safeHackerRankUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 font-semibold text-xs hover:bg-green-100 dark:hover:bg-green-900/60 transition-colors"
                    >
                      <span>HackerRank</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-xs italic text-slate-400">
                  No external platform links are configured for this problem.
                </p>
              )}
            </div>
          )}

          {/* Problem Statement */}
          {question.isOwnProblem !== false && question.description && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                <span>Problem Statement</span>
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed text-xs">
                {question.description}
              </div>
            </div>
          )}

          {/* Constraints */}
          {question.isOwnProblem !== false && question.constraints && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Constraints
              </span>
              <div className="p-3.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800/80 rounded-xl font-mono text-slate-700 dark:text-slate-300 text-xs whitespace-pre-wrap">
                {question.constraints}
              </div>
            </div>
          )}

          {/* Input / Output Format */}
          {question.isOwnProblem !== false && (question.inputFormat || question.outputFormat) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {question.inputFormat && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Input Format
                  </span>
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800/80 rounded-xl text-slate-700 dark:text-slate-300 text-xs whitespace-pre-wrap">
                    {question.inputFormat}
                  </div>
                </div>
              )}
              {question.outputFormat && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Output Format
                  </span>
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800/80 rounded-xl text-slate-700 dark:text-slate-300 text-xs whitespace-pre-wrap">
                    {question.outputFormat}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tagged Companies */}
          {question.companies && question.companies.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <Building2 className="w-3.5 h-3.5 text-purple-600" />
                <span>Tagged Hiring Companies</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {question.companies.map((c: unknown, i: number) => {
                  const cRec = c as Record<string, unknown> | null;
                  const companyName = typeof c === 'object' && c !== null ? (cRec?.name as string | undefined) || (cRec?.companyName as string | undefined) || '' : String(c);
                  const companyId = cRec?.id as string | number | undefined;
                  return (
                    <span
                      key={companyId ? `comp-${companyId}` : `comp-name-${companyName || i}-${i}`}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-semibold"
                    >
                      <Building2 className="w-3 h-3" />
                      {companyName}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Test Cases Preview */}
          {question.isOwnProblem !== false && question.testCases && question.testCases.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Configured Test Cases ({question.testCases.length})</span>
                </div>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {question.testCases.map((tc, idx) => (
                  <div
                    key={tc.id ? `tc-${tc.id}` : `tc-idx-${idx}`}
                    className="p-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 rounded-xl space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          Case #{idx + 1}
                        </span>
                        {(tc.typeRefName || tc.typeRefCode) && (
                          <AdminBadge variant="primary" size="sm">
                            {tc.typeRefName || tc.typeRefCode}
                          </AdminBadge>
                        )}
                      </div>
                      <AdminBadge
                        variant={tc.isHidden ? 'neutral' : 'success'}
                        size="sm"
                      >
                        {tc.isHidden ? 'Hidden Evaluation Case' : 'Visible Sample Case'}
                      </AdminBadge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                      <div>
                        <span className="text-slate-400 block mb-0.5">Input:</span>
                        <pre className="p-2 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 whitespace-pre-wrap overflow-x-auto">
                          {tc.input}
                        </pre>
                      </div>
                      <div>
                        <span className="text-slate-400 block mb-0.5">Expected Output:</span>
                        <pre className="p-2 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 whitespace-pre-wrap overflow-x-auto">
                          {tc.expectedOutput}
                        </pre>
                      </div>
                    </div>
                    {tc.explanation && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-sans pt-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Explanation: </span>
                        {tc.explanation}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hints Section */}
          {question.isOwnProblem !== false && question.questionHints && question.questionHints.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Hints ({question.questionHints.length})</span>
              </div>
              <div className="space-y-1.5">
                {question.questionHints.map((hint, i) => (
                  <div
                    key={hint.id ? `hint-${hint.id}` : `hint-idx-${i}`}
                    className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 text-amber-900 dark:text-amber-200 text-xs"
                  >
                    <span className="font-bold mr-1.5">Hint {i + 1}:</span>
                    {hint.hintText || (hint as { hint?: string }).hint}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </AdminModal>
  );
};
