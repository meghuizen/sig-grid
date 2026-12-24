import { GridLabels, localize } from './labels';
import { ColumnType, ComputedColumn, FilterKind, LocalizedText, Option } from './types';

/** Column with all defaults and the language filled in. Pivot columns have this shape too. */
export interface GridColumn {
  id: string;
  header: string;
  type: ColumnType;
  value: (row: any) => any;
  text: (row: any) => string;
  image: ((row: any) => string | null | undefined) | null;
  imageAlt: (row: any) => string;
  sortable: boolean;
  searchable: boolean;
  filter: FilterKind | false;
  compare?: (a: any, b: any) => number;
  width?: number;
  minWidth: number;
  options: { value: Option['value']; label: string }[] | null;
  /** Missing on pivot columns: those cannot be edited. */
  definition?: LooseColumn;
}

/** A column of which the row type no longer matters: `Column<T>` is checked where the application defines it. */
export type LooseColumn = {
  id: string;
  type?: ColumnType;
  value?: (row: any) => any;
  format?: Intl.NumberFormatOptions | Intl.DateTimeFormatOptions | ((value: any, row: any, locale: string) => string);
} & Pick<ComputedColumn<any>, 'header' | 'image' | 'imageAlt' | 'width' | 'minWidth' | 'hidden' | 'mobile' | 'sortable' | 'searchable' | 'filter'> & {
  compare?: (a: any, b: any) => number;
  editable?: boolean | ((row: any) => boolean);
  options?: readonly Option[];
  validate?: (value: any, row: any) => LocalizedText | null;
  setValue?: (row: any, value: any) => any;
};

/** 'YYYY-MM-DD' is a local day; `new Date` would treat it as UTC and sometimes shift it by a day. */
export function toDate(value: unknown): Date | null {
  if (value == null || value === '') return null;
  const day = typeof value === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
  const date = day ? new Date(+day[1], +day[2] - 1, +day[3]) : new Date(value as string | number | Date);
  return isNaN(+date) ? null : date;
}

export function toDay(value: unknown): string {
  const date = toDate(value);
  if (!date) return '';
  const pad = (n: number, size: number) => String(n).padStart(size, '0');
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

export function resolveColumn(column: LooseColumn, locale: string, labels: GridLabels): GridColumn {
  const { id, type = 'text', format } = column;
  const value = column.value ?? ((row: any) => row[id]);
  const options = column.options?.map((o) => ({ value: o.value, label: localize(o.label, locale) })) ?? null;
  const optionLabels = options && new Map(options.map((o) => [o.value, o.label]));

  let formatValue: (value: any, row: any) => string;
  if (typeof format === 'function') formatValue = (v, row) => format(v, row, locale);
  else if (optionLabels) formatValue = (v) => optionLabels.get(v) ?? String(v ?? '');
  else if (type === 'number') {
    const intl = new Intl.NumberFormat(locale, format as Intl.NumberFormatOptions);
    formatValue = (v) => (v === '' || Number.isNaN(+v) ? '' : intl.format(v));
  } else if (type === 'date') {
    const intl = new Intl.DateTimeFormat(
      locale,
      (format as Intl.DateTimeFormatOptions) ?? { day: '2-digit', month: '2-digit', year: 'numeric' },
    );
    formatValue = (v) => {
      const date = toDate(v);
      return date ? intl.format(date) : '';
    };
  } else if (type === 'boolean') formatValue = (v) => (v ? labels.yes : labels.no);
  else if (type === 'image') formatValue = () => '';
  else formatValue = String;

  return {
    id,
    type,
    value,
    header: localize(column.header ?? id, locale),
    text: (row) => {
      const v = value(row);
      return v == null && typeof format !== 'function' && !optionLabels?.has(v) ? '' : formatValue(v, row);
    },
    image: column.image ?? (type === 'image' ? (value as (row: any) => string) : null),
    imageAlt: column.imageAlt ?? (() => (type === 'image' ? localize(column.header ?? id, locale) : '')),
    sortable: column.sortable ?? type !== 'image',
    searchable: column.searchable ?? (type !== 'image' && type !== 'boolean'),
    filter: column.filter ?? defaultFilter(type, !!options),
    compare: column.compare,
    width: column.width,
    minWidth: column.minWidth ?? Math.min(column.width ?? 120, 120),
    options,
    definition: column,
  };
}

function defaultFilter(type: ColumnType, hasOptions: boolean): FilterKind | false {
  if (hasOptions || type === 'boolean') return 'set';
  return type === 'image' ? false : type;
}
