import React from 'react';
import { Link } from 'react-router-dom';
import type { Company, Problem } from '../../../core/types/domain';
import { TableRowSkeleton } from '../../../shared/components/ui/Skeleton';
import { getExternalProblemLinks, isExternalProblem } from '../utils/externalProblemLinks';

export type CodingQuestionListItem = Pick<
  Problem,
  | 'id'
  | 'questionId'
  | 'slug'
  | 'title'
  | 'difficulty'
  | 'topic'
  | 'category'
  | 'companies'
  | 'companyDetails'
  | 'questionPlatform'
  | 'qpfRefName'
  | 'qpfRefCode'
  | 'examPlatform'
  | 'platformName'
  | 'platformLogoUrl'
  | 'isOwnProblem'
  | 'leetCodeUrl'
  | 'gfgUrl'
  | 'hackerRankUrl'
>;

interface CodingQuestionTableProps<T extends CodingQuestionListItem> {
  questions: T[];
  companies?: Company[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  statusContent?: React.ReactNode;
  isSolved?: (question: T) => boolean;
  isBookmarked?: (question: T) => boolean;
  onBookmark?: (question: T, event: React.MouseEvent<HTMLButtonElement>) => void;
  getQuestionPath?: (question: T) => string;
  renderTitle?: (question: T) => React.ReactNode;
  renderAction?: (question: T) => React.ReactNode;
}

const difficultyNumberColor = (difficulty: string): string => {
  const normalized = difficulty.toLowerCase().trim();
  if (normalized.includes('easy')) return 'text-emerald-600 dark:text-emerald-400 font-bold';
  if (normalized.includes('medium')) return 'text-amber-500 dark:text-orange-400 font-bold';
  if (normalized.includes('hard')) return 'text-rose-600 dark:text-rose-400 font-bold';
  if (normalized.includes('basic') || normalized.includes('school')) return 'text-sky-500 dark:text-sky-400 font-bold';
  return 'text-slate-500 dark:text-slate-400 font-bold';
};

const normalizePlatformName = (raw?: string | null): { label: string; fullName: string } | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'unspecified' || lower === 'none' || lower === 'null') return null;

  if (lower.includes('leetcode')) return { label: 'LeetCode', fullName: trimmed };
  if (lower.includes('hackerrank')) return { label: 'HackerRank', fullName: trimmed };
  if (lower.includes('geeks') || lower.includes('gfg')) return { label: 'GeeksforGeeks', fullName: trimmed };
  if (lower.includes('codechef')) return { label: 'CodeChef', fullName: trimmed };
  if (lower.includes('tcs') || lower.includes('ion')) return { label: 'TCS iON', fullName: trimmed };
  if (lower.includes('aon')) return { label: 'AON', fullName: trimmed };
  if (lower.includes('mettl')) return { label: 'Mettl', fullName: trimmed };
  if (lower.includes('berri')) return { label: 'Berri Bot', fullName: trimmed };
  if (lower.includes('cocubes')) return { label: 'CoCubes', fullName: trimmed };
  if (lower.includes('iap') || lower.includes('infosys assessment')) return { label: 'Infosys IAP', fullName: trimmed };
  if (lower.includes('connect')) return { label: 'Connect 2 Code', fullName: trimmed };

  return { label: trimmed, fullName: trimmed };
};

const PlatformTextBadge: React.FC<{ question: CodingQuestionListItem }> = ({ question }) => {
  const raw =
    question.questionPlatform ||
    question.qpfRefName ||
    question.examPlatform ||
    question.platformName ||
    question.qpfRefCode;

  const platform = normalizePlatformName(raw);
  if (!platform) {
    return <span className="text-slate-400 dark:text-slate-500 text-xs">—</span>;
  }

  return (
    <span
      className="inline-flex max-w-[140px] items-center truncate rounded-lg border border-sky-200/80 bg-sky-50/80 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/35 dark:text-sky-300"
      title={platform.fullName}
    >
      <span className="truncate">{platform.label}</span>
    </span>
  );
};

const CompanyTextBadges: React.FC<{ companies: string[] }> = ({ companies }) => {
  if (!companies.length) {
    return <span className="text-slate-400 dark:text-slate-500 text-xs">—</span>;
  }

  const visibleCompanies = companies.slice(0, 2);
  const remainingCount = companies.length - visibleCompanies.length;

  return (
    <div
      className="flex items-center gap-1.5 flex-nowrap"
      title={companies.join(', ')}
    >
      {visibleCompanies.map((name, index) => (
        <span
          key={`${name}-${index}`}
          className="inline-flex max-w-[120px] items-center rounded-lg border border-slate-200/90 bg-slate-100/90 px-2.5 py-1 text-[11px] font-semibold tracking-tight text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200"
          title={name}
        >
          <span className="truncate">{name}</span>
        </span>
      ))}
      {remainingCount > 0 && (
        <span
          className="inline-flex shrink-0 items-center rounded-lg border border-slate-200/80 bg-white px-2 py-1 text-[10px] font-bold text-slate-500 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-400"
          title={`Also asked at: ${companies.slice(2).join(', ')}`}
        >
          +{remainingCount}
        </span>
      )}
    </div>
  );
};

