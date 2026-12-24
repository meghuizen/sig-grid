import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender, afterRenderEffect, ApplicationRef, Component, computed, contentChild, contentChildren, DestroyRef, effect,
  ElementRef, inject, Injector, input, linkedSignal, LOCALE_ID, model, output, signal, untracked, viewChild,
} from '@angular/core';
import { GridColumn, LooseColumn, resolveColumn, toDate, toDay } from './columns';
import { GRID_CONFIG } from './config';
import { download, ExportRow, toCsv, toXlsx } from './export';
import { filterRows, OPERATORS } from './filter';
import { GridIcon } from './icon';
import { isRtl, labelsFor, localize } from './labels';
import { pivot, PivotRow } from './pivot';
import { createRemote } from './remote';
import { sortRows } from './sort';
import { GridCell, GridDetail } from './templates';
import { createMatcher, highlight, SearchCell, searchCell } from './text';
import { buildForest, flatten, moveRow, ViewRow, withAncestors } from './tree';
import {
  CellClick, CellEdit, CellEvent, Column, ColumnMove, ColumnResize, DataError, DataLoad, DataSource, DropPosition, EditStop,
  Filter, FilterOperator, FilterValue, PivotConfig, RowClick, RowEvent, RowId, RowMove, RowNavigation, RowOpen, RowSelection, RowToggle,
  SelectionMode, SortKey, TreeConfig,
} from './types';

let nextId = 0;
const OVERSCAN = 6;
const CARD_TITLE = 48;
const CARD_LINE = 32;
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface CellRef {
  rowId: RowId;
  column: string;
}

/**
 * Data grid built on signals.
 *
 * rows -> filter -> search -> (pivot) -> sort -> tree -> page -> visible part -> DOM
 *
 * Every step is a `computed` and only recalculates when its input changes.
 */
@Component({
  selector: 'sg-grid',
  imports: [NgTemplateOutlet, GridIcon],
  templateUrl: './grid.html',
  styleUrl: './grid.css',
  host: {
    '[attr.dir]': 'rtl() ? "rtl" : "ltr"',
    '[attr.lang]': 'activeLocale()',
    '[class.sg-compact]': 'compact()',
    '[class.sg-cards]': 'cards()',
    '[style.--sg-row]': 'rowSize() + "px"',
    '[style.--sg-print-font]': 'printLayout().font',
  },
})
export class SignalGrid<T = any> {
  // ---- Inputs ----
  readonly columns = input.required<readonly Column<T>[]>();
  /** Two-way: edits and moves produce a new array. */
  readonly rows = model<readonly T[]>([]);
  /** Name of the table for screen readers. */
  readonly label = input<string>();
  readonly rowId = input<(row: T) => RowId>((row: any) => row.id);
  /** Data from a server instead of `rows`. */
  readonly source = input<DataSource<T>>();
  readonly tree = input<TreeConfig<T>>();
  readonly pivot = input<PivotConfig>();
  readonly locale = input<string>();
  /** Shows the export buttons; this is the file name without extension. */
  readonly exportName = input<string>();
  /** Rows can be dragged. */
  readonly movable = input(false);
  readonly canMove = input<(move: RowMove<T>) => boolean>(() => true);
  readonly readonly = input(false);
  /** 'multiple' shows checkboxes, 'single' selects the row that is clicked. Not available in a pivot. */
  readonly selection = input<SelectionMode>('none');
  readonly canSelect = input<(row: T) => boolean>(() => true);
  readonly toolbar = input(true);
  /** False if the application has a detail screen of its own. `(rowOpen)` still fires. */
  readonly details = input(true);
  /** 'auto' shows cards when the grid is narrower than 600px. A pivot always stays a table. */
  readonly layout = input<'auto' | 'table' | 'cards'>('auto');
  /** Row height in px. At least 44 on a touchscreen. */
  readonly rowHeight = input(40);
  /** Maximum number of rows on paper. More makes the print dialog slow; use export instead. */
  readonly printLimit = input(2000);
  readonly pageSizes = input<readonly number[]>([25, 50, 100, 250]);

  // ---- State, all two-way bindable and therefore easy to save ----
  readonly search = model('');
  readonly fuzzy = model(true);
  readonly sort = model<readonly SortKey[]>([]);
  readonly filters = model<readonly Filter[]>([]);
  readonly expanded = model<ReadonlySet<RowId> | 'all'>(new Set<RowId>());
  /** Ids of the selected rows. Searching, filtering and paging keep the selection. */
  /** Id of the row the user is on. Set it to go to a row, also on another page. */
  readonly currentRow = model<RowId | null>(null);
  readonly selected = model<ReadonlySet<RowId>>(new Set<RowId>());
  readonly page = model(0);
  /** 0 means no paging. With a `source` this is the block size (100 by default). */
  readonly pageSize = model(0);
  readonly columnOrder = model<readonly string[]>([]);
  readonly columnWidths = model<Readonly<Record<string, number>>>({});

  // ---- Outputs ----
  // Every two-way value above also has an event, such as (sortChange), (filtersChange) and (pageChange).
  /** The user, `selectAll()` or `clearSelection()` changed the selection. */
  readonly rowSelection = output<RowSelection<T>>();
  /** Click on a row, but not on a button, input or link in it. */
  readonly rowClick = output<RowClick<T>>();
  readonly cellClick = output<CellClick<T>>();
  /** Right click, long press or the menu key. Call `event.preventDefault()` to show a menu of your own. */
  readonly cellContextMenu = output<CellClick<T>>();
  /** Another cell became the active one, by mouse or keyboard. */
  readonly cellFocus = output<CellEvent<T>>();
  readonly editStart = output<CellEvent<T>>();
  /** Follows every `editStart`. When a value was saved, `cellEdit` comes first. */
  readonly editStop = output<EditStop<T>>();
  readonly cellEdit = output<CellEdit<T>>();
  readonly rowMove = output<RowMove<T>>();
  /** Double-click or Enter on a row. */
  readonly rowOpen = output<RowOpen<T>>();
  /** The detail dialog was closed. */
  readonly rowClose = output<RowEvent<T>>();
  /** A row in a tree was expanded or collapsed. */
  readonly rowToggle = output<RowToggle<T>>();
  readonly columnMove = output<ColumnMove>();
  /** Once, when resizing is finished. `(columnWidthsChange)` fires during the drag too. */
  readonly columnResize = output<ColumnResize>();
  /** `source` returned rows. */
  readonly dataLoad = output<DataLoad<T>>();
  /** `source` failed. The grid already shows a message with a retry button. */
  readonly dataError = output<DataError>();

  private readonly app = inject(ApplicationRef);
  private readonly injector = inject(Injector);
  private readonly config = inject(GRID_CONFIG);
  private readonly defaultLocale = inject(LOCALE_ID);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  private readonly editor = viewChild<ElementRef<HTMLInputElement | HTMLSelectElement>>('editor');
  private readonly detailDialog = viewChild.required<ElementRef<HTMLDialogElement>>('detailDialog');
  private readonly filterDialog = viewChild.required<ElementRef<HTMLDialogElement>>('filterDialog');
  private readonly cellTemplates = contentChildren(GridCell);
  protected readonly detailTemplate = contentChild(GridDetail);

  // ---- Language ----
  protected readonly uid = `sg${nextId++}`;
  protected readonly activeLocale = computed(() => {
    const { locale } = this.config;
    return this.locale() ?? (typeof locale === 'function' ? locale() : locale) ?? this.defaultLocale;
  });
  protected readonly t = computed(() => labelsFor(this.activeLocale(), this.config.labels));
  protected readonly rtl = computed(() => isRtl(this.activeLocale()));
  private readonly collator = computed(() => new Intl.Collator(this.activeLocale(), { numeric: true }));
  private readonly integer = computed(() => new Intl.NumberFormat(this.activeLocale()));

  // ---- Columns ----
  private readonly baseColumns = computed(() => {
    const columns = this.columns().map((c) => resolveColumn(c as LooseColumn, this.activeLocale(), this.t()));
    const ids = columns.map((c) => c.id);
    const double = ids.find((id, i) => ids.indexOf(id) !== i);
    if (double !== undefined) throw new Error(`sg-grid: column id "${double}" occurs more than once.`);
    return columns;
  });
  protected readonly templates = computed(
    () => new Map(this.cellTemplates().map((cell) => [cell.sgCell(), cell.template])),
  );

