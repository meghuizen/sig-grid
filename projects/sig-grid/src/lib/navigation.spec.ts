import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SignalGrid } from './grid';
import { Column, DataSource, Filter, RowId, SelectionMode, SortKey, TreeConfig } from './types';

interface Row { id: number; amount: number; open: boolean; parent?: number }

@Component({
  imports: [SignalGrid],
  template: `
    <sg-grid
      [(rows)]="rows" [columns]="columns" [source]="source()" [tree]="tree()" [(filters)]="filters" [(sort)]="sort"
      [(currentRow)]="current" [(page)]="page" [pageSize]="size()" [selection]="mode()" [(selected)]="selected" locale="en"
    />`,
})
class Host {
  readonly grid = viewChild.required<SignalGrid<Row>>(SignalGrid);
  /** Sorted by amount: 3, 1, 4, 2. */
  readonly rows = signal<readonly Row[]>([30, 10, 40, 20].map((amount, i) => ({ id: i + 1, amount, open: true })));
  readonly columns: Column<Row>[] = [{ id: 'amount', type: 'number' }, { id: 'open', type: 'boolean' }];
  readonly source = signal<DataSource<Row> | undefined>(undefined);
  readonly tree = signal<TreeConfig<Row> | undefined>(undefined);
  readonly filters = signal<readonly Filter[]>([]);
  readonly sort = signal<readonly SortKey[]>([]);
  readonly current = signal<RowId | null>(null);
  readonly page = signal(0);
  readonly size = signal(0);
  readonly mode = signal<SelectionMode>('none');
  readonly selected = signal<ReadonlySet<RowId>>(new Set());

  change(id: number, change: Partial<Row>) {
    this.rows.update((rows) => rows.map((row) => (row.id === id ? { ...row, ...change } : row)));
  }
}

describe('going through the rows', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as any;
    globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  });
  const descending: SortKey[] = [{ column: 'amount', direction: 'desc' }];
  async function setup(change: (host: Host) => void = () => {}) {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    change(host);
    const settle = async (ms = 0) => { await fixture.whenStable(); await new Promise((r) => setTimeout(r, ms)); await fixture.whenStable(); };
    await settle();
    const next = async () => { const row = await host.grid().nextRow(); await settle(); return row?.id ?? null; };
    const previous = async () => { const row = await host.grid().previousRow(); await settle(); return row?.id ?? null; };
    const at = () => { const { index, count, hasPrevious, hasNext } = host.grid().navigation(); return [index, count, hasPrevious, hasNext]; };
    return { host, settle, next, previous, at };
  }

  it('follows the sort order and knows where the list ends', async () => {
    const { host, next, previous, at } = await setup((h) => h.sort.set(descending));
    expect(at()).toEqual([-1, 4, false, true]);
    expect([await next(), await next()]).toEqual([3, 1]);
    expect(at()).toEqual([1, 4, true, true]);
    expect([await next(), await next(), await next()]).toEqual([4, 2, null].map((id) => id));
    expect(at()).toEqual([3, 4, true, false]);
    expect(await previous()).toBe(4);
    expect(host.current()).toBe(4);
  });
  it('keeps its place when an edit removes the row from the filter or moves it in the sort order', async () => {
    const { host, next, settle, at } = await setup((h) => { h.sort.set(descending); h.filters.set([{ column: 'open', operator: 'in', value: [true] }]); });
    expect([await next(), await next()]).toEqual([3, 1]);
    host.change(1, { open: false });
    await settle();
    expect(host.grid().navigation().row).toMatchObject({ id: 1, open: false });
    expect(at()).toEqual([1, 4, true, true]);
    expect(await next()).toBe(4);
    host.change(4, { amount: 99 });
    await settle();
    expect(await next()).toBe(2);
  });
  it('uses the new order after another sort or filter', async () => {
    const { host, next, settle, at } = await setup((h) => h.sort.set(descending));
    await next();
    host.sort.set([{ column: 'amount', direction: 'asc' }]);
    await settle();
    expect(at()).toEqual([3, 4, true, false]);
  });
  it('skips deleted rows and continues after a deleted current row', async () => {
    const { host, next, settle, at } = await setup();
    await next();
    await next();
    host.rows.update((rows) => rows.filter((row) => row.id !== 2 && row.id !== 3));
    await settle();
    expect(at()).toEqual([-1, 2, true, true]);
    expect(await next()).toBe(4);
  });
  it('turns the page, and goes to the page of a row the application sets', async () => {
    const { host, next, settle } = await setup((h) => h.size.set(2));
    expect([await next(), await next(), await next()]).toEqual([1, 2, 3]);
    expect(host.page()).toBe(1);
    host.current.set(1);
    await settle();
    expect(host.page()).toBe(0);
    expect(await next()).toBe(2);
  });
  it('visits only expanded rows in a tree', async () => {
    const { host, next, settle } = await setup((h) => { h.change(2, { parent: 1 }); h.tree.set({ parentId: (row) => row.parent }); });
    expect([await next(), await next()]).toEqual([1, 3]);
    host.current.set(1);
    host.grid().expandAll();
    await settle();
    expect(await next()).toBe(2);
  });
  it('moves the selection along in single mode', async () => {
    const { host, next } = await setup((h) => h.mode.set('single'));
    await next();
    await next();
    expect([...host.selected()]).toEqual([2]);
  });
  it('gets the next page from a server, and stays put when that fails', async () => {
    let fail = false;
    const make = (page: number) => [1, 2].map((n) => ({ id: page * 2 + n, amount: 0, open: true }));
    const { host, next, previous, settle, at } = await setup((h) => {
      h.size.set(2);
      h.source.set({ mode: 'pages', load: ({ page }) => (fail ? Promise.reject(new Error('503')) : Promise.resolve({ rows: make(page), total: 4 })) });
    });
    expect([await next(), await next()]).toEqual([1, 2]);
    fail = true;
    expect(await next()).toBeNull();
    fail = false;
    host.grid()['remote'].retry();
    await settle();
    expect([host.current(), host.page()]).toEqual([2, 0]);
    expect(await next()).toBe(3);
    expect(at()).toEqual([2, 4, true, true]);
    expect(await previous()).toBe(2);
  });
  it('loads more from a server with a cursor until the end', async () => {
    const { next, at } = await setup((h) =>
      h.source.set({ mode: 'cursor', load: ({ after }) => Promise.resolve({ rows: [{ id: Number(after ?? 0) + 1, amount: 0, open: true }], next: Number(after ?? 0) < 2 ? Number(after ?? 0) + 1 : null }) }));
    expect([await next(), await next(), await next(), await next()]).toEqual([1, 2, 3, null]);
    expect(at()).toEqual([2, 3, true, false]);
  });
});
