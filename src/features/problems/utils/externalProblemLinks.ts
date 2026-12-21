import { getSafeExternalUrl } from '../../../core/security/externalUrl';

export interface ExternalProblemLinkSource {
  isOwnProblem?: boolean;
  leetCodeUrl?: string | null;
  gfgUrl?: string | null;
  hackerRankUrl?: string | null;
}

export interface ExternalProblemLink {
  key: 'leetcode' | 'gfg' | 'hackerrank';
  label: string;
  shortLabel: string;
  url: string;
  badgeClassName: string;
  buttonClassName: string;
}

/**
 * Returns only the validated, non-empty external platform links attached to a question.
 * The number of returned links depends strictly on what the question provides.
 */
export function getExternalProblemLinks(
  source?: ExternalProblemLinkSource | null
): ExternalProblemLink[] {
  if (!source) return [];

  const links: ExternalProblemLink[] = [];
  const safeLeetCode = getSafeExternalUrl(source.leetCodeUrl);
  const safeGfg = getSafeExternalUrl(source.gfgUrl);
  const safeHackerRank = getSafeExternalUrl(source.hackerRankUrl);

  if (safeLeetCode) {
    links.push({
      key: 'leetcode',
      label: 'LeetCode',
      shortLabel: 'LC',
      url: safeLeetCode,
      badgeClassName:
        'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60',
      buttonClassName:
        'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-700 dark:text-amber-300',
    });
  }

  if (safeGfg) {
    links.push({
      key: 'gfg',
      label: 'GeeksforGeeks',
      shortLabel: 'GFG',
      url: safeGfg,
      badgeClassName:
        'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60',
      buttonClassName:
        'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
    });
  }

  if (safeHackerRank) {
    links.push({
      key: 'hackerrank',
      label: 'HackerRank',
      shortLabel: 'HR',
      url: safeHackerRank,
      badgeClassName:
        'bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 hover:bg-green-100 dark:hover:bg-green-900/60',
      buttonClassName:
        'bg-green-500/10 hover:bg-green-500/20 border-green-500/30 text-green-700 dark:text-green-300',
    });
  }

  return links;
}

export function isExternalProblem(source?: ExternalProblemLinkSource | null): boolean {
  return source?.isOwnProblem === false;
}