  // ---- Server ----
  private readonly query = computed(
    () => ({
      search: this.search().trim(),
      fuzzy: this.fuzzy(),
      sort: this.sort(),
      filters: this.filters(),
      limit: this.pageSize() || 100,
    }),
    { equal: sameJson },
  );
  // Before the loader, so that a new search loads page 1 right away.
  private readonly resetPage = effect(() => {
    this.query();
    if (this.queryChanged) {
      this.page.set(0);
      untracked(() => this.scrollTo(0));
    }
    this.queryChanged = true;
  });
  private queryChanged = false;
  protected readonly remote = createRemote<T>({
    source: this.source, query: this.query, page: this.page, rows: this.rows, id: this.rowId,
    onLoad: (load) => {
      this.loads.update((n) => n + 1);
      this.answered(true);
      this.dataLoad.emit(load);
    },
    onError: (error) => {
      this.answered(false);
      this.dataError.emit({ error });
    },
  });

  // ---- Pipeline ----
  private readonly byId = computed(() => {
    const id = this.rowId();
    const map = new Map(this.rows().map((row) => [id(row), row]));
    if (map.size < this.rows().length) {
      console.error('sg-grid: row ids are not unique. Give [rowId] a function that returns a unique id.');
    }
    return map;
  });
  protected readonly searching = computed(() => !this.source() && this.search().trim() !== '');
  /** Is there a search or filter? Then matches in a tree are visible right away. */
  private readonly narrowed = computed(() => !this.source() && (this.searching() || this.filters().length > 0));

  private readonly filtered = computed(() =>
    this.source() ? this.rows() : filterRows(this.rows(), this.filters(), this.baseColumns()),
  );
  /** Search texts per row. After an edit only the changed row is read again. */
  private readonly searchIndex = computed(() => {
    const columns = this.baseColumns()
      .filter((c) => c.searchable)
      .map((column) => ({ column, shared: new Map<unknown, SearchCell>() }));
    const cache = new WeakMap<object, SearchCell[]>();
    const read = (row: T) =>
      columns.map(({ column, shared }) => {
        // A custom format can depend on the whole row, so the value cannot be shared.
        if (typeof column.definition!.format === 'function') return searchCell(column.text(row));
        const value = column.value(row);
        let cell = shared.get(value);
        if (!cell) {
          cell = searchCell(column.text(row));
          // Limited, so that live data with ever-changing values does not keep using more memory.
          if (shared.size < 10_000) shared.set(value, cell);
        }
        return cell;
      });
    return (row: T) => {
      let cells = cache.get(row as object);
      if (!cells) cache.set(row as object, (cells = read(row)));
      return cells;
    };
  });
  private readonly found = computed(() => {
    const rows = this.filtered();
    if (!this.searching()) return rows;
    const match = createMatcher(this.search(), this.fuzzy());
    const entry = this.searchIndex();
    const hits: { row: T; score: number }[] = [];
    for (const row of rows) {
      const score = match(entry(row));
      if (score) hits.push({ row, score });
    }
    // Best match first, unless the user sorts.
    if (!this.sort().length && !this.tree()) hits.sort((a, b) => b.score - a.score);
    return hits.map((hit) => hit.row);
  });

  protected readonly pivotResult = computed(() => {
    const config = this.pivot();
    if (!config) return null;
    if (this.source()) throw new Error('sg-grid: pivot needs all rows and does not work together with [source].');
    return pivot(this.found(), config, this.baseColumns(), this.activeLocale(), this.t());
  });

  /** All visible columns in order. */
  protected readonly allColumns = computed<GridColumn[]>(() => {
    const pivoted = this.pivotResult();
    if (pivoted) return pivoted.columns;
    const columns = this.baseColumns().filter((c) => !c.definition!.hidden);
    const order = this.columnOrder();
    if (!order.length) return columns;
    // Columns that are not in a saved order yet go last.
    const rank = (c: GridColumn) => (order.includes(c.id) ? order.indexOf(c.id) : order.length);
    return columns.sort((a, b) => rank(a) - rank(b));
  });
  protected readonly visibleColumns = computed(() => {
    const columns = this.allColumns();
    if (!this.cards()) return columns;
    const chosen = columns.filter((c) => c.definition!.mobile);
    return chosen.length ? chosen : columns.slice(0, 4);
  });
  protected readonly template = computed(() =>
    this.allColumns()
      .map((c) => {
        const width = this.columnWidths()[c.id] ?? c.width;
        return width ? `${width}px` : `minmax(${c.minWidth}px, 1fr)`;
      })
      .join(' '),
  );
  protected readonly tableWidth = computed(() =>
    this.allColumns().reduce((sum, c) => sum + (this.columnWidths()[c.id] ?? c.width ?? c.minWidth), 0),
  );

  /** From here on, plain rows, a tree and a pivot are all the same. */
  private readonly nodes = computed(() => {
    const pivoted = this.pivotResult();
    const tree = this.tree();
    const rows: readonly any[] = pivoted ? pivoted.rows : tree ? this.rows() : this.found();
    const id: (row: any) => RowId = pivoted ? (row) => row.id : this.rowId();
    const parentId: ((row: any) => RowId | null | undefined) | null = pivoted
      ? (row: PivotRow) => row.parentId
      : (tree?.parentId ?? null);
    return { rows, id, parentId };
  });
  private readonly forest = computed(() => {
    const { rows, id, parentId } = this.nodes();
    const columns = this.pivotResult()?.columns ?? this.baseColumns();
    const sorted = this.source() ? rows : sortRows(rows, this.sort(), columns, this.collator());
    return buildForest(sorted, id, parentId);
  });
  private readonly keep = computed(() => {
    const tree = this.tree();
    if (!tree || this.pivotResult() || !this.narrowed()) return null;
    return withAncestors(this.found(), this.rowId(), tree.parentId, this.byId());
  });
  /** Everything is expanded while searching. What the user collapses then applies to that search only. */
  private readonly closed = linkedSignal<unknown, ReadonlySet<RowId>>({
    source: () => ({ search: this.search(), filters: this.filters() }),
    computation: () => new Set(),
  });
  private readonly isExpanded = computed<(id: RowId) => boolean>(() => {
    if (this.keep()) {
      const closed = this.closed();
      return (id) => !closed.has(id);
    }
    const expanded = this.expanded();
    return expanded === 'all' ? () => true : (id) => expanded.has(id);
  });

  // ---- Paging ----
  private readonly roots = computed(() => {
    const keep = this.keep();
    const { roots } = this.forest();
    return keep ? roots.filter((row) => keep.has(this.nodes().id(row))) : roots;
  });
  protected readonly paged = computed(() =>
    this.source() ? this.source()!.mode === 'pages' : this.pageSize() > 0,
  );
  protected readonly pageCount = computed(() => {
    const total = this.source() ? this.remote.total() : this.roots().length;
    return total === null ? null : Math.max(1, Math.ceil(total / this.query().limit));
  });
  protected readonly currentPage = computed(() => {
    const count = this.pageCount();
    return count === null || this.source() ? this.page() : Math.min(this.page(), count - 1);
  });
  protected readonly hasNextPage = computed(() => {
    const count = this.pageCount();
    return count === null ? this.rows().length >= this.query().limit : this.currentPage() < count - 1;
  });

  protected readonly view = computed<ViewRow[]>(() => {
    if (this.source() || !this.paged()) return this.allPages();
    const start = this.currentPage() * this.pageSize();
    return this.flat(this.roots().slice(start, start + this.pageSize()));
  });
  /** With a server: the rows that are loaded. */
  private readonly allPages = computed(() => this.flat(this.roots()));
  private flat(roots: readonly any[]): ViewRow[] {
    return flatten({ roots, children: this.forest().children }, this.nodes().id, this.isExpanded(), this.keep());
  }
  private readonly indexOf = computed(() => new Map(this.view().map((item, i) => [item.id, i])));

  protected readonly countText = computed(() => {
    const format = (n: number) => this.integer().format(n);
    const label = `${this.t().rows}: `;
    if (this.source()) {
      const total = this.remote.total();
      const loaded = this.rows().length;
      if (total === null) return label + format(loaded) + (this.remote.hasMore() ? '+' : '');
      return this.paged() ? label + format(total) : `${label}${format(loaded)} ${this.t().of} ${format(total)}`;
    }
    const all = this.rows().length;
    return this.narrowed()
      ? `${label}${format(this.found().length)} ${this.t().of} ${format(all)}`
      : label + format(all);
  });

