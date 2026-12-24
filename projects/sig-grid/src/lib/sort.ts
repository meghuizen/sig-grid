import { GridColumn } from './columns';
import { SortKey } from './types';

const plain = (value: unknown) => (value instanceof Date ? +value : value);

/**
 * Rank per row. Only unique values are really compared, after that we sort on numbers.
 * That saves a lot on large tables, because language-aware comparison is expensive.
 */
export function rankRows(rows: readonly unknown[], column: GridColumn, collator: Intl.Collator): Float64Array {
  // An option list sorts by what the user sees, not by the underlying code.
  const read = column.options ? column.text : column.value;
  const values = rows.map((row) => plain(read(row)));
  const distinct = [...new Set(values)].filter((v) => v != null && v !== '' && !Number.isNaN(v));
  const compare =
    column.compare ??
    ((a: any, b: any) =>
      typeof a !== 'string' && typeof a === typeof b ? a - b : collator.compare(String(a), String(b)));
  distinct.sort(compare);
  const ranks = new Map<unknown, number>();
  distinct.forEach((value, i) => {
    const same = i > 0 && compare(distinct[i - 1], value) === 0;
    ranks.set(value, same ? ranks.get(distinct[i - 1])! : i);
  });
  return Float64Array.from(values, (value) => ranks.get(value) ?? -1);
}

/** Stable sort on multiple columns. Blank values always go last. */
export function sortRows<T>(
  rows: readonly T[],
  sort: readonly SortKey[],
  columns: readonly GridColumn[],
  collator: Intl.Collator,
): readonly T[] {
  const keys = sort.flatMap(({ column, direction }) => {
    const found = columns.find((c) => c.id === column);
    return found ? [{ ranks: rankRows(rows, found, collator), sign: direction === 'asc' ? 1 : -1 }] : [];
  });
  if (!keys.length) return rows;
  return Uint32Array.from(rows, (_, i) => i)
    .sort((a, b) => {
      for (const { ranks, sign } of keys) {
        const x = ranks[a];
        const y = ranks[b];
        if (x === y) continue;
        if (x < 0) return 1;
        if (y < 0) return -1;
        return (x - y) * sign;
      }
      return a - b;
    })
    .reduce<T[]>((result, index) => (result.push(rows[index]), result), []);
}
