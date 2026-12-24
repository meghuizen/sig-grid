import type { Observable } from 'rxjs';

export type RowId = string | number;

/** Fixed text, text per language (`{ en: 'Name', nl: 'Naam' }`) or a function of the language. */
export type LocalizedText = string | Readonly<Record<string, string>> | ((locale: string) => string);

export type ColumnType = 'text' | 'number' | 'date' | 'boolean' | 'image';
export type FilterKind = 'text' | 'number' | 'date' | 'set';

export interface Option<V = string | number | boolean | null> {
  value: V;
  label: LocalizedText;
}

/** A callback that also accepts a narrower parameter, so `(v: number) => ...` works where the value is unknown. */
type Callback<Args extends unknown[], R> = { bivarianceHack(...args: Args): R }['bivarianceHack'];
type FormatFunction<T, V> = Callback<[value: V, row: T, locale: string], string>;

/** `V` is the value in the cell, `E` is what the editor produces. */
interface ColumnBase<T, V, E> {
  /** Default: the id. */
  header?: LocalizedText;
  /** Image in front of the text in the cell. */
  image?: (row: T) => string | null | undefined;
  /** Description of the image for screen readers. Omit it if the text in the cell says enough. */
  imageAlt?: (row: T) => string;
  /** Width in px. Without a width the column fills the remaining space. */
  width?: number;
  minWidth?: number;
  /** Not shown, but usable in pivot and search. */
  hidden?: boolean;
  /** Shown in the card layout on narrow screens. Default: the first four columns. */
  mobile?: boolean;
  sortable?: boolean;
  searchable?: boolean;
  /** Kind of filter, or false. Derived from type and options by default. */
  filter?: FilterKind | false;
  /** Custom comparison, never receives null. */
  compare?: Callback<[a: NonNullable<V>, b: NonNullable<V>], number>;
  editable?: boolean | ((row: T) => boolean);
  /** Option list for the editor, the filter and the display. */
  options?: readonly Option<V>[];
  /** Returns an error message, or null. An emptied number or date is null. */
  validate?: Callback<[value: E, row: T], LocalizedText | null>;
  /** Creates the new row. Default: `{ ...row, [id]: value }`. */
  setValue?: Callback<[row: T, value: E], T>;
}

interface TextColumn<T, V> extends ColumnBase<T, V, V> {
  /** Default: 'text'. */
  type?: 'text';
  format?: FormatFunction<T, V>;
}
interface NumberColumn<T, V> extends ColumnBase<T, V, V | null> {
  type: 'number';
  /** Intl options or a custom function. */
  format?: Intl.NumberFormatOptions | FormatFunction<T, V>;
}
interface DateColumn<T, V> extends ColumnBase<T, V, V | null> {
  /** The value is a Date or 'YYYY-MM-DD'. */
  type: 'date';
  /** Intl options or a custom function. */
  format?: Intl.DateTimeFormatOptions | FormatFunction<T, V>;
}
interface BooleanColumn<T, V> extends ColumnBase<T, V, V> {
  type: 'boolean';
  format?: FormatFunction<T, V>;
}
interface ImageColumn<T, V> extends ColumnBase<T, V, V> {
  type: 'image';
  format?: FormatFunction<T, V>;
  editable?: false;
}

type Is<V, Allowed> = [V] extends [Allowed | null | undefined] ? true : false;

/** The text editor produces a string, so other values can only be edited through `options`. */
type TextColumnFor<T, V> = Is<V, string> extends true
  ? TextColumn<T, V>
  : (TextColumn<T, V> & { editable?: false }) | (TextColumn<T, V> & { options: readonly Option<V>[] });

type ColumnFor<T, V> =
  | TextColumnFor<T, V>
  | (Is<V, number | string> extends true ? NumberColumn<T, V> : never)
  | (Is<V, Date | string | number> extends true ? DateColumn<T, V> : never)
  | (Is<V, boolean> extends true ? BooleanColumn<T, V> : never)
  | (Is<V, string> extends true ? ImageColumn<T, V> : never);

/** A column for a field of the row. Every callback gets the type of that field. */
export type FieldColumn<T, K extends keyof T & string = keyof T & string> = {
  [P in K]: ColumnFor<T, T[P]> & { id: P; value?: undefined };
}[K];

/** A column with a calculated value and a name of its own. Editing it requires `setValue`. */
export type ComputedColumn<T> = (
  | TextColumn<T, unknown>
  | NumberColumn<T, unknown>
  | DateColumn<T, unknown>
  | BooleanColumn<T, unknown>
  | ImageColumn<T, unknown>
) & { id: string; value: (row: T) => unknown } & (
    | { editable?: false }
    | { setValue: Callback<[row: T, value: unknown], T> }
  );

export type Column<T> = FieldColumn<T> | ComputedColumn<T>;

/** Type checking and autocomplete for columns: `defineColumns<Invoice>([...])`. */
export const defineColumns = <T>(columns: readonly Column<T>[]): readonly Column<T>[] => columns;

export interface SortKey {
  column: string;
  direction: 'asc' | 'desc';
}

