import { GridColumn } from './columns';
import { GridLabels, localize } from './labels';
import { rankRows } from './sort';
import { Aggregate, PivotConfig, RowId } from './types';

/** A group in the pivot. `rows` are the underlying rows. */
export interface PivotRow {
  id: RowId;
  parentId: RowId | null;
  label: string;
  rows: any[];
  cells: Map<string, any[]>;
}

const ALL = '';

function aggregate(rows: any[] | undefined, column: GridColumn, how: Aggregate): unknown {
  if (!rows) return null;
  const values = rows.map(column.value).filter((v) => v != null && v !== '');
  if (typeof how === 'function') return how(values);
  if (how === 'count') return values.length;
  if (!values.length) return null;
  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (const value of values) {
    sum += +value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return how === 'sum' ? sum : how === 'avg' ? sum / values.length : how === 'min' ? min : max;
}

function requireColumn(id: string, columns: readonly GridColumn[]): GridColumn {
  const column = columns.find((c) => c.id === id);
  if (!column) throw new Error(`sg-grid: pivot refers to unknown column "${id}".`);
  return column;
}

/**
 * Groups rows into a tree with dynamic columns.
 * Every group keeps its source rows, so an average is correct at every level.
 */
export function pivot(
  rows: readonly any[],
  config: PivotConfig,
  columns: readonly GridColumn[],
  locale: string,
  labels: GridLabels,
): { rows: PivotRow[]; columns: GridColumn[]; total: PivotRow } {
  const collator = new Intl.Collator(locale, { numeric: true });
  const rowFields = config.rows.map((id) => requireColumn(id, columns));
  const columnFields = (config.columns ?? []).map((id) => requireColumn(id, columns));
  const measures = config.values.map((v) => ({ ...v, source: requireColumn(v.column, columns) }));

  // Sort by the group fields first: groups and columns then appear in the right order by themselves.
  const order = (fields: GridColumn[]) => {
    const ranks = fields.map((field) => rankRows(rows, field, collator));
    return rows
      .map((_, i) => i)
      .sort((a, b) => {
        for (const r of ranks) if (r[a] !== r[b]) return r[a] < 0 ? 1 : r[b] < 0 ? -1 : r[a] - r[b];
        return a - b;
      });
  };
  const label = (field: GridColumn, row: any) => field.text(row) || labels.blank;
  const key = (field: GridColumn, row: any) => {
    const value = field.value(row);
    return value instanceof Date ? +value : (value ?? null);
  };

  const columnKeys = new Map<string, string>();
  const keyOfRow = new Array<string>(rows.length).fill(ALL);
  if (columnFields.length) {
    for (const i of order(columnFields)) {
      const id = JSON.stringify(columnFields.map((f) => key(f, rows[i])));
      if (!columnKeys.has(id)) columnKeys.set(id, columnFields.map((f) => label(f, rows[i])).join(' / '));
      keyOfRow[i] = id;
    }
  }

  const total: PivotRow = { id: 'total', parentId: null, label: labels.total, rows: [], cells: new Map() };
  const groups = new Map<string, PivotRow>();
  const add = (group: PivotRow, i: number) => {
    group.rows.push(rows[i]);
    if (!columnFields.length) return;
    const cell = group.cells.get(keyOfRow[i]);
    if (cell) cell.push(rows[i]);
    else group.cells.set(keyOfRow[i], [rows[i]]);
  };
  for (const i of order(rowFields)) {
    add(total, i);
    const path: unknown[] = [];
    let parentId: RowId | null = null;
    for (const field of rowFields) {
      path.push(key(field, rows[i]));
      const id = JSON.stringify(path);
      let group = groups.get(id);
      if (!group) groups.set(id, (group = { id, parentId, label: label(field, rows[i]), rows: [], cells: new Map() }));
      add(group, i);
      parentId = id;
    }
  }

  const base = { image: null, imageAlt: () => '', sortable: true, searchable: false, filter: false as const, options: null };
  const result: GridColumn[] = [
    {
      ...base, id: '__group', type: 'text', width: 220, minWidth: 140,
      header: rowFields.map((f) => f.header).join(' / '),
      value: (row: PivotRow) => row.label, text: (row: PivotRow) => row.label,
    },
  ];
  const integer = new Intl.NumberFormat(locale);
  const addMeasures = (cellKey: string, prefix: string) => {
    measures.forEach((measure, m) => {
      const { source, aggregate: how } = measure;
      const cache = new WeakMap<PivotRow, unknown>();
      const value = (row: PivotRow) => {
        if (!cache.has(row)) cache.set(row, aggregate(cellKey === ALL ? row.rows : row.cells.get(cellKey), source, how));
        return cache.get(row);
      };
      const name = measure.header ? localize(measure.header, locale) : how === 'count' ? labels.count : source.header;
      // Reuse the format of the source column: it reads a value from a row, so we create a dummy row.
      const definition = source.definition;
      const text = (row: PivotRow) => {
        const v = value(row);
        if (v == null) return '';
        if (how === 'count') return integer.format(v as number);
        if (typeof definition?.format === 'function') return definition.format(v, row, locale);
        if (source.type === 'number') return numberFormat(locale, definition?.format as Intl.NumberFormatOptions).format(v as number);
        return String(v);
      };
      result.push({
        ...base, id: `${cellKey}#${m}`, type: 'number', width: 140, minWidth: 90,
        header: [prefix, prefix && measures.length === 1 ? '' : name].filter(Boolean).join(' · '),
        value, text,
      });
    });
  };
  for (const [cellKey, prefix] of columnKeys) addMeasures(cellKey, prefix);
  addMeasures(ALL, columnFields.length ? labels.total : '');
  return { rows: [...groups.values()], columns: result, total };
}

const formats = new Map<string, Intl.NumberFormat>();
function numberFormat(locale: string, options: Intl.NumberFormatOptions = { maximumFractionDigits: 2 }): Intl.NumberFormat {
  const id = locale + JSON.stringify(options);
  let format = formats.get(id);
  if (!format) formats.set(id, (format = new Intl.NumberFormat(locale, options)));
  return format;
}
