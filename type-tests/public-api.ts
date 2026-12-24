/**
 * Compile-time tests against the built package, so exactly what users get.
 * `@ts-expect-error` fails the check when the mistake below it is no longer caught.
 */
import {
  CellClick, CellEdit, Column, DataSource, defineColumns, Filter, GridCell, GridCellContext, LoadResult, Option, readNdjson, RowChange, RowSelection,
  SignalGrid, streamRows,
} from 'sig-grid';
import { signal } from '@angular/core';

type Equal<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
const is = <Expected>() => <Actual>(_: Actual, __: Equal<Expected, Actual>) => {};

type Status = 'paid' | 'open';
interface Invoice {
  id: number;
  name: string;
  status: Status;
  amount: number;
  discount: number | null;
  due: string;
  paidOn: Date | null;
  approved: boolean;
  tags: string[];
  note?: string;
}

const statuses: Option<Status>[] = [{ value: 'paid', label: 'Paid' }, { value: 'open', label: { en: 'Open' } }];

// Callbacks get the type of the field, without annotations.
defineColumns<Invoice>([
  { id: 'name', editable: true, validate: (v) => (is<string>()(v, true), v.trim() ? null : 'Required') },
  { id: 'note', editable: true, validate: (v) => (is<string | undefined>()(v, true), null) },
  {
    id: 'amount', type: 'number', editable: true,
    format: (v, row, locale) => (is<number>()(v, true), is<Invoice>()(row, true), is<string>()(locale, true), v.toFixed(2)),
    // An emptied field gives null.
    validate: (v, row) => (is<number | null>()(v, true), is<Invoice>()(row, true), v === null ? 'Required' : null),
    setValue: (row, v) => (is<number | null>()(v, true), { ...row, amount: v ?? 0 }),
  },
  { id: 'discount', type: 'number', format: { style: 'percent' }, compare: (a, b) => (is<number>()(a, true), a - b) },
  { id: 'paidOn', type: 'date', format: { dateStyle: 'medium' }, compare: (a, b) => a.getTime() - b.getTime() },
  { id: 'due', type: 'date', editable: true },
  { id: 'status', options: statuses, editable: true, validate: (v) => (is<Status>()(v, true), null) },
  { id: 'approved', type: 'boolean', editable: true },
]);

// Calculated columns: annotate the value where it is used.
defineColumns<Invoice>([
  { id: 'total', type: 'number', value: (row) => row.amount * 1.21, format: (v: number) => v.toFixed(2) },
  { id: 'tagList', value: (row) => row.tags.join(', '), editable: true, setValue: (row, v: string) => ({ ...row, tags: v.split(', ') }) },
]);

// Mistakes that must not compile.
defineColumns<Invoice>([
  // @ts-expect-error unknown field without a value function
  { id: 'amuont' },
  // @ts-expect-error a string field is not a boolean
  { id: 'name', type: 'boolean' },
  // @ts-expect-error a boolean field is not a number
  { id: 'approved', type: 'number' },
  // @ts-expect-error date options on a number
  { id: 'amount', type: 'number', format: { dateStyle: 'medium' } },
  // @ts-expect-error 'late' is not a status
  { id: 'status', options: [{ value: 'late', label: 'Late' }] },
  // @ts-expect-error the text editor would write a string into a number field
  { id: 'amount', editable: true },
  // @ts-expect-error an editable calculated column needs setValue
  { id: 'total', value: (row) => row.amount * 2, editable: true },
  // @ts-expect-error the row has no field 'price'
  { id: 'total', value: (row) => row.price },
]);

// The operator determines the value of a filter.
export const filters: Filter[] = [
  { column: 'amount', operator: 'gte', value: 10 },
  { column: 'amount', operator: 'between', value: [10, null] },
  { column: 'status', operator: 'in', value: ['paid', null] },
  { column: 'note', operator: 'empty' },
  // @ts-expect-error between needs two bounds
  { column: 'amount', operator: 'between', value: 10 },
  // @ts-expect-error in needs a list
  { column: 'status', operator: 'in', value: 'paid' },
  // @ts-expect-error unknown operator
  { column: 'amount', operator: 'like', value: 'x' },
];
export function narrow(filter: Filter) {
  if (filter.operator === 'between') return filter.value[0];
  if (filter.operator === 'in') return filter.value.length;
  return null;
}

// Server data and events.
export const source: DataSource<Invoice> = {
  mode: 'pages',
  load: async (request, signal) => {
    is<AbortSignal>()(signal, true);
    is<number>()(request.page, true);
    return { rows: [], total: 0 } satisfies LoadResult<Invoice>;
  },
};
export const onSelection = (selection: RowSelection<Invoice>) => is<readonly Invoice[]>()(selection.added, true);
export const onCell = (click: CellClick<Invoice>) => (is<MouseEvent>()(click.event, true), is<Status>()(click.row.status, true));
export const onEdit = (edit: CellEdit<Invoice>) => is<number>()(edit.row.amount, true);

// Component and templates.
export function component(grid: SignalGrid<Invoice>, cell: GridCellContext<Invoice, 'amount'>, computed: GridCellContext<Invoice, 'total'>) {
  is<readonly Invoice[]>()(grid.rows(), true);
  grid.rowSelection.subscribe((selection) => is<RowSelection<Invoice>>()(selection, true));
  grid.cellClick.subscribe((click) => is<Invoice>()(click.row, true));
  is<Invoice | null>()(grid.navigation().row, true);
  is<Promise<Invoice | null>>()(grid.nextRow(), true);
  is<readonly Column<Invoice>[]>()(grid.columns(), true);
  is<number>()(cell.value, true);
  is<unknown>()(computed.value, true);
}
export type CellDirective = GridCell<Invoice, 'amount'>;

// Streaming: the messages must match the rows of the grid.
export const streams = () => {
  const rows = signal<readonly Invoice[]>([]);
  streamRows({ rows, open: async function* (abort) {
    yield* readNdjson<RowChange<Invoice>>(await fetch('/stream', { signal: abort }));
  } });
  // @ts-expect-error a message with other rows
  streamRows<Invoice>({ rows, open: async function* () { yield { rows: [{ id: 'x' }] }; } });
};