  // ---- Going through the rows ----
  private readonly loads = signal(0);
  private readonly picked = signal(0);
  /**
   * The order in which `nextRow` and `previousRow` go through the rows. It is fixed when the user picks a row, and again
   * after a search, filter or sort. An edit does not change it: a row that no longer matches the filter or moves within
   * the sort order would otherwise make the user skip rows or see them twice.
   */
  private readonly fixedOrder = linkedSignal<unknown, readonly ViewRow[]>({
    source: () => ({
      picked: this.picked(), loads: this.loads(), search: this.search(), fuzzy: this.fuzzy(), filters: this.filters(),
      sort: this.sort(), expanded: this.expanded(), closed: this.closed(), tree: this.tree(),
    }),
    computation: () => untracked(this.allPages),
  });
  private readonly route = computed<readonly RowId[]>(() => {
    const current = this.currentRow();
    if (current === null) return this.allPages().map((item) => item.id);
    const fixed = this.fixedOrder().map((item) => item.id);
    // Other data altogether, so the order that was fixed no longer means anything.
    return fixed.some((id) => this.byId().has(id)) ? fixed : this.allPages().map((item) => item.id);
  });
  private readonly around = computed(() => {
    const byId = this.byId();
    const current = this.currentRow();
    let index = -1;
    let count = 0;
    let previous: RowId | null = null;
    let next: RowId | null = null;
    let passed = current === null;
    for (const id of this.route()) {
      if (id === current) passed = true;
      // Deleted rows are skipped, but a deleted current row still marks where the user was.
      if (!byId.has(id)) continue;
      if (id === current) index = count;
      else if (!passed) previous = id;
      else next ??= id;
      count++;
    }
    // The current row is not in the list, for example after paging with a server. Then the list starts at the top.
    if (!passed) return { index, count, previous: null, next: this.route().find((id) => byId.has(id)) ?? null };
    return { index, count, previous, next };
  });
  private readonly navigating = signal(false);

  /** The current row, its position, and whether there is a row before and after it. */
  readonly navigation = computed<RowNavigation<T>>(() => {
    if (this.pivotResult()) return { row: null, index: -1, count: 0, hasPrevious: false, hasNext: false, loading: false };
    const { index, count, previous, next } = this.around();
    const current = this.currentRow();
    const pages = this.source()?.mode === 'pages';
    const offset = pages && index >= 0 ? this.page() * this.query().limit : 0;
    return {
      row: current === null ? null : (this.byId().get(current) ?? null),
      index: index + offset,
      count: !this.source() ? count : (this.remote.total() ?? (this.remote.hasMore() || pages ? null : count)),
      hasPrevious: previous !== null || (pages && current !== null && this.page() > 0),
      hasNext: next !== null || (pages ? this.hasNextPage() : this.remote.hasMore()),
      loading: this.navigating(),
    };
  });

  /**
   * Goes to the next row in the order of the user, also on the next page or when a server still has to send it.
   * Without a current row that is the first one. Returns the row, or null if there is none.
   */
  nextRow(): Promise<T | null> {
    return this.navigate('next');
  }

  previousRow(): Promise<T | null> {
    return this.navigate('previous');
  }

  private async navigate(direction: 'next' | 'previous'): Promise<T | null> {
    const possible = () => (direction === 'next' ? this.navigation().hasNext : this.navigation().hasPrevious);
    if (this.navigating() || !possible()) return null;
    let target = this.around()[direction];
    if (target === null) {
      this.navigating.set(true);
      try {
        target = await this.fetchRow(direction);
      } finally {
        this.navigating.set(false);
      }
    }
    return target === null ? null : this.goTo(target);
  }

  /** Lets the server send the block that holds the next or previous row. */
  private async fetchRow(direction: 'next' | 'previous'): Promise<RowId | null> {
    const query = this.query();
    if (this.source()!.mode === 'pages') {
      const page = this.page();
      this.page.set(page + (direction === 'next' ? 1 : -1));
      const loaded = await this.nextAnswer();
      if (this.query() !== query) return null;
      if (!loaded) {
        // Back to where the user was, so that trying again does not skip a page.
        this.page.set(page);
        return null;
      }
      return this.allPages().at(direction === 'next' ? 0 : -1)?.id ?? null;
    }
    while (this.around().next === null && this.remote.hasMore()) {
      const answer = this.nextAnswer();
      if (this.remote.error()) this.remote.retry();
      else this.remote.loadMore();
      if (!(await answer) || this.query() !== query) return null;
    }
    return this.around().next;
  }

  private waiting: ((loaded: boolean) => void)[] = [];
  private nextAnswer(): Promise<boolean> {
    return new Promise((resolve) => this.waiting.push(resolve));
  }
  private answered(loaded: boolean): void {
    for (const resolve of this.waiting.splice(0)) resolve(loaded);
  }

  private goTo(id: RowId): T {
    const row = this.byId().get(id)!;
    const opened = this.opened();
    this.currentRow.set(id);
    this.show(id);
    if (this.selection() === 'single') this.changeSelection([row], true);
    if (opened && this.openedId() !== id) {
      this.openedId.set(id);
      this.rowClose.emit({ row: opened });
      this.rowOpen.emit({ row });
    }
    return row;
  }

  /** Makes a row active and visible, on its own page. */
  private show(id: RowId): void {
    this.active.set({ rowId: id, column: this.active()?.column ?? this.visibleColumns()[0].id });
    if (!this.source() && this.paged()) {
      // A page holds a number of top-level rows, each with everything below it.
      const all = this.allPages();
      const at = all.findIndex((item) => item.id === id);
      const roots = all.slice(0, at + 1).filter((item) => item.level === 0).length;
      if (at >= 0) this.page.set(Math.floor((roots - 1) / this.pageSize()));
    }
    // The page must be on screen first, otherwise the browser limits the scroll position to the old height.
    afterNextRender(() => this.scrollToRow(id), { injector: this.injector });
  }

  /** Live data changes the count all the time. A screen reader only hears it after a search or filter. */
  protected readonly quietCount = linkedSignal<{ rows: unknown; query: unknown }, boolean>({
    source: () => ({ rows: this.rows(), query: this.query() }),
    computation: (now, last) => !this.source() && !!last && last.source.query === now.query,
  });

  // ---- Visible part ----
  private readonly size = signal({ width: 1000, height: 480 });
  private readonly coarse = signal(false);
  private readonly firstRow = signal(0);
  protected readonly compact = computed(() => this.size().width < 600);
  protected readonly printing = signal(false);
  protected readonly cards = computed(
    () => !this.printing() && !this.pivot() && (this.layout() === 'cards' || (this.layout() === 'auto' && this.compact())),
  );
  protected readonly rowSize = computed(() => {
    if (this.cards()) return CARD_TITLE + (this.visibleColumns().length - 1) * CARD_LINE + 20;
    return this.coarse() ? Math.max(44, this.rowHeight()) : this.rowHeight();
  });
  /** Columns share the paper proportionally. With many columns the font gets smaller, down to 7.5pt. */
  protected readonly printLayout = computed(() => {
    const width = (c: GridColumn) => this.columnWidths()[c.id] ?? c.width ?? Math.max(c.minWidth, 160);
    const total = this.allColumns().reduce((sum, c) => sum + width(c), 0);
    return {
      width: (c: GridColumn) => `${(width(c) / total) * 100}%`,
      font: `${Math.max(7.5, Math.min(9, (9 * 1300) / total)).toFixed(1)}pt`,
    };
  });
  /** What is on paper, to make clear when not everything was printed. */
  protected readonly printSummary = computed(() => {
    if (this.pivotResult()) return this.countText();
    const t = this.t();
    const format = (n: number) => this.integer().format(n);
    const printed = Math.min(this.view().length, this.printLimit());
    if (this.view().length > printed) return `${t.rows}: 1 - ${format(printed)} ${t.of} ${format(this.view().length)}`;
    const total = this.source() ? (this.remote.total() ?? this.rows().length) : this.rows().length;
    const more = this.remote.hasMore() && this.remote.total() === null ? '+' : '';
    const rows = `${t.rows}: ${format(printed)}` + (printed < total || more ? ` ${t.of} ${format(total)}${more}` : '');
    if (!this.paged()) return rows;
    const count = this.pageCount();
    return `${t.page} ${format(this.currentPage() + 1)}${count === null ? '' : ` ${t.of} ${format(count)}`}, ${rows}`;
  });
  protected readonly window = computed(() => {
    const view = this.view();
    if (this.printing()) return view.slice(0, this.printLimit()).map((item, index) => ({ item, index }));
    const count = Math.ceil(this.size().height / this.rowSize());
    const start = Math.max(0, Math.min(this.firstRow(), view.length - count) - OVERSCAN);
    const end = Math.min(view.length, start + count + 2 * OVERSCAN);
    const result: { item: ViewRow; index: number }[] = [];
    for (let i = start; i < end; i++) result.push({ item: view[i], index: i });
    // The active row and the row being edited are kept when you scroll away, so that input is not lost.
    for (const id of new Set([this.editing()?.rowId, this.active()?.rowId])) {
      const index = id === undefined ? undefined : this.indexOf().get(id);
      if (index !== undefined && (index < start || index >= end)) result.push({ item: view[index], index });
    }
    return result;
  });

