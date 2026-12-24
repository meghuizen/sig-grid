import { GridColumn, toDay } from './columns';
import { normalize } from './text';
import { Filter, FilterKind, FilterOperator } from './types';

export const OPERATORS: Record<FilterKind, FilterOperator[]> = {
  text: ['contains', 'startsWith', 'eq', 'neq', 'empty', 'notEmpty'],
  number: ['eq', 'neq', 'gte', 'lte', 'gt', 'lt', 'between', 'empty', 'notEmpty'],
  date: ['eq', 'gte', 'lte', 'gt', 'lt', 'between', 'empty', 'notEmpty'],
  set: ['in'],
};

type Test = (row: any) => boolean;
const isBlank = (value: unknown) => value == null || value === '';

/** Turns a filter into a test. Blank rows only match 'empty', 'neq' and 'in' with null. */
function compile(filter: Filter, column: GridColumn): Test {
  const { operator } = filter;
  if (filter.operator === 'empty') return (row) => isBlank(column.value(row));
  if (filter.operator === 'notEmpty') return (row) => !isBlank(column.value(row));
  if (filter.operator === 'in') {
    const set = new Set<unknown>(filter.value);
    // An unknown value (undefined) counts as blank.
    return (row) => set.has(column.value(row) ?? null);
  }

  const kind = column.filter || 'text';
  const convert: (value: any) => any =
    kind === 'number' ? Number : kind === 'date' ? toDay : (value) => normalize(String(value));
  const read = (row: any) => {
    const value = kind === 'text' ? column.text(row) : column.value(row);
    return isBlank(value) ? null : convert(value);
  };
  if (filter.operator === 'between') {
    const [from, to] = filter.value.map((v) => (isBlank(v) ? null : convert(v)));
    return (row) => {
      const value = read(row);
      return value !== null && (from === null || value >= from) && (to === null || value <= to);
    };
  }
  const other = convert(filter.value);
  const tests: Record<string, (value: any) => boolean> = {
    contains: (v) => v.includes(other),
    startsWith: (v) => v.startsWith(other),
    eq: (v) => v === other,
    neq: (v) => v !== other,
    lt: (v) => v < other,
    lte: (v) => v <= other,
    gt: (v) => v > other,
    gte: (v) => v >= other,
  };
  const test = tests[operator];
  return (row) => {
    const value = read(row);
    return value === null ? operator === 'neq' : test(value);
  };
}

/** Rows that match all filters. Filters on unknown columns are ignored. */
export function filterRows<T>(rows: readonly T[], filters: readonly Filter[], columns: readonly GridColumn[]): readonly T[] {
  const tests = filters.flatMap((filter) => {
    const column = columns.find((c) => c.id === filter.column);
    return column ? [compile(filter, column)] : [];
  });
  return tests.length ? rows.filter((row) => tests.every((test) => test(row))) : rows;
}