export type FilterOperator =
  | 'contains' | 'startsWith' | 'eq' | 'neq'
  | 'lt' | 'lte' | 'gt' | 'gte' | 'between'
  | 'in' | 'empty' | 'notEmpty';

export type FilterValue = string | number | boolean | null;

/** Serialisable, so it can also be sent straight to a server. The operator determines the type of `value`. */
export type Filter = { column: string } & (
  | { operator: 'empty' | 'notEmpty'; value?: undefined }
  /** From and to, where null is an open bound. */
  | { operator: 'between'; value: readonly [from: FilterValue, to: FilterValue] }
  | { operator: 'in'; value: readonly FilterValue[] }
  | { operator: Exclude<FilterOperator, 'empty' | 'notEmpty' | 'between' | 'in'>; value: FilterValue }
);

/** Flat list with a reference to the parent. Use `flattenTree` for nested data. */
export interface TreeConfig<T> {
  parentId: (row: T) => RowId | null | undefined;
  /** Needed to drag rows to another parent. */
  withParent?: (row: T, parentId: RowId | null) => T;
}

export type Aggregate = 'sum' | 'avg' | 'min' | 'max' | 'count' | ((values: unknown[]) => unknown);

export interface PivotConfig {
  /** Column ids to group rows by, from outer to inner. */
  rows: readonly string[];
  /** Column ids whose values become columns. */
  columns?: readonly string[];
  values: readonly { column: string; aggregate: Aggregate; header?: LocalizedText }[];
}

export interface LoadRequest {
  search: string;
  fuzzy: boolean;
  sort: readonly SortKey[];
  filters: readonly Filter[];
  limit: number;
  /** Only for mode 'pages', starts at 0. */
  page: number;
  /** Only for mode 'cursor': the token or the last id of the previous block. Null is the start. */
  after: string | number | null;
}

export interface LoadResult<T> {
  rows: readonly T[];
  /** Total number of matches, if known. */
  total?: number;
  /**
   * Token for the next block, null if there is nothing more.
   * If omitted, the id of the last row becomes `after`, as long as a block is full.
   */
  next?: string | number | null;
}

/** Data from a server. Searching, sorting and filtering then happen in `load`. */
export interface DataSource<T> {
  /** 'pages' shows a paging bar, 'cursor' loads more while scrolling. */
  mode: 'pages' | 'cursor';
  /** Block size when exporting. The page size by default. Do not set it higher than the server allows. */
  exportLimit?: number;
  /** An outdated request is cancelled: Observable through unsubscribe, Promise through `signal`. */
  load: (request: LoadRequest, signal: AbortSignal) => Promise<LoadResult<T>> | Observable<LoadResult<T>>;
}

export interface CellEdit<T> {
  row: T;
  previous: T;
  column: string;
  value: unknown;
  previousValue: unknown;
}

export type DropPosition = 'before' | 'inside' | 'after';

export interface RowMove<T> {
  row: T;
  target: T;
  position: DropPosition;
  /** New parent, null at the top level. */
  parentId: RowId | null;
}

export interface RowEvent<T> {
  row: T;
}
export type RowOpen<T> = RowEvent<T>;

export interface RowClick<T> extends RowEvent<T> {
  event: MouseEvent;
}

export interface RowToggle<T> extends RowEvent<T> {
  expanded: boolean;
}

export type SelectionMode = 'none' | 'single' | 'multiple';

export interface RowSelection<T> {
  /** The selected rows that are loaded. With a paged `source`, `ids` can hold more. */
  rows: readonly T[];
  /** The ids of everything selected, also on other pages or hidden by a filter. */
  ids: ReadonlySet<RowId>;
  added: readonly T[];
  removed: readonly T[];
}

export interface CellEvent<T> {
  row: T;
  /** The id of the column. */
  column: string;
  value: unknown;
}

/** `event` is the browser event, for example to call `preventDefault()` or to position a menu. */
export interface CellClick<T> extends CellEvent<T> {
  event: MouseEvent;
}

export interface EditStop<T> extends CellEvent<T> {
  /** False if the user cancelled or changed nothing. */
  saved: boolean;
}

export interface ColumnMove {
  column: string;
  /** Positions among the visible columns, starting at 0. */
  from: number;
  to: number;
}

export interface ColumnResize {
  column: string;
  /** In px, or null if the width was reset. */
  width: number | null;
}

export interface DataLoad<T> {
  /** The rows in this response. */
  rows: readonly T[];
  total: number | null;
  /** True if the rows were added below the existing ones. */
  appended: boolean;
}

export interface DataError {
  error: unknown;
}

/** Where the current row is in the list as the user searched, filtered and sorted it. */
export interface RowNavigation<T> {
  /** The current row, or null if there is none. */
  row: T | null;
  /** Position in the list, starting at 0. -1 without a current row. */
  index: number;
  /** Number of rows in the list, or null while a server has not told. */
  count: number | null;
  hasPrevious: boolean;
  hasNext: boolean;
  /** Waiting for a server to send the row. */
  loading: boolean;
}
