import type { ReferenceItem } from '../../../core/types/domain';
import type { CompanyExamSectionItem } from '../types/companyExam';

export interface CandidateParentOption {
  section: CompanyExamSectionItem;
  depth: number;
  parentName: string | null;
  label: string;
}

/**
 * Deterministically orders sibling exam sections/rounds by sequenceNumber, then ID.
 */
export function sortExamSections(items: CompanyExamSectionItem[]): CompanyExamSectionItem[] {
  return [...items].sort(
    (a, b) =>
      (a.sequenceNumber ?? Number.MAX_SAFE_INTEGER) - (b.sequenceNumber ?? Number.MAX_SAFE_INTEGER) ||
      a.id - b.id
  );
}

/**
 * Indexes unique sections from either a nested tree or flat list and resolves
 * each node's parent ID using both explicit parentSectionId and nested children.
 */
function buildIndexedHierarchy(sections: CompanyExamSectionItem[]): {
  nodesById: Map<number, CompanyExamSectionItem>;
  resolvedParentById: Map<number, number | null>;
  childrenByParentId: Map<number | null, CompanyExamSectionItem[]>;
} {
  const nodesById = new Map<number, CompanyExamSectionItem>();
  const resolvedParentById = new Map<number, number | null>();
  const visitedObjects = new Set<CompanyExamSectionItem>();

  const ingest = (items: CompanyExamSectionItem[], inferredParentId: number | null) => {
    for (const item of items) {
      if (visitedObjects.has(item)) continue;
      visitedObjects.add(item);

      const parentId = item.parentSectionId ?? inferredParentId ?? null;
      if (!nodesById.has(item.id)) {
        nodesById.set(item.id, item);
        resolvedParentById.set(item.id, parentId);
      } else if (resolvedParentById.get(item.id) === null && parentId !== null) {
        resolvedParentById.set(item.id, parentId);
      }

      if (item.sections?.length) {
        ingest(item.sections, item.id);
      }
    }
  };

  ingest(sections, null);

  const childrenByParentId = new Map<number | null, CompanyExamSectionItem[]>();
  nodesById.forEach((node) => {
    const rawParentId = resolvedParentById.get(node.id) ?? null;
    const parentId =
      rawParentId !== null && rawParentId !== node.id && nodesById.has(rawParentId)
        ? rawParentId
        : null;
    resolvedParentById.set(node.id, parentId);
    const list = childrenByParentId.get(parentId) ?? [];
    list.push(node);
    childrenByParentId.set(parentId, list);
  });

  childrenByParentId.forEach((list, parentId) => {
    childrenByParentId.set(parentId, sortExamSections(list));
  });

  return { nodesById, resolvedParentById, childrenByParentId };
}

/**
 * Returns every section ID that cannot be selected as parent of the edited item
 * (the item itself and all recursive descendants).
 */
export function collectExcludedParentIds(
  existingSections: CompanyExamSectionItem[],
  editingSectionId?: number | null
): Set<number> {
  const excludedIds = new Set<number>();
  if (!editingSectionId) return excludedIds;

  const { childrenByParentId } = buildIndexedHierarchy(existingSections);
  const visit = (id: number) => {
    if (excludedIds.has(id)) return;
    excludedIds.add(id);
    for (const child of childrenByParentId.get(id) ?? []) {
      visit(child.id);
    }
  };

  visit(editingSectionId);
  return excludedIds;
}

/**
 * Builds cycle-safe parent dropdown options preserving hierarchy order, depth,
 * and immediate parent context.
 */
export function getCandidateParentSections(
  existingSections: CompanyExamSectionItem[],
  editingSectionId?: number | null
): CandidateParentOption[] {
  const { nodesById, resolvedParentById, childrenByParentId } = buildIndexedHierarchy(existingSections);
  const excludedIds = collectExcludedParentIds(existingSections, editingSectionId);
  const visited = new Set<number>();
  const options: CandidateParentOption[] = [];

  const formatLabel = (section: CompanyExamSectionItem, depth: number, parentName: string | null): string => {
    const orderTag = `#${section.sequenceNumber || section.id}`;
    if (depth === 0) {
      return `Round ${orderTag}: ${section.sectionName}`;
    }
    const prefix = '↳ '.repeat(Math.min(depth, 3));
    const parentSuffix = parentName ? ` (in ${parentName})` : '';
    return `${prefix}Section ${orderTag}: ${section.sectionName}${parentSuffix}`;
  };

  const traverse = (parentId: number | null, depth: number, parentName: string | null) => {
    for (const section of childrenByParentId.get(parentId) ?? []) {
      if (visited.has(section.id)) continue;
      visited.add(section.id);
      if (!excludedIds.has(section.id)) {
        options.push({
          section,
          depth,
          parentName,
          label: formatLabel(section, depth, parentName),
        });
        traverse(section.id, depth + 1, section.sectionName);
      }
    }
  };

  traverse(null, 0, null);

  // Guard against any disconnected cycles in malformed API input.
  nodesById.forEach((section) => {
    if (visited.has(section.id) || excludedIds.has(section.id)) return;
    visited.add(section.id);
    const parentId = resolvedParentById.get(section.id) ?? null;
    const parentName = parentId !== null ? nodesById.get(parentId)?.sectionName ?? null : null;
    options.push({
      section,
      depth: parentId !== null ? 1 : 0,
      parentName,
      label: formatLabel(section, parentId !== null ? 1 : 0, parentName),
    });
  });

  return options;
}

/**
 * Resolves the EXAM SECTION TYPE reference ID matching top-level ('ROUND')
 * or nested ('SECTION') placement without hardcoded fallback IDs.
 */
export function resolveSectionTypeIdForParent(
  sectionTypes: ReferenceItem[],
  parentSectionId: number | null | undefined
): number {
  if (sectionTypes.length === 0) return 0;
  const targetCode = parentSectionId ? 'SECTION' : 'ROUND';
  const match =
    sectionTypes.find((item) => item.refCode?.trim().toUpperCase() === targetCode) ??
    sectionTypes.find((item) => item.refName?.trim().toUpperCase() === targetCode);
  return match?.id ?? 0;
}

/**
 * Computes the next non-colliding sibling sequence number under a given parent.
 */
export function getNextSectionSequenceNumber(
  existingSections: CompanyExamSectionItem[],
  parentSectionId: number | null | undefined
): number {
  const { childrenByParentId } = buildIndexedHierarchy(existingSections);
  const siblings = childrenByParentId.get(parentSectionId ?? null) ?? [];
  const maxSequence = siblings.reduce(
    (max, item) => Math.max(max, item.sequenceNumber ?? 0),
    0
  );
  return Math.max(siblings.length, maxSequence) + 1;
}
