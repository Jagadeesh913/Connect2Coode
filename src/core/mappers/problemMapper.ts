import type { Company, Problem, QuestionPlatformSummary, QuestionTestCase, QuestionHint } from '../types/domain';
import { extractTestCasesFromProblem, extractConstraintsFromDescription } from '../../features/admin/utils/testCaseUtils';

export type ProblemDto = {
  id?: number | string;
  questionId?: number | string;
  title?: string;
  description?: string;
  constraints?: string;
  inputFormat?: string | null;
  outputFormat?: string | null;
  timeLimit?: number | null;
  memoryLimit?: number | null;
  timeLimitSeconds?: number | null;
  memoryLimitMb?: number | null;
  askedDate?: string | null;
  difficultyId?: number;
  difficultyName?: string;
  difficultyRefName?: string;
  difficultyRefCode?: string;
  topicId?: number;
  topicName?: string;
  topicRefName?: string;
  topicRefCode?: string;
  isOwnProblem?: boolean;
  isActive?: boolean;
  companies?: Array<string | Company>;
  questionPlatform?: string | QuestionPlatformSummary | null;
  platformName?: string;
  examPlatform?: string;
  qpfRefGroupCode?: string;
  qpfRefCode?: string;
  qpfRefName?: string;
  leetCodeUrl?: string;
  gfgUrl?: string;
  hackerRankUrl?: string;
  testCases?: QuestionTestCase[];
  examples?: Array<{
    input: string;
    output: string;
    explanation?: string;
  }>;
  hints?: string[];
  questionHints?: QuestionHint[];
  codeSnippets?: Record<string, string>;
  acceptanceRate?: string;
  isSolved?: boolean;
  isBookmarked?: boolean;
};

const readCompanies = (companies: ProblemDto['companies']): string[] =>
  Array.isArray(companies)
    ? companies
        .map((company) =>
          typeof company === 'string'
            ? company.trim()
            : typeof company?.name === 'string'
            ? company.name.trim()
            : ''
        )
        .filter(Boolean)
    : [];

const readCompanyDetails = (companies: ProblemDto['companies']): Company[] | undefined => {
  if (!Array.isArray(companies)) return undefined;
  const details = companies.filter(
    (company): company is Company =>
      Boolean(company) && typeof company === 'object' && typeof company.name === 'string'
  );
  return details.length > 0 ? details : undefined;
};

export const mapProblemDto = (value: ProblemDto): Problem => {
  const id = value.id === undefined || value.id === null ? '' : String(value.id);
  const questionId =
    value.questionId !== undefined && value.questionId !== null
      ? String(value.questionId)
      : id;
  const title = typeof value.title === 'string' ? value.title : '';
  const description = typeof value.description === 'string' ? value.description : '';
  const difficulty =
    typeof value.difficultyName === 'string'
      ? value.difficultyName
      : typeof value.difficultyRefName === 'string'
      ? value.difficultyRefName
      : '';
  const topic =
    typeof value.topicName === 'string'
      ? value.topicName
      : typeof value.topicRefName === 'string'
      ? value.topicRefName
      : '';
  const platformSummary =
    value.questionPlatform && typeof value.questionPlatform === 'object'
      ? value.questionPlatform
      : null;
  const questionPlatform =
    platformSummary
      ? platformSummary.refName
      : typeof value.questionPlatform === 'string'
      ? value.questionPlatform
      : typeof value.platformName === 'string'
      ? value.platformName
      : typeof value.examPlatform === 'string'
      ? value.examPlatform
      : undefined;

  const constraints =
    typeof value.constraints === 'string' && value.constraints.trim()
      ? value.constraints
      : extractConstraintsFromDescription(description) || undefined;

  const testCases: QuestionTestCase[] | undefined = (() => {
    if (Array.isArray(value.testCases) && value.testCases.length > 0) {
      return value.testCases;
    }
    const extracted = extractTestCasesFromProblem({
      id: Number(id) || undefined,
      title,
      description,
      testCases: value.testCases,
      examples: Array.isArray(value.examples) ? value.examples : undefined,
    });
    return extracted.length > 0 ? extracted : undefined;
  })();

  const resolvedTimeLimitSeconds =
    typeof value.timeLimitSeconds === 'number' && Number.isFinite(value.timeLimitSeconds)
      ? value.timeLimitSeconds
      : typeof value.timeLimit === 'number' && Number.isFinite(value.timeLimit)
      ? value.timeLimit
      : null;
  const resolvedMemoryLimitMb =
    typeof value.memoryLimitMb === 'number' && Number.isFinite(value.memoryLimitMb)
      ? value.memoryLimitMb
      : typeof value.memoryLimit === 'number' && Number.isFinite(value.memoryLimit)
      ? value.memoryLimit
      : null;

  return {
    id,
    questionId,
    // UI route key derived from the authoritative ID, not an API alias.
    slug: id,
    title,
    description,
    constraints,
    inputFormat: typeof value.inputFormat === 'string' ? value.inputFormat : null,
    outputFormat: typeof value.outputFormat === 'string' ? value.outputFormat : null,
    timeLimit: resolvedTimeLimitSeconds ?? undefined,
    memoryLimit: resolvedMemoryLimitMb ?? undefined,
    timeLimitSeconds: resolvedTimeLimitSeconds,
    memoryLimitMb: resolvedMemoryLimitMb,
    difficulty,
    difficultyId: value.difficultyId,
    difficultyRefName: typeof value.difficultyRefName === 'string' ? value.difficultyRefName : undefined,
    difficultyRefCode: typeof value.difficultyRefCode === 'string' ? value.difficultyRefCode : undefined,
    category: topic,
    topic,
    topicId: value.topicId,
    topicRefName: typeof value.topicRefName === 'string' ? value.topicRefName : undefined,
    topicRefCode: typeof value.topicRefCode === 'string' ? value.topicRefCode : undefined,
    companies: readCompanies(value.companies),
    companyDetails: readCompanyDetails(value.companies),
    acceptanceRate: value.acceptanceRate ? String(value.acceptanceRate) : '—',
    isSolved: Boolean(value.isSolved),
    isBookmarked: Boolean(value.isBookmarked),
    isOwnProblem: value.isOwnProblem,
    isActive: typeof value.isActive === 'boolean' ? value.isActive : undefined,
    askedDate: typeof value.askedDate === 'string' ? value.askedDate : null,
    questionPlatform,
    qpfRefName: questionPlatform,
    qpfRefCode: platformSummary?.refCode || (typeof value.qpfRefCode === 'string' ? value.qpfRefCode : undefined),
    qpfRefGroupCode: platformSummary?.refGroupCode || (typeof value.qpfRefGroupCode === 'string' ? value.qpfRefGroupCode : undefined),
    platformLogoUrl: platformSummary?.logoUrl,
    examPlatform: typeof value.examPlatform === 'string' ? value.examPlatform : undefined,
    leetCodeUrl: typeof value.leetCodeUrl === 'string' ? value.leetCodeUrl : undefined,
    gfgUrl: typeof value.gfgUrl === 'string' ? value.gfgUrl : undefined,
    hackerRankUrl: typeof value.hackerRankUrl === 'string' ? value.hackerRankUrl : undefined,
    testCases,
    examples: Array.isArray(value.examples) ? value.examples : undefined,
    hints: Array.isArray(value.hints) ? value.hints.map(String) : undefined,
    questionHints: Array.isArray(value.questionHints) ? value.questionHints : undefined,
    codeSnippets:
      value.codeSnippets && typeof value.codeSnippets === 'object'
        ? value.codeSnippets
        : undefined,
  };
};
