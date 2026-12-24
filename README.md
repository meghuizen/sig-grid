# sig-grid

[![npm](https://img.shields.io/npm/v/sig-grid)](https://www.npmjs.com/package/sig-grid)
[![CI](https://github.com/meghuizen/sig-grid/actions/workflows/release.yml/badge.svg)](https://github.com/meghuizen/sig-grid/actions/workflows/release.yml)
[![Angular 22](https://img.shields.io/badge/Angular-22-dd0031)](https://angular.dev)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/meghuizen/sig-grid/blob/main/LICENSE)

An Angular data grid built entirely on **signals** and fully **zoneless**. One component covers flat tables, trees,
pivots, server-side data and phones.

![A grid with 100,000 rows; searching for "amstrdam" finds and highlights Amsterdam](https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/grid.png)

## Features

- **Strongly typed**: every column callback, option and template gets the type of its field
- **Large data sets**: virtual scrolling, demonstrated with 100,000 rows in the browser
- **Search**: typo-tolerant, ignores accents, highlights matches
- **Sort and filter**: multiple columns, with text, number, date and set filters
- **Tree data**: expand, collapse, and drag rows to another parent
- **Pivot**: group rows and columns with sum, average, min, max, count or your own function
- **Selection**: one row or many, with checkboxes, Shift ranges and select all
- **Next and previous row**: walk through the filtered and sorted rows from a detail screen, without losing your place
- **Events**: clicks, selection, editing, details, moves, columns and server data
- **Inline editing**: text, numbers, dates, checkboxes and option lists, with validation
- **Server-side data**: pages, after-id or continuation tokens; outdated requests are cancelled
- **Streaming**: rows that keep arriving from a server, with pausing, reconnecting and a steady scroll position
- **Export and print**: CSV, Excel (`.xlsx`) and a print layout, without extra packages
- **Responsive**: switches to cards below 600px
- **Accessible**: keyboard operation, screen reader announcements, high contrast
- **Languages**: Dutch, English, German, French and Arabic (right-to-left) built in; add your own
- **Theming**: CSS variables, light and dark

| Tree with drag and drop | Pivot |
|---|---|
| ![Tree grid](https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/tree.png) | ![Pivot grid](https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/pivot.png) |

| Filter with counts | Details with previous and next row |
|---|---|
| ![Filter on status, with the number of invoices per value](https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/filter.png) | ![Details of one invoice, with buttons for the previous and next row](https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/details.png) |

| Dark mode | Phone |
|---|---|
| ![Dark mode](https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/dark.png) | <img src="https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/mobile.png" alt="Card layout on a phone" width="260"> |

## Dependencies

No third-party runtime dependencies. Your app provides these peer dependencies, which an Angular app normally already has:

| Package | Version |
|---|---|
| `@angular/core` | `^22.0.0` |
| `@angular/common` | `^22.0.0` |
| `rxjs` | `^7.4.0` |

`zone.js` is not needed.

## Getting started

```sh
pnpm add sig-grid
```

```ts
import { Component, signal } from '@angular/core';
import { CellEdit, defineColumns, SignalGrid } from 'sig-grid';

interface Invoice {
  id: number;
  name: string;
  amount: number;
  due: string;
}

@Component({
  selector: 'app-invoices',
  imports: [SignalGrid],
  template: `<sg-grid label="Invoices" [(rows)]="invoices" [columns]="columns" (cellEdit)="save($event)" />`,
})
export class Invoices {
  readonly invoices = signal<readonly Invoice[]>([
    { id: 1, name: 'Northwind Logistics', amount: 1250, due: '2026-03-14' },
    { id: 2, name: 'Riverside Bakery', amount: 830.5, due: '2026-04-08' },
  ]);

  readonly columns = defineColumns<Invoice>([
    { id: 'name', header: 'Customer', editable: true },
    { id: 'amount', header: 'Amount (EUR)', type: 'number' },
    { id: 'due', header: 'Due date', type: 'date' },
  ]);

  save(edit: CellEdit<Invoice>) {
    console.log(edit.column, edit.previousValue, edit.value);
  }
}
```

Three things to know:

- A column `id` must be a field of the row, otherwise it does not compile. For a calculated column, add `value: (row) => ...`.
- Rows are identified by their `id` field. Use `[rowId]="rowId"` with your own function for anything else.
- The grid is 480px high unless you set `--sg-height`.

## Using the grid

### Common options

| Goal | How |
|---|---|
| Search | `[(search)]`, `[(fuzzy)]`. Words containing digits always need an exact match. |
| Filter | `[(filters)]`, serialisable: `{ column: 'amount', operator: 'gte', value: 10 }` |
| Sort | `[(sort)]`. Shift-click a heading to add a column. |
| Paging | `[(pageSize)]`, `[(page)]` |
| Edit cells | On the column: `editable`, `validate`, `options`, `setValue` |
| Read-only grid | `[readonly]="true"` |
| Select rows | `selection="multiple"` or `"single"`, `[(selected)]`, with rules through `[canSelect]` |
| Reorder rows | `[movable]="true"`, with rules through `[canMove]` |
| Export | `exportName="invoices"` shows the buttons, or call `grid.exportAs('xlsx')` |
| Print | Ctrl+P, or `grid.print()` to wait for images first. At most `[printLimit]` rows (2,000 by default). |
| Force a layout | `layout="table"` or `layout="cards"` |
| Remember the state | Also bind `[(expanded)]`, `[(columnOrder)]` and `[(columnWidths)]` |

### Selecting rows

```html
<sg-grid [(rows)]="invoices" [columns]="columns" selection="multiple" [(selected)]="selected" (rowSelection)="onRowSelection($event)" />
```

```ts
readonly selected = signal<ReadonlySet<RowId>>(new Set());

onRowSelection(selection: RowSelection<Invoice>) {
  console.log(selection.rows, selection.added, selection.removed);
}
```

![Three selected invoices; paid invoices cannot be selected](https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/selection.png)

`multiple` shows checkboxes; Shift-click selects a range and Ctrl-click a single row. `single` selects the row you click.
The selection is kept while searching, filtering and paging. "Select all" covers every match on all pages, or the loaded rows
with a `[source]`. From code: `grid.selectAll()` and `grid.clearSelection()`. A pivot has no selection.

### Next and previous row

The built-in details dialog has buttons for the previous and next row. With a detail screen of your own, turn the dialog off and
use `navigation()`, `nextRow()` and `previousRow()`:

```html
<sg-grid
  #list [style.display]="reviewing() ? 'none' : null" [(rows)]="invoices" [columns]="columns"
  [(currentRow)]="current" [details]="false" (rowOpen)="reviewing.set(true)"
/>

@if (reviewing() && list.navigation(); as position) {
  <button type="button" [disabled]="!position.hasPrevious" (click)="list.previousRow()">Previous</button>
  {{ position.index + 1 }} of {{ position.count ?? 'many' }}
  <button type="button" [disabled]="!position.hasNext || position.loading" (click)="list.nextRow()">Next</button>
  <h2>{{ position.row?.number }}</h2>
  <button type="button" (click)="reviewing.set(false)">Back to list</button>
}
```

- The order is that of the search, filters, sort and expanded tree rows, across all pages. With a `[source]`, the grid loads
  the next rows when needed; `nextRow()` returns a promise of the row, or null if there is none.
- An edit does not change the order. If an invoice no longer matches the filter, "next" is still the one that followed it.
  The order is renewed when the user picks a row in the grid, or searches, filters or sorts.
- `[(currentRow)]` holds the id of the row. Set it to go to a row. It is separate from `[(selected)]`, except with
  `selection="single"`, where the selection moves along.
- Hide the grid instead of removing it with `@if`, because the grid knows the order.

### Events

Following Angular's convention, event names have no `on` prefix.

| Event | When | Payload |
|---|---|---|
| `(rowSelection)` | The selection changed | `rows`, `ids`, `added`, `removed` |
| `(rowClick)`, `(cellClick)` | Click, but not on a button, input or link | `row`, `event`; for a cell also `column`, `value` |
| `(cellContextMenu)` | Right click, long press or menu key | `row`, `column`, `value`, `event` |
| `(cellFocus)` | Another cell became active | `row`, `column`, `value` |
| `(rowOpen)`, `(rowClose)` | Details opened or closed (no `rowClose` with `[details]="false"`) | `row` |
| `(rowToggle)` | Tree row expanded or collapsed | `row`, `expanded` |
| `(rowMove)` | Row moved | `row`, `target`, `position`, `parentId` |
| `(editStart)`, `(editStop)` | Editing started or ended | `row`, `column`, `value`; at the end also `saved` |
| `(cellEdit)` | A value was saved | `row`, `previous`, `column`, `value`, `previousValue` |
| `(columnMove)` | Column moved | `column`, `from`, `to` |
| `(columnResize)` | Resizing finished | `column`, `width` (null after a reset) |
| `(dataLoad)`, `(dataError)` | `[source]` answered or failed | `rows`, `total`, `appended`; or `error` |

Every two-way value has an event as well: `(rowsChange)`, `(selectedChange)`, `(searchChange)`, `(fuzzyChange)`, `(sortChange)`,
`(filtersChange)`, `(currentRowChange)`, `(expandedChange)`, `(pageChange)`, `(pageSizeChange)`, `(columnOrderChange)` and `(columnWidthsChange)`.

To prevent something instead of reacting to it, use `[canSelect]`, `[canMove]`, or `editable` and `validate` on the column.

In a pivot, rows are groups, so the row, cell and tree events do not fire there. The demo has an "Events" page with a live log.

### Custom cells and details

```html
<sg-grid [(rows)]="invoices" [columns]="columns">
  <ng-template sgCell="name" [sgCellOf]="invoices()" let-row let-value="value">
    <strong>{{ value }}</strong>
  </ng-template>
  <ng-template sgDetail [sgDetailOf]="invoices()" let-row>Due on {{ row.due }}</ng-template>
</sg-grid>
```

Import `GridCell` and `GridDetail` next to `SignalGrid`. Double-click or Enter opens the details and emits `(rowOpen)`.

### Tree

Pass a flat list in which each row points to its parent. Convert nested data with `flattenTree` first.

```ts
readonly tree: TreeConfig<BusinessUnit> = {
  parentId: (unit) => unit.parentId,
  // Only needed to drag rows to another parent
  withParent: (unit, parentId) => ({ ...unit, parentId: parentId as string | null }),
};
```

```html
<sg-grid [(rows)]="units" [columns]="columns" [tree]="tree" [movable]="true" />
```

### Pivot

```ts
readonly pivot: PivotConfig = {
  rows: ['country', 'city'],
  columns: ['category'],
  values: [{ column: 'amount', aggregate: 'sum' }],
};
```

```html
<sg-grid [rows]="invoices()" [columns]="columns" [pivot]="pivot" />
```

### Data from a server

```ts
readonly source: DataSource<Invoice> = {
  mode: 'pages',
  load: (request) => this.http.post<LoadResult<Invoice>>('/invoices/search', request),
};
```

```html
<sg-grid [source]="source" [columns]="columns" />
```

`load` returns an Observable or a Promise. The request holds `search`, `fuzzy`, `sort`, `filters`, `limit`, and `page` or `after`;
the server does the searching, sorting and filtering.

| Paging style | `mode` | Return |
|---|---|---|
| Page numbers | `'pages'` | `{ rows, total }` |
| After-id | `'cursor'` | `{ rows }`; the last id becomes the next `after` |
| Token | `'cursor'` | `{ rows, next }`, with `next: null` at the end |

With after-id, always sort on the id as well. Otherwise rows with equal values can be skipped.

### Data from a streaming server

`streamRows` keeps the rows up to date from a connection that stays open. The list is shown while it is still arriving.

```ts
readonly payments = signal<readonly Payment[]>([]);
readonly stream = streamRows<Payment>({
  rows: this.payments,
  newest: 'first',
  limit: 10_000,
  open: async function* (signal) {
    yield* readNdjson<RowChange<Payment>>(await fetch('/api/payments', { signal }));
  },
});
```

```html
<sg-grid [(rows)]="payments" [columns]="paymentColumns" />
{{ stream.status() }}
<button type="button" (click)="stream.paused() ? stream.resume() : stream.pause()">Pause or resume</button>
```

![Payments that arrive from a streaming server, newest first, while the list is paused](https://raw.githubusercontent.com/meghuizen/sig-grid/main/docs/images/streaming.png)

Every message from the server is a `RowChange`, all fields optional. For NDJSON that is one JSON object per line:

```json
{"reset":true,"rows":[{"id":1,"amount":20},{"id":2,"amount":35}]}
{"rows":[{"id":2,"amount":40},{"id":3,"amount":15}],"removed":[1]}
```

A known id replaces the row, other rows are added, and `reset` starts over with an empty list. Send oldest rows first.
`open` can return any async iterable or Observable, so WebSocket and server-sent events work too, here as `open: events`:

```ts
const events = () =>
  new Observable<RowChange<Payment>>((subscriber) => {
    const source = new EventSource('/api/payments/events');
    source.onmessage = (event) => subscriber.next(JSON.parse(event.data));
    source.onerror = () => subscriber.error(new Error('Connection lost'));
    return () => source.close();
  });
```

- Searching, sorting, filtering, trees and pivots work on the streamed rows, in the browser. To let the server do that, read your
  own query in `open` and call `stream.reconnect()` when it changes.
- Messages are shown together every 100 ms (`interval`). `limit` drops the oldest rows, for a list without an end.
- After an error it reconnects, waiting up to 30 seconds. The rows stay; let the server send `reset` with a full list, so that
  rows removed in the meantime disappear.
- If the user scrolled down, the same rows stay in view while others arrive above them.
- A changed row from the server replaces an edit of the user, so send edits to the server in `(cellEdit)`.

### Language

```ts
export const appConfig: ApplicationConfig = {
  providers: [provideSignalGrid({ locale: 'en-GB', labels: { es: { search: 'Buscar' } } })],
};
```

`locale` can also be a signal, so you can switch while the app is running. Headings can be translated:
`header: { nl: 'Naam', en: 'Name' }`.

### TypeScript

Types come from your row type; you rarely have to write one yourself.

```ts
interface Order {
  id: number;
  status: 'paid' | 'open';
  amount: number;
}

const orderColumns = defineColumns<Order>([
  // v is number | null: null when the user empties the field
  { id: 'amount', type: 'number', editable: true, validate: (v) => (v === null ? 'Required' : null) },
  // Only 'paid' and 'open' are accepted as values
  { id: 'status', editable: true, options: [{ value: 'paid', label: 'Paid' }, { value: 'open', label: 'Open' }] },
  // Calculated column: annotate the value in the callback
  { id: 'total', type: 'number', value: (row) => row.amount * 1.21, format: (v: number) => v.toFixed(2) },
]);
```

These do not compile: a misspelled field, `type: 'number'` on a boolean, date options on a number, and an editable calculated
column without `setValue`. The text editor produces strings, so an editable number needs `type: 'number'`.

In a template, `value` also has the type of the field once you pass `[sgCellOf]`. A `Filter` narrows on its `operator`: with
`'between'`, `value` is a pair of bounds. The type definitions are tested against the published package.

### Styling

```css
sg-grid {
  --sg-accent: #00708a;
  --sg-height: 70vh;
}
```

Available: `--sg-accent`, `--sg-on-accent`, `--sg-text`, `--sg-muted`, `--sg-surface`, `--sg-raised`, `--sg-line`, `--sg-mark`,
`--sg-error`, `--sg-radius`, `--sg-font` and `--sg-height`. Dark mode follows `color-scheme`.

For printing, the page around the grid has to be able to grow:

```css
@media print {
  html, body, app-root { display: block; height: auto; }
}
```

### Keyboard

| Key | Action |
|---|---|
| Arrows, Home, End, Page Up/Down | Move |
| Enter | Open details |
| F2 or typing | Edit |
| Space | Toggle a checkbox, or select the row |
| Shift + Space | Select the row, also on a checkbox cell |
| Ctrl + A | Select all rows |
| Right / Left on the first column | Expand / collapse |
| Alt + arrows on a row | Move the row; in a tree also a level in or out |
| Alt or Shift + arrows on a heading | Move or resize the column |

Give every grid a `label`, and set `imageAlt` on images that say something the text does not.

## Limitations

- All rows have the same height; text does not wrap.
- Columns are not virtualised, so it slows down above roughly 100 columns.
- A pivot works on rows in the browser, not together with `[source]`.
- A tree with `[source]` shows only loaded rows; children cannot be loaded separately.
- Browsers limit element height, in Firefox at around 400,000 rows of 40px. Use pages or a server above that.
- Automated browser tests run in Chromium only. Safari and Firefox are not tested yet.

## Contributing

See [CONTRIBUTING.md](https://github.com/meghuizen/sig-grid/blob/main/CONTRIBUTING.md) for development and releases.

## License

[MIT](https://github.com/meghuizen/sig-grid/blob/main/LICENSE)