export const CodingQuestionTable = <T extends CodingQuestionListItem>({
  questions,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No coding problems found',
  emptyDescription = 'Try adjusting your filters or search term.',
  statusContent,
  isSolved = () => false,
  isBookmarked = () => false,
  onBookmark,
  getQuestionPath = (question) => `/problems/${question.slug || question.id}`,
  renderTitle,
  renderAction,
}: CodingQuestionTableProps<T>) => {
  return (
    <div className="bg-white dark:bg-[#0D1322] border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
      <div className="overflow-x-auto overflow-y-hidden scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-slate-100 dark:border-slate-800/80 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-slate-50/50 dark:bg-slate-900/30">
              <th className="py-3 px-4 w-16 text-center shrink-0">#</th>
              <th className="py-3 px-4 min-w-[200px]">Title</th>
              <th className="py-3 px-4 w-36 whitespace-nowrap">Platform</th>
              <th className="py-3 px-4 w-44 whitespace-nowrap">Companies</th>
              <th className="py-3 px-2 w-10 text-center shrink-0"><span className="sr-only">Bookmark</span></th>
              <th className="py-3 px-4 w-28 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {statusContent ? (
              <tr><td colSpan={6}>{statusContent}</td></tr>
            ) : loading ? (
              <TableRowSkeleton rows={8} showTopic={false} showDifficulty={false} />
            ) : error ? (
              <tr><td colSpan={6} className="py-12 text-center text-slate-500 dark:text-slate-400"><div className="flex flex-col items-center gap-3"><span className="font-semibold text-sm text-slate-800 dark:text-slate-200">Unable to load coding questions</span><span className="max-w-md text-xs text-slate-400">{error}</span>{onRetry && <button type="button" onClick={onRetry} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700">Retry</button>}</div></td></tr>
            ) : questions.length === 0 ? (
              <tr><td colSpan={6} className="py-12 text-center text-slate-500 dark:text-slate-400"><div className="flex flex-col items-center gap-2"><i className="fa-solid fa-code text-2xl text-slate-300 dark:text-slate-600" /><span className="font-semibold text-sm">{emptyTitle}</span><span className="text-xs text-slate-400">{emptyDescription}</span></div></td></tr>
            ) : questions.map((question) => {
              const bookmarked = isBookmarked(question);
              const solved = isSolved(question);
              const questionId = question.questionId || question.id;
              const external = isExternalProblem(question);
              const externalLinks = external ? getExternalProblemLinks(question) : [];
              return (
                <tr key={question.id} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                  <td className={`py-3 px-4 text-center font-mono text-xs font-semibold shrink-0 ${difficultyNumberColor(question.difficulty || '')}`} title={`Question ID: ${questionId} • Difficulty: ${question.difficulty || 'Unknown'}`}>{questionId}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white min-w-[200px] text-sm">
                    {renderTitle ? (
                      renderTitle(question)
                    ) : external ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-block leading-snug">{question.title}</span>
                        <span className="inline-flex shrink-0 rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          External
                        </span>
                      </div>
                    ) : (
                      <Link to={getQuestionPath(question)} className="inline-block leading-snug transition-colors hover:text-blue-600 dark:hover:text-blue-400">
                        {question.title}
                      </Link>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap"><PlatformTextBadge question={question} /></td>
                  <td className="py-3 px-4 whitespace-nowrap"><CompanyTextBadges companies={question.companies} /></td>
                  <td className="py-3 px-2 text-center">{onBookmark && <button type="button" onClick={(event) => onBookmark(question, event)} aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark problem'} className={`rounded-md p-1 transition-colors ${bookmarked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}><i className={`fa-${bookmarked ? 'solid' : 'regular'} fa-bookmark text-xs`} /></button>}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {renderAction ? (
                      renderAction(question)
                    ) : external ? (
                      externalLinks.length > 0 ? (
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {externalLinks.map((link) => (
                            <a
                              key={link.key}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Open on ${link.label}`}
                              aria-label={`Open ${question.title} on ${link.label}`}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold no-underline shadow-2xs transition-colors ${link.badgeClassName}`}
                            >
                              <span>{link.shortLabel}</span>
                              <i className="fa-solid fa-arrow-up-right-from-square text-[9px]" />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-400">No link</span>
                      )
                    ) : solved ? (
                      <Link to={getQuestionPath(question)} className="inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-1 text-xs font-bold text-emerald-600 no-underline shadow-2xs transition-colors hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/50"><span>Solved</span></Link>
                    ) : (
                      <Link to={getQuestionPath(question)} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-3 py-1 text-xs font-bold text-blue-600 no-underline shadow-2xs transition-colors hover:bg-blue-50 dark:border-blue-800/60 dark:text-blue-400 dark:hover:bg-blue-950/50"><span>Solve</span><i className="fa-solid fa-arrow-right text-[9px]" /></Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
