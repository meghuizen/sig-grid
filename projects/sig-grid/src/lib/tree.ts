import { DropPosition, RowId, TreeConfig } from './types';

type GetId<T> = (row: T) => RowId;
type GetParent<T> = (row: T) => RowId | null | undefined;

export interface Forest<T> {
  roots: readonly T[];
  children: ReadonlyMap<RowId, readonly T[]>;
}

export interface ViewRow<T = any> {
  id: RowId;
  row: T;
  level: number;
  hasChildren: boolean;
  expanded: boolean;
  parentId: RowId | null;
  /** Position among the siblings, starting at 1. */
  position: number;
  siblings: number;
}

/** Builds a tree from a flat list. Rows without an existing parent and circular references become roots. */
export function buildForest<T>(rows: readonly T[], id: GetId<T>, parentId: GetParent<T> | null): Forest<T> {
  if (!parentId) return { roots: rows, children: new Map() };
  const byId = new Map(rows.map((row) => [id(row), row]));
  const children = new Map<RowId, T[]>();
  const roots: T[] = [];
  for (const row of rows) {
    const parent = parentId(row);
    if (parent == null || !byId.has(parent) || parent === id(row)) roots.push(row);
    else if (children.has(parent)) children.get(parent)!.push(row);
    else children.set(parent, [row]);
  }
  // What cannot be reached from the roots is in a cycle. We cut it open so that no row disappears.
  const seen = new Set<RowId>();
  const visit = (start: T) => {
    const stack = [start];
    while (stack.length) {
      const key = id(stack.pop()!);
      seen.add(key);
      for (const child of children.get(key) ?? []) if (!seen.has(id(child))) stack.push(child);
    }
  };
  roots.forEach(visit);
  if (seen.size < byId.size) {
    for (const row of rows) {
      if (seen.has(id(row))) continue;
      const parent = parentId(row)!;
      children.set(parent, children.get(parent)!.filter((child) => child !== row));
      roots.push(row);
      visit(row);
    }
  }
  return { roots, children };
}

/** Matches plus all their ancestors, so that a match deep in the tree is visible. */
export function withAncestors<T>(matches: readonly T[], id: GetId<T>, parentId: GetParent<T>, byId: ReadonlyMap<RowId, T>): Set<RowId> {
  const keep = new Set<RowId>();
  for (const match of matches) {
    let row: T | undefined = match;
    while (row && !keep.has(id(row))) {
      keep.add(id(row));
      const parent = parentId(row);
      row = parent == null ? undefined : byId.get(parent);
    }
  }
  return keep;
}

/** Visible rows in order. Without recursion, so very deep trees work too. */
export function flatten<T>(
  forest: Forest<T>,
  id: GetId<T>,
  isExpanded: (id: RowId) => boolean,
  keep: ReadonlySet<RowId> | null,
): ViewRow<T>[] {
  const visible = (rows: readonly T[]) => (keep ? rows.filter((row) => keep.has(id(row))) : rows);
  const result: ViewRow<T>[] = [];
  const stack: { rows: readonly T[]; index: number; level: number; parentId: RowId | null }[] = [
    { rows: forest.roots, index: 0, level: 0, parentId: null },
  ];
  while (stack.length) {
    const frame = stack[stack.length - 1];
    if (frame.index === frame.rows.length) {
      stack.pop();
      continue;
    }
    const row = frame.rows[frame.index++];
    const key = id(row);
    const all = forest.children.get(key);
    const children = all ? visible(all) : [];
    const expanded = children.length > 0 && isExpanded(key);
    result.push({ id: key, row, level: frame.level, hasChildren: children.length > 0, expanded, parentId: frame.parentId, position: frame.index, siblings: frame.rows.length });
    if (expanded) stack.push({ rows: children, index: 0, level: frame.level + 1, parentId: key });
  }
  return result;
}

/** Converts nested data to the flat list the grid uses. */
export function flattenTree<T extends object>(
  roots: readonly T[],
  children: (row: T) => readonly T[] | null | undefined,
  id: GetId<T>,
): (T & { parentId: RowId | null })[] {
  const result: (T & { parentId: RowId | null })[] = [];
  const stack = [...roots].reverse().map((row) => ({ row, parentId: null as RowId | null }));
  while (stack.length) {
    const { row, parentId } = stack.pop()!;
    result.push({ ...row, parentId });
    for (const child of [...(children(row) ?? [])].reverse()) stack.push({ row: child, parentId: id(row) });
  }
  return result;
}

/** Moves a row. Returns null if that is not possible, for example to its own child. */
export function moveRow<T>(
  rows: readonly T[],
  id: GetId<T>,
  tree: TreeConfig<T> | null,
  sourceId: RowId,
  targetId: RowId,
  position: DropPosition,
): { rows: T[]; row: T; target: T; parentId: RowId | null } | null {
  if (sourceId === targetId || (position === 'inside' && !tree)) return null;
  const byId = new Map(rows.map((row) => [id(row), row]));
  const source = byId.get(sourceId);
  const target = byId.get(targetId);
  if (!source || !target) return null;

  const parentOf = (row: T): RowId | null => {
    const parent = tree?.parentId(row);
    return parent != null && byId.has(parent) ? parent : null;
  };
  const parentId = position === 'inside' ? targetId : parentOf(target);
  const visited = new Set<RowId>();
  for (let at = parentId; at !== null && !visited.has(at); at = parentOf(byId.get(at)!)) {
    if (at === sourceId) return null;
    visited.add(at);
  }

  const changed = tree !== null && parentOf(source) !== parentId;
  if (changed && !tree.withParent) return null;
  const row = changed ? tree.withParent!(source, parentId) : source;
  const result = rows.filter((r) => r !== source);
  // The order of siblings is their order in the list. So 'inside' becomes the last child.
  const index = position === 'inside' ? result.length : result.indexOf(target) + (position === 'after' ? 1 : 0);
  result.splice(index, 0, row);
  return { rows: result, row, target, parentId };
}