  protected goToPage(page: number): void {
    this.page.set(page);
    this.scrollTo(0);
  }

  /** With many rows we wait until the user pauses typing. */
  protected onSearch(text: string): void {
    clearTimeout(this.searchTimer);
    if (this.rows().length <= 10_000) this.search.set(text);
    else this.searchTimer = setTimeout(() => this.search.set(text), 120);
  }
  private searchTimer?: ReturnType<typeof setTimeout>;

  /** Builds the search index in chunks once the search field has focus, so that the first letter is fast too. */
  protected warmSearch(from = 0): void {
    if (this.source() || this.destroyed) return;
    const rows = this.rows();
    const index = this.searchIndex();
    const until = performance.now() + 8;
    let i = from;
    while (i < rows.length && (i % 100 || performance.now() < until)) index(rows[i++]);
    if (i < rows.length) setTimeout(() => this.warmSearch(i));
  }
  private destroyed = false;

  // ---- Interaction ----
  protected readonly active = signal<CellRef | null>(null);
  protected readonly editing = signal<(CellRef & { initial?: string }) | null>(null);
  protected readonly editError = signal('');
  protected readonly announcement = signal('');
  /** Announces a message. The same text twice must also be heard twice, hence the alternating space. */
  private announce(text: string): void {
    this.announcement.update((last) => (last === text ? `${text}\u00a0` : text));
  }
  /** Row picked up by clicking its handle; the next click sets the position. An alternative to dragging. */
  protected readonly carrying = signal<RowId | null>(null);
  protected readonly rowCount = computed(() => {
    // -1 tells screen readers that the count is not known yet.
    const total = this.source() ? this.remote.total() : null;
    return this.remote.hasMore() ? (total === null ? -1 : total + 1) : this.view().length + 1;
  });
  protected readonly dragging = signal<RowId | null>(null);
  protected readonly drop = signal<{ rowId: RowId; position: DropPosition } | null>(null);
  protected readonly columnDrop = signal<{ id: string; after: boolean } | null>(null);
  protected readonly exporting = signal(false);
  protected readonly activeCellId = computed(() => {
    const cell = this.active();
    return cell && this.indexOf().has(cell.rowId) ? `${this.uid}-active` : null;
  });
  /** The order only means something when there is no search, filter or sort. */
  private readonly ordered = computed(() => !this.sort().length && !this.filters().length && !this.search().trim());
  protected readonly dragEnabled = computed(() => this.ordered() || !!this.tree()?.withParent);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const scroller = this.scroller().nativeElement;
      const onScroll = () => {
        if (!this.printing()) this.firstRow.set(Math.floor(scroller.scrollTop / this.rowSize()));
      };
      scroller.addEventListener('scroll', onScroll, { passive: true });
      let hidden = false;
      const measure = () => {
        this.size.set({ width: this.host.clientWidth || 1000, height: scroller.clientHeight || 480 });
        const wasHidden = hidden;
        hidden = !scroller.clientHeight;
        if (!wasHidden || hidden) return;
        // The application can hide the grid behind a detail screen. A hidden element does not scroll, so catch up now.
        onScroll();
        const current = this.currentRow();
        if (current !== null) this.scrollToRow(current);
      };
      const observer = new ResizeObserver(measure);
      observer.observe(this.host);
      observer.observe(scroller);
      let position = 0;
      const beforePrint = () => {
        if (this.printing()) return;
        position = this.firstRow();
        this.printing.set(true);
        // The browser does not wait, so the rows must be there before this event finishes.
        this.app.tick();
      };
      const afterPrint = () => {
        this.printing.set(false);
        this.app.tick();
        this.scrollTo(position * this.rowSize());
      };
      addEventListener('beforeprint', beforePrint);
      addEventListener('afterprint', afterPrint);
      this.coarse.set(matchMedia('(pointer: coarse)').matches);
      destroyRef.onDestroy(() => {
        this.destroyed = true;
        removeEventListener('beforeprint', beforePrint);
        removeEventListener('afterprint', afterPrint);
        clearTimeout(this.searchTimer);
        observer.disconnect();
        this.stopDrag?.();
        this.answered(false);
      });
    });

    // The application set the current row.
    effect(() => {
      const id = this.currentRow();
      const known = id !== null && !this.pivotResult() && this.byId().has(id);
      untracked(() => {
        if (!known || this.active()?.rowId === id) return;
        if (!this.fixedOrder().some((item) => item.id === id)) this.picked.update((n) => n + 1);
        this.show(id);
      });
    });

    // Keep the same row at the top when the row height changes, for example when a phone is rotated.
    let previousSize = 0;
    afterRenderEffect(() => {
      const size = this.rowSize();
      // firstRow is still the old position; the browser may already have clamped scrollTop to the new height.
      if (previousSize && previousSize !== size) this.scroller().nativeElement.scrollTop = untracked(this.firstRow) * size;
      previousSize = size;
    });

    // Keep the same rows in view when live data adds or removes rows above them. At the top you follow the newest rows.
    let shown: { view: ViewRow[]; rows: unknown; layout: unknown[] } | undefined;
    afterRenderEffect(() => {
      const last = shown;
      const view = this.view();
      const layout = [
        this.query(), this.expanded(), this.closed(), this.tree(), this.pivot(), this.currentPage(), this.rowSize(), this.printing(), this.source(),
      ];
      shown = { view, rows: this.rows(), layout };
      if (!last || last.view === view || last.rows === shown.rows || last.layout.some((value, i) => value !== layout[i])) return;
      const scroller = this.scroller().nativeElement;
      const first = untracked(this.firstRow);
      if (!first && !scroller.scrollTop) return;
      const indexOf = this.indexOf();
      const moves = last.view
        .slice(first, first + Math.ceil(untracked(this.size).height / this.rowSize()))
        .flatMap((item, i) => (indexOf.has(item.id) ? [indexOf.get(item.id)! - first - i] : []))
        .sort((a, b) => a - b);
      // The middle one, because with a sorted column a single row can jump far away.
      const shift = moves[moves.length >> 1];
      if (shift) this.scrollTo(scroller.scrollTop + shift * this.rowSize());
    });

    afterRenderEffect(() => {
      const element = this.editor()?.nativeElement;
      if (!element) return;
      element.focus();
      if (element instanceof HTMLInputElement && untracked(this.editing)?.initial === undefined) element.select?.();
    });

    effect(() => {
      const last = this.firstRow() + Math.ceil(this.size().height / this.rowSize());
      if (this.remote.hasMore() && !this.printing() && !this.remote.loading() && last + 20 >= this.rows().length) {
        untracked(() => this.remote.loadMore());
      }
    });
  }

  // ---- Public actions ----
  expandAll(): void {
    this.expanded.set('all');
    this.closed.set(new Set());
  }

  collapseAll(): void {
    this.expanded.set(new Set());
  }

  /** Scrolls to a row. In a tree its parents must be expanded. */
  scrollToRow(id: RowId): void {
    const index = this.indexOf().get(id);
    if (index !== undefined) this.reveal(index);
  }

  /** Selects every row that matches the search and filters, on all pages. With a `source`: the loaded rows. */
  selectAll(): void {
    if (this.selection() === 'multiple' && !this.pivotResult()) this.changeSelection(this.found(), true);
  }

  clearSelection(): void {
    if (!this.selected().size) return;
    const removed = this.selectedRows();
    this.selected.set(new Set());
    this.reportSelection([], removed);
  }

  /** Prints. Waits for images, which Ctrl+P cannot do: images that are not loaded yet are missing there. */
  async print(): Promise<void> {
    this.printing.set(true);
    this.app.tick();
    const images = [...this.host.querySelectorAll('img')];
    const slow = new Promise((resolve) => setTimeout(resolve, 5000));
    await Promise.race([slow, Promise.all(images.map((image) => image.decode().catch(() => null)))]);
    // The images are cached now; beforeprint and afterprint take care of the rest.
    this.printing.set(false);
    window.print();
  }

  /** Everything that matches the search and filters, including other pages and collapsed rows. */
  async exportAs(format: 'csv' | 'xlsx'): Promise<void> {
    this.exporting.set(true);
    try {
      const pivoted = this.pivotResult();
      const columns = this.allColumns();
      let rows: ExportRow[];
      if (this.source()) rows = (await this.remote.loadAll()).map((row) => ({ row, level: 0 }));
      else rows = flatten({ roots: this.roots(), children: this.forest().children }, this.nodes().id, () => true, this.keep());
      if (pivoted) rows = [...rows, { row: pivoted.total, level: 0 }];
      const file =
        format === 'xlsx'
          ? await toXlsx(rows, columns, this.rtl())
          : new Blob([toCsv(rows, columns, this.activeLocale())], { type: 'text/csv;charset=utf-8' });
      await (this.config.saveFile ?? download)(file, `${this.exportName() ?? 'export'}.${format}`);
    } catch (error) {
      this.announce(this.t().exportError);
      throw error;
    } finally {
      this.exporting.set(false);
    }
  }

  // ---- Display ----
  protected isActive(row: RowId, column: string): boolean {
    const cell = this.active();
    return cell?.rowId === row && cell.column === column;
  }

  protected isEditing(row: RowId, column: string): boolean {
    const cell = this.editing();
    return cell?.rowId === row && cell.column === column;
  }

  protected segments(text: string) {
    return highlight(text, this.search(), this.fuzzy());
  }

  /** Only extremely long words may break in the middle on paper, otherwise they push columns off the page. */
  protected hasLongWord(text: string): boolean {
    return this.printing() && /\S{21}/.test(text);
  }

  protected canEdit(column: GridColumn, row: T): boolean {
    const editable = column.definition?.editable;
    if (!editable || this.readonly() || column.type === 'image') return false;
    return typeof editable === 'function' ? editable(row) : editable;
  }

  protected hideBrokenImage(event: Event): void {
    (event.target as HTMLElement).style.visibility = 'hidden';
  }

  // ---- Selection ----
  protected readonly selectable = computed(() => this.selection() !== 'none' && !this.pivotResult());
  protected readonly multiple = computed(() => this.selectable() && this.selection() === 'multiple');
  private readonly selectedRows = computed(() => {
    const byId = this.byId();
    return [...this.selected()].flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  });
  /** Without a server every row is known, so rows that were deleted do not count. */
  protected readonly selectedCount = computed(() => (this.source() ? this.selected().size : this.selectedRows().length));
  protected readonly selectedText = computed(() => `${this.t().selected}: ${this.integer().format(this.selectedCount())}`);
  /** State of the checkbox that selects everything. */
  protected readonly allSelected = computed<'all' | 'some' | 'none'>(() => {
    const id = this.rowId();
    const rows = this.multiple() ? this.found().filter((row) => this.canSelect()(row)) : [];
    const count = rows.filter((row) => this.selected().has(id(row))).length;
    return !count ? 'none' : count === rows.length ? 'all' : 'some';
  });
  private anchor: RowId | null = null;

  protected toggleAll(event: Event): void {
    if ((event.target as HTMLInputElement).checked) this.selectAll();
    else this.changeSelection(this.found().filter((row) => this.canSelect()(row)), false);
  }

  /** With `range` everything between the previous choice and this row gets the same state. */
  protected select(item: ViewRow, on: boolean, range = false): void {
    const from = range && this.multiple() && this.anchor !== null ? this.indexOf().get(this.anchor) : undefined;
    const to = this.indexOf().get(item.id)!;
    this.anchor = item.id;
    const items = from === undefined ? [item] : this.view().slice(Math.min(from, to), Math.max(from, to) + 1);
    this.changeSelection(items.map((other) => other.row), on);
  }

  protected onSelectClick(event: MouseEvent, item: ViewRow): void {
    event.stopPropagation();
    this.select(item, (event.target as HTMLInputElement).checked, event.shiftKey);
    this.setActive({ rowId: item.id, column: this.visibleColumns()[0].id });
    this.focusGrid();
  }

  private changeSelection(rows: readonly T[], on: boolean): void {
    const id = this.rowId();
    const before = this.selected();
    const single = this.selection() === 'single';
    const changed = rows.filter((row) => before.has(id(row)) !== on && this.canSelect()(row));
    if (!changed.length) return;
    const removed = !on ? changed : single ? this.selectedRows() : [];
    const next = new Set(on && single ? [] : before);
    for (const row of changed) {
      if (on) next.add(id(row));
      else next.delete(id(row));
    }
    this.selected.set(next);
    this.reportSelection(on ? changed : [], removed);
  }

  private reportSelection(added: readonly T[], removed: readonly T[]): void {
    this.announce(this.selectedText());
    this.rowSelection.emit({ rows: this.selectedRows(), ids: this.selected(), added, removed });
  }

  // ---- Sorting ----
  protected sortState(id: string) {
    const index = this.sort().findIndex((key) => key.column === id);
    return index < 0 ? null : { direction: this.sort()[index].direction, order: this.sort().length > 1 ? index + 1 : null };
  }

  protected toggleSort(id: string, event: MouseEvent): void {
    if (this.suppressClick) return;
    const current = this.sort().find((key) => key.column === id);
    const next: SortKey[] = !current ? [{ column: id, direction: 'asc' }]
      : current.direction === 'asc' ? [{ column: id, direction: 'desc' }] : [];
    if (!event.shiftKey) this.sort.set(next);
    else if (current) this.sort.set(this.sort().flatMap((key) => (key === current ? next : [key])));
    else this.sort.set([...this.sort(), ...next]);
    const header = this.allColumns().find((c) => c.id === id)?.header;
    const state = this.sortState(id);
    this.announce(`${header}: ${!state ? this.t().noSort : state.direction === 'asc' ? this.t().ascending : this.t().descending}`);
  }

  protected setSort(column: string, direction: SortKey['direction']): void {
    this.sort.set(column ? [{ column, direction }] : []);
  }

  // ---- Filtering ----
  protected readonly filterColumn = signal<GridColumn | null>(null);
  protected readonly filterOperator = signal<FilterOperator>('contains');
  protected readonly filterableColumns = computed(() => this.baseColumns().filter((c) => c.filter && !c.definition!.hidden));
  protected readonly filterOperators = computed(() => OPERATORS[this.filterColumn()?.filter || 'text']);
  protected readonly filterValues = computed(() => {
    const column = this.filterColumn();
    if (column?.filter !== 'set') return [];
    const chosen = this.filters().find((f) => f.column === column.id)?.value as unknown[] | undefined;
    const counts = new Map<any, number>();
    for (const row of this.rows()) {
      const value = column.value(row) ?? null;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const { blank, yes, no } = this.t();
    const label = (value: any) =>
      column.options?.find((o) => o.value === value)?.label
      ?? (value === null ? blank : column.type === 'boolean' ? (value ? yes : no) : String(value));
    // With a server we only know the loaded rows, so no counts then.
    const remote = !!this.source();
    const values = column.options?.map((o) => o.value)
      ?? (column.type === 'boolean' ? [true, false] : [...counts.keys()].slice(0, 1000));
    return values
      .map((value) => ({ value, label: label(value), count: remote ? '' : this.integer().format(counts.get(value) ?? 0), checked: chosen?.includes(value) ?? false }))
      .sort((a, b) => (column.options ? 0 : this.collator().compare(a.label, b.label)));
  });
  protected readonly filterChips = computed(() =>
    this.filters().map((filter) => {
      const column = this.baseColumns().find((c) => c.id === filter.column);
      return { filter, text: `${column?.header ?? filter.column} ${this.describe(filter, column)}` };
    }),
  );

  private describe(filter: Filter, column?: GridColumn): string {
    const t = this.t();
    const show = (value: unknown): string => {
      if (value == null || value === '') return column?.filter === 'set' ? t.blank : '...';
      const option = column?.options?.find((o) => o.value === value);
      if (option) return option.label;
      if (typeof value === 'boolean') return value ? t.yes : t.no;
      if (column?.type === 'date') return new Intl.DateTimeFormat(this.activeLocale()).format(toDate(value)!);
      if (column?.type === 'number') return new Intl.NumberFormat(this.activeLocale()).format(value as number);
      return String(value);
    };
    const operator = this.operatorLabel(filter.operator);
    if (filter.operator === 'empty' || filter.operator === 'notEmpty') return operator;
    if (filter.operator === 'between') return `${operator} ${filter.value.map(show).join(' - ')}`;
    if (filter.operator === 'in') return `${t.eq} ${filter.value.map(show).join(', ')}`;
    return `${operator} ${show(filter.value)}`;
  }

  protected operatorLabel(operator: FilterOperator): string {
    return operator === 'empty' ? this.t().isEmpty : this.t()[operator];
  }

  protected filterOf(id: string): Filter | undefined {
    return this.filters().find((f) => f.column === id);
  }

  /** Initial value of an input in the filter dialog. */
  protected filterInput(index: 0 | 1): string {
    const filter = this.filterOf(this.filterColumn()?.id ?? '');
    if (!filter || filter.operator === 'in') return '';
    const value = Array.isArray(filter.value) ? filter.value[index] : index ? '' : filter.value;
    return value == null ? '' : String(value);
  }

  protected openFilter(id: string, anchor: HTMLElement): void {
    const column = this.filterableColumns().find((c) => c.id === id);
    if (!column) return;
    this.filterColumn.set(column);
    this.filterOperator.set(this.filterOf(id)?.operator ?? OPERATORS[column.filter as 'text'][0]);
    const dialog = this.filterDialog().nativeElement;
    const box = anchor.getBoundingClientRect();
    dialog.style.setProperty('--x', `${Math.max(8, Math.min(box.left, innerWidth - 308))}px`);
    dialog.style.setProperty('--y', `${Math.max(8, Math.min(box.bottom + 4, innerHeight - 340))}px`);
    dialog.showModal();
  }

  protected applyFilter(event: Event): void {
    event.preventDefault();
    const column = this.filterColumn()!;
    const data = new FormData(event.target as HTMLFormElement);
    const operator = this.filterOperator();
    const read = (name: string) => {
      const text = String(data.get(name) ?? '').trim();
      return text === '' ? null : column.filter === 'number' ? Number(text) : text;
    };
    let filter: Filter | null;
    if (operator === 'in') {
      const values = this.filterValues();
      const value = data.getAll('set').map((i) => values[+i].value as FilterValue);
      filter = value.length ? { column: column.id, operator, value } : null;
    } else if (operator === 'between') {
      const value = [read('value'), read('to')] as const;
      filter = value.some((v) => v !== null) ? { column: column.id, operator, value } : null;
    } else if (operator === 'empty' || operator === 'notEmpty') {
      filter = { column: column.id, operator };
    } else {
      const value = read('value');
      filter = value === null ? null : { column: column.id, operator, value };
    }
    const others = this.filters().filter((f) => f.column !== column.id);
    this.filters.set(filter ? [...others, filter] : others);
    this.filterDialog().nativeElement.close();
  }

  protected clearFilter(filter?: Filter): void {
    this.filters.set(filter ? this.filters().filter((f) => f !== filter) : []);
    this.filterDialog().nativeElement.close();
  }

  // ---- Tree ----
  protected toggle(item: ViewRow): void {
    const flip = (ids: Iterable<RowId>) => {
      const set = new Set(ids);
      if (!set.delete(item.id)) set.add(item.id);
      return set;
    };
    const expanded = this.expanded();
    if (this.keep()) this.closed.set(flip(this.closed()));
    else this.expanded.set(flip(expanded === 'all' ? this.forest().children.keys() : expanded));
    if (!this.pivotResult()) this.rowToggle.emit({ row: item.row, expanded: !item.expanded });
  }

  // ---- Opening ----
  protected readonly openedId = signal<RowId | null>(null);
  /** Through the id, so that the dialog follows changes in the row. */
  protected readonly opened = computed(() => {
    const id = this.openedId();
    return id === null || this.pivotResult() ? null : (this.byId().get(id) ?? null);
  });
  protected readonly openedPivot = computed(() => {
    const id = this.openedId();
    return id === null ? null : (this.pivotResult()?.rows.find((row) => row.id === id) ?? null);
  });
  protected readonly detailTitle = computed(() => {
    const row = this.opened();
    if (row) return this.allColumns().map((c) => c.text(row)).find((text) => text) ?? this.t().details;
    return this.openedPivot()?.label ?? this.t().details;
  });

  protected readonly positionText = computed(() => {
    const { index, count } = this.navigation();
    const format = (n: number) => this.integer().format(n);
    if (index < 0) return '';
    return count === null ? format(index + 1) : `${format(index + 1)} ${this.t().of} ${format(count)}`;
  });

  protected open(item: ViewRow): void {
    this.setActive({ rowId: item.id, column: this.active()?.column ?? this.visibleColumns()[0].id });
    // A group in a pivot is not a row of the application, so only the grid can show it.
    const dialog = this.details() || this.pivotResult() !== null;
    if (dialog) this.openedId.set(item.id);
    if (dialog) this.detailDialog().nativeElement.showModal();
    if (!this.pivotResult()) this.rowOpen.emit({ row: item.row });
  }

  protected onDetailClose(): void {
    const row = this.opened();
    this.openedId.set(null);
    if (row) this.rowClose.emit({ row });
  }

  protected onDoubleClick(event: MouseEvent, item: ViewRow): void {
    if ((event.target as Element).closest('button, input, select, a')) return;
    this.open(item);
  }

  /** A click outside a dialog closes it. */
  protected closeOnBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) (event.currentTarget as HTMLDialogElement).close();
  }

  // ---- Editing ----
  private setActive(cell: CellRef): void {
    const last = this.active();
    this.active.set(cell);
    if (!this.pivotResult() && this.currentRow() !== cell.rowId) {
      this.currentRow.set(cell.rowId);
      this.picked.update((n) => n + 1);
      // Read it now: the order must be the one from before any edit.
      this.fixedOrder();
    }
    if (last?.rowId === cell.rowId && last.column === cell.column) return;
    const focused = this.cellEvent(cell);
    if (focused) this.cellFocus.emit(focused);
  }

  /** What an event says about a cell, or null in a pivot, where a row is a group. */
  private cellEvent(cell: CellRef): CellEvent<T> | null {
    const row = this.pivotResult() ? undefined : this.byId().get(cell.rowId);
    const column = this.baseColumns().find((c) => c.id === cell.column);
    return row && column ? { row, column: column.id, value: column.value(row) } : null;
  }

  protected onContextMenu(event: MouseEvent): void {
    const element = (event.target as Element).closest<HTMLElement>('.sg-cell');
    // The menu key does not point at a cell, so then it is about the active one.
    const item = element && this.view()[Number(element.closest('.sg-row')?.getAttribute('aria-rowindex')) - 2];
    const cell = item ? { rowId: item.id, column: element.dataset['column']! } : event.target === event.currentTarget ? this.active() : null;
    const about = cell && this.cellEvent(cell);
    if (about) this.cellContextMenu.emit({ ...about, event });
  }

  protected onCellClick(event: MouseEvent, item: ViewRow, column: string): void {
    const row = item.id;
    if (this.carrying() !== null) {
      if ((event.target as Element).closest('.sg-toggle, .sg-grip')) return;
      const drop = this.dropAt(event.clientY, this.carrying()!);
      if (drop) this.move(this.carrying()!, drop.rowId, drop.position);
      this.carrying.set(null);
      this.setActive({ rowId: row, column });
      this.focusGrid();
      return;
    }
    this.setActive({ rowId: row, column });
    if (!(event.target as Element).closest('input, select, a')) this.focusGrid();
    if ((event.target as Element).closest('button, input, select, a')) return;
    if (this.selection() === 'single') this.select(item, true);
    else if (this.multiple() && event.shiftKey) this.select(item, true, true);
    else if (this.multiple() && (event.ctrlKey || event.metaKey)) this.select(item, !this.selected().has(row));
    const about = this.cellEvent({ rowId: row, column });
    if (!about) return;
    this.cellClick.emit({ ...about, event });
    this.rowClick.emit({ row: about.row, event });
  }

  protected startEdit(row: RowId, column: string, initial?: string): void {
    this.setActive({ rowId: row, column });
    this.editError.set('');
    const previous = this.editing();
    this.editing.set({ rowId: row, column, initial });
    if (previous) this.reportEditStop(previous, false);
    // Render right away, otherwise the next key still goes to the grid when typing fast.
    this.app.tick();
    const about = this.cellEvent({ rowId: row, column });
    if (about) this.editStart.emit(about);
  }

  protected editorType(column: GridColumn): string {
    return column.type === 'number' ? 'number' : column.type === 'date' ? 'date' : 'text';
  }

  protected editorValue(column: GridColumn, row: T): string {
    const initial = this.editing()?.initial;
    if (initial !== undefined) return initial;
    const value = column.value(row);
    return column.type === 'date' ? toDay(value) : value == null ? '' : String(value);
  }

  private reportEditStop(cell: CellRef, saved: boolean): void {
    const about = this.cellEvent(cell);
    if (about) this.editStop.emit({ ...about, saved });
  }

  protected cancelEdit(): void {
    const cell = this.editing();
    this.editing.set(null);
    this.focusGrid();
    if (cell) this.reportEditStop(cell, false);
  }

  /** Returns true if the value was saved or did not change. */
  protected commitEdit(column: GridColumn, id: RowId): boolean {
    const element = this.editor()?.nativeElement;
    if (!element || !this.isEditing(id, column.id)) return true;
    // Another user may have deleted the row in the meantime.
    const row = this.byId().get(id);
    if (row && element instanceof HTMLInputElement && element.validity.badInput) {
      this.editError.set(this.t().invalid);
      return false;
    }
    if (row && !this.save(column, row, this.parse(column, row, element.value))) return false;
    this.editing.set(null);
    this.reportEditStop({ rowId: id, column: column.id }, this.byId().get(id) !== row);
    return true;
  }

  private parse(column: GridColumn, row: T, text: string): unknown {
    if (column.options) return column.options[+text]?.value;
    if (column.type === 'number') return text === '' ? null : Number(text);
    if (column.type === 'date') {
      if (text === '') return null;
      const previous = column.value(row);
      if (!(previous instanceof Date)) return typeof previous === 'string' ? text + previous.slice(10) : text;
      const next = toDate(text)!;
      next.setHours(previous.getHours(), previous.getMinutes(), previous.getSeconds(), previous.getMilliseconds());
      return next;
    }
    return text;
  }

  protected save(column: GridColumn, row: T, value: unknown): boolean {
    const definition = column.definition!;
    const previousValue = column.value(row);
    const plain = (v: unknown) => (v instanceof Date ? +v : (v ?? (column.type === 'text' ? '' : null)));
    if (plain(value) === plain(previousValue)) return true;
    const error = definition.validate?.(value, row);
    if (error) {
      this.editError.set(localize(error, this.activeLocale()));
      return false;
    }
    if (!definition.setValue && definition.value) {
      throw new Error(`sg-grid: column "${column.id}" has a value function and is editable, so setValue is required.`);
    }
    const next = definition.setValue ? definition.setValue(row, value) : { ...row, [column.id]: value };
    this.rows.update((rows) => rows.map((r) => (r === row ? next : r)));
    this.cellEdit.emit({ row: next, previous: row, column: column.id, value, previousValue });
    return true;
  }

  protected onEditorKey(event: KeyboardEvent, column: GridColumn, id: RowId): void {
    event.stopPropagation();
    // While entering Chinese, for example, Enter confirms a character, not the cell.
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelEdit();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (this.commitEdit(column, id)) this.focusGrid();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const next = this.nextEditable(id, column.id, event.shiftKey ? -1 : 1);
      if (!this.commitEdit(column, id)) return;
      if (next) {
        this.startEdit(next.rowId, next.column);
        this.reveal(this.indexOf().get(next.rowId) ?? 0);
      } else this.focusGrid();
    }
  }

  private nextEditable(id: RowId, columnId: string, step: 1 | -1): CellRef | null {
    const view = this.view();
    const columns = this.visibleColumns();
    let r = this.indexOf().get(id) ?? 0;
    let c = columns.findIndex((column) => column.id === columnId);
    // Do not search forever when no other cell is editable.
    for (let i = 0; i < columns.length * 50; i++) {
      c += step;
      if (c < 0 || c >= columns.length) {
        c = step > 0 ? 0 : columns.length - 1;
        r += step;
      }
      if (!view[r]) return null;
      if (columns[c].type !== 'boolean' && this.canEdit(columns[c], view[r].row)) return { rowId: view[r].id, column: columns[c].id };
    }
    return null;
  }

  // ---- Keyboard ----
  private focusGrid(): void {
    this.scroller().nativeElement.focus({ preventScroll: true });
  }

  /** A press gives the grid focus before the click tells which cell it is about. */
  protected pressed = false;

  protected onFocus(): void {
    if (!this.pressed) this.activateFirst();
    this.pressed = false;
  }

  private activateFirst(): void {
    const first = this.view()[0];
    if (!this.activeCellId() && first) this.setActive({ rowId: first.id, column: this.visibleColumns()[0].id });
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.target !== event.currentTarget) return;
    this.pressed = false;
    // After a press beside the rows there is no active cell yet.
    if (event.key !== 'Tab') this.activateFirst();
    if (event.key === 'Escape' && this.carrying() !== null) {
      this.carrying.set(null);
      this.announce(this.t().moveCancelled);
      return;
    }
    const view = this.view();
    const columns = this.visibleColumns();
    const cell = this.active();
    const r = cell ? this.indexOf().get(cell.rowId) : undefined;
    if (!cell || r === undefined) return;
    const item = view[r];
    const c = Math.max(0, columns.findIndex((column) => column.id === cell.column));
    const column = columns[c];
    const forward = this.rtl() ? 'ArrowLeft' : 'ArrowRight';
    const back = this.rtl() ? 'ArrowRight' : 'ArrowLeft';
    const ctrl = event.ctrlKey || event.metaKey;
    const pageRows = Math.max(1, Math.floor(this.size().height / this.rowSize()) - 1);
    const go = (row: number, col: number) => {
      const target = Math.max(0, Math.min(view.length - 1, row));
      const targetColumn = columns[Math.max(0, Math.min(columns.length - 1, col))].id;
      this.setActive({ rowId: view[target].id, column: targetColumn });
      this.reveal(target, targetColumn);
    };

    if (event.altKey) {
      if (!this.movable() || !event.key.startsWith('Arrow')) return;
      this.moveWithKeyboard(item, event.key === forward ? 'in' : event.key === back ? 'out' : event.key === 'ArrowUp' ? 'up' : 'down');
    } else if (event.key === 'ArrowDown') go(r + 1, c);
    else if (event.key === 'ArrowUp') go(r - 1, c);
    else if (event.key === forward) {
      if (c === 0 && item.hasChildren && !item.expanded) this.toggle(item);
      else go(r, c + 1);
    } else if (event.key === back) {
      if (c === 0 && item.expanded) this.toggle(item);
      else if (c === 0 && item.parentId !== null) go(this.indexOf().get(item.parentId)!, 0);
      else go(r, c - 1);
    } else if (event.key === 'PageDown') go(r + pageRows, c);
    else if (event.key === 'PageUp') go(r - pageRows, c);
    else if (event.key === 'Home') go(ctrl ? 0 : r, 0);
    else if (event.key === 'End') go(ctrl ? view.length - 1 : r, columns.length - 1);
    else if (event.key === 'Enter') this.open(item);
    else if (event.key === ' ' && !event.shiftKey && column.type === 'boolean' && this.canEdit(column, item.row)) {
      this.save(column, item.row, !column.value(item.row));
    } else if (event.key === ' ' && this.selectable()) {
      this.select(item, !this.selected().has(item.id));
    } else if (event.key.toLowerCase() === 'a' && ctrl && this.multiple()) {
      this.selectAll();
    } else if (event.key === 'F2') {
      if (column.type === 'boolean' || !this.canEdit(column, item.row)) return;
      this.startEdit(item.id, column.id);
    } else if (event.key.length === 1 && event.key !== ' ' && !ctrl) {
      // Typing replaces the value, as in a spreadsheet.
      const typable = column.type === 'text' || (column.type === 'number' && /[\d-]/.test(event.key));
      if (!typable || column.options || !this.canEdit(column, item.row)) return;
      this.startEdit(item.id, column.id, column.type === 'number' && event.key === '-' ? '' : event.key);
    } else return;
    event.preventDefault();
  }

  private scrollTo(top: number): void {
    const scroller = this.scroller().nativeElement;
    scroller.scrollTop = top;
    this.firstRow.set(Math.floor(top / this.rowSize()));
  }

  private reveal(index: number, columnId?: string): void {
    const scroller = this.scroller().nativeElement;
    const top = index * this.rowSize();
    const covered = (scroller.querySelector<HTMLElement>('.sg-head')?.offsetHeight ?? 0)
      + (scroller.querySelector<HTMLElement>('.sg-total')?.offsetHeight ?? 0);
    const visible = this.size().height - covered - this.rowSize();
    if (top < scroller.scrollTop) this.scrollTo(top);
    else if (top > scroller.scrollTop + visible) this.scrollTo(top - visible);
    const head = columnId && scroller.querySelector<HTMLElement>(`.sg-head [data-column="${CSS.escape(columnId)}"]`);
    if (head) head.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ---- Dragging ----
  private stopDrag?: () => void;
  private suppressClick = false;

  /** Pointer events instead of HTML5 drag and drop, because the latter does not work on touchscreens. */
  private track(event: PointerEvent, onMove: (e: PointerEvent) => void, onEnd: (dropped: boolean) => void): void {
    this.stopDrag?.();
    const abort = new AbortController();
    const finish = (dropped: boolean) => {
      this.stopDrag = undefined;
      abort.abort();
      onEnd(dropped);
    };
    this.stopDrag = () => finish(false);
    const on = <K extends keyof DocumentEventMap>(type: K, handler: (e: DocumentEventMap[K]) => void) =>
      document.addEventListener(type, handler, { signal: abort.signal, capture: true });
    on('pointermove', (e) => e.pointerId === event.pointerId && onMove(e));
    on('pointerup', (e) => e.pointerId === event.pointerId && finish(true));
    on('pointercancel', (e) => e.pointerId === event.pointerId && finish(false));
    on('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      finish(false);
    });
  }

  protected startRowDrag(event: PointerEvent, item: ViewRow): void {
    if (event.button !== 0 || !this.dragEnabled()) return;
    event.preventDefault();
    const scroller = this.scroller().nativeElement;
    let y = event.clientY;
    let moved = false;
    this.carrying.set(null);
    this.dragging.set(item.id);
    const update = () => this.drop.set(this.dropAt(y, item.id));
    // The list scrolls along at the edge.
    const timer = setInterval(() => {
      const box = scroller.getBoundingClientRect();
      const speed = y < box.top + 60 ? y - box.top - 60 : y > box.bottom - 40 ? y - box.bottom + 40 : 0;
      if (!speed) return;
      scroller.scrollTop += Math.max(-20, Math.min(20, speed / 2));
      update();
    }, 16);
    this.track(
      event,
      (e) => {
        y = e.clientY;
        moved ||= Math.abs(y - event.clientY) > 4;
        if (moved) update();
      },
      (dropped) => {
        clearInterval(timer);
        // The click that follows a drag is not a separate click on the handle.
        if (moved) {
          this.lastMoved = item.id;
          setTimeout(() => (this.lastMoved = null));
        }
        const drop = this.drop();
        this.dragging.set(null);
        this.drop.set(null);
        if (dropped && drop) this.move(item.id, drop.rowId, drop.position);
        else if (!dropped && moved) this.announce(this.t().moveCancelled);
      },
    );
  }

  /** Click without dragging, which is also what a screen reader or switch control does. */
  protected onGripClick(event: MouseEvent, item: ViewRow): void {
    event.stopPropagation();
    this.focusGrid();
    if (this.lastMoved === item.id) {
      this.lastMoved = null;
      return;
    }
    this.carrying.set(item.id);
    this.announce(this.t().moveChoose);
  }
  private lastMoved: RowId | null = null;

  private dropAt(y: number, sourceId: RowId): { rowId: RowId; position: DropPosition } | null {
    const offset = (y - this.body().nativeElement.getBoundingClientRect().top) / this.rowSize();
    const view = this.view();
    const index = Math.max(0, Math.min(view.length - 1, Math.floor(offset)));
    const part = offset - index;
    let target = view[index];
    let position: DropPosition = part < 0.5 ? 'before' : 'after';
    if (this.tree()) {
      if (!this.ordered() || (part > 0.25 && part < 0.75)) position = 'inside';
      else if (position === 'after' && target.expanded) {
        // Below an expanded parent is its first child.
        target = view[index + 1];
        position = 'before';
      }
    }
    return this.planMove(sourceId, target.id, position) ? { rowId: target.id, position } : null;
  }

  private planMove(sourceId: RowId, targetId: RowId, position: DropPosition) {
    const plan = moveRow(this.rows(), this.rowId(), this.tree() ?? null, sourceId, targetId, position);
    if (!plan) return null;
    const move: RowMove<T> = { row: plan.row, target: plan.target, position, parentId: plan.parentId };
    return this.canMove()(move) ? { rows: plan.rows, move } : null;
  }

  private move(sourceId: RowId, targetId: RowId, position: DropPosition): boolean {
    const plan = this.planMove(sourceId, targetId, position);
    if (!plan) return false;
    this.rows.set(plan.rows);
    const expanded = this.expanded();
    if (position === 'inside' && expanded !== 'all') this.expanded.set(new Set(expanded).add(targetId));
    const name = this.visibleColumns()[0]?.text(plan.move.row);
    this.announce(`${this.t().moved}: ${name}`);
    this.rowMove.emit(plan.move);
    return true;
  }

  private moveWithKeyboard(item: ViewRow, direction: 'up' | 'down' | 'in' | 'out'): void {
    const siblings = this.view().filter((other) => other.parentId === item.parentId);
    const at = siblings.findIndex((other) => other.id === item.id);
    if (!this.ordered()) return;
    if (direction === 'up' && at > 0) this.move(item.id, siblings[at - 1].id, 'before');
    else if (direction === 'down' && at < siblings.length - 1) this.move(item.id, siblings[at + 1].id, 'after');
    else if (direction === 'in' && at > 0) this.move(item.id, siblings[at - 1].id, 'inside');
    else if (direction === 'out' && item.parentId !== null) this.move(item.id, item.parentId, 'after');
    const index = this.indexOf().get(item.id);
    if (index !== undefined) this.reveal(index);
  }

  /** Alt with an arrow moves a column, Shift with an arrow changes its width. */
  protected onHeadingKey(event: KeyboardEvent, column: GridColumn): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const step = (event.key === 'ArrowRight') !== this.rtl() ? 1 : -1;
    if (event.altKey) this.moveColumn(column, step);
    else if (event.shiftKey) this.resizeColumn(column, step * 20);
    else return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.target as HTMLElement;
    // Moving within the DOM removes the focus.
    this.app.tick();
    target.focus();
  }

  protected moveColumn(column: GridColumn, step: 1 | -1): void {
    if (this.pivotResult()) return;
    const order = this.allColumns().map((c) => c.id);
    const from = order.indexOf(column.id);
    const to = from + step;
    if (to < 0 || to >= order.length) return;
    order.splice(to, 0, ...order.splice(from, 1));
    this.columnOrder.set(order);
    this.columnMove.emit({ column: column.id, from, to });
    this.announce(`${column.header}: ${to + 1} ${this.t().of} ${order.length}`);
  }

  protected resizeColumn(column: GridColumn, change: number): void {
    const head = this.scroller().nativeElement.querySelector<HTMLElement>(`.sg-head [data-column="${CSS.escape(column.id)}"]`);
    const width = Math.max(48, (head?.offsetWidth ?? column.width ?? 120) + change);
    this.columnWidths.set({ ...this.columnWidths(), [column.id]: width });
    this.columnResize.emit({ column: column.id, width });
    this.announce(`${column.header}: ${width} px`);
  }

  protected startColumnDrag(event: PointerEvent, column: GridColumn): void {
    // With a finger this is scrolling, not dragging.
    if (event.button !== 0 || event.pointerType === 'touch' || this.pivotResult()) return;
    this.suppressClick = false;
    const heads = [...this.scroller().nativeElement.querySelectorAll<HTMLElement>('.sg-head [data-column]')];
    this.track(
      event,
      (e) => {
        if (!this.suppressClick && Math.abs(e.clientX - event.clientX) < 6) return;
        this.suppressClick = true;
        const over = heads.find((head) => {
          const box = head.getBoundingClientRect();
          return e.clientX >= box.left && e.clientX < box.right;
        });
        if (!over) return;
        const box = over.getBoundingClientRect();
        const right = e.clientX > box.left + box.width / 2;
        this.columnDrop.set({ id: over.dataset['column']!, after: right !== this.rtl() });
      },
      (dropped) => {
        const drop = this.columnDrop();
        this.columnDrop.set(null);
        // The click comes right after pointerup and must not sort as well.
        setTimeout(() => (this.suppressClick = false));
        if (!dropped || !drop || drop.id === column.id) return;
        const from = this.allColumns().findIndex((c) => c.id === column.id);
        const order = this.allColumns().map((c) => c.id).filter((id) => id !== column.id);
        order.splice(order.indexOf(drop.id) + (drop.after ? 1 : 0), 0, column.id);
        const to = order.indexOf(column.id);
        if (to === from) return;
        this.columnOrder.set(order);
        this.columnMove.emit({ column: column.id, from, to });
      },
    );
  }

  protected startResize(event: PointerEvent, column: GridColumn): void {
    event.preventDefault();
    event.stopPropagation();
    const width = (event.target as HTMLElement).closest<HTMLElement>('[data-column]')!.offsetWidth;
    const before = this.columnWidths();
    this.track(
      event,
      (e) => {
        const delta = (e.clientX - event.clientX) * (this.rtl() ? -1 : 1);
        this.columnWidths.set({ ...before, [column.id]: Math.max(48, Math.round(width + delta)) });
      },
      (dropped) => {
        const resized = this.columnWidths()[column.id];
        if (!dropped) this.columnWidths.set(before);
        else if (resized !== undefined && resized !== before[column.id]) this.columnResize.emit({ column: column.id, width: resized });
      },
    );
  }

  protected resetWidth(event: Event, column: GridColumn): void {
    event.stopPropagation();
    const { [column.id]: width, ...rest } = this.columnWidths();
    if (width === undefined) return;
    this.columnWidths.set(rest);
    this.columnResize.emit({ column: column.id, width: null });
  }
}
