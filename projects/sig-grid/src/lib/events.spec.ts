import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SignalGrid } from './grid';
import { Column, DataError, DataLoad, DataSource, RowId, RowSelection, SelectionMode } from './types';

interface Row { id: number; name: string }

@Component({
  imports: [SignalGrid],
  template: `
    <sg-grid
      [(rows)]="rows" [columns]="columns" [source]="source()" [selection]="mode()" [(selected)]="selected" [canSelect]="canSelect"
      [(search)]="search" [pageSize]="size()" locale="en"
      (rowSelection)="selections.push($event)" (dataLoad)="loads.push($event)" (dataError)="errors.push($event)"
    />`,
})
class Host {
  readonly grid = viewChild.required<SignalGrid<Row>>(SignalGrid);
  readonly rows = signal<readonly Row[]>(['Ann', 'Bob', 'Cas', 'Dee'].map((name, i) => ({ id: i + 1, name })));
  readonly columns: Column<Row>[] = [{ id: 'name' }];
  readonly source = signal<DataSource<Row> | undefined>(undefined);
  readonly mode = signal<SelectionMode>('multiple');
  readonly selected = signal<ReadonlySet<RowId>>(new Set());
  readonly search = signal('');
  readonly size = signal(0);
  readonly canSelect = (row: Row) => row.name !== 'Dee';
  readonly selections: RowSelection<Row>[] = [];
  readonly loads: DataLoad<Row>[] = [];
  readonly errors: DataError[] = [];
}

describe('selection and events', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as any;
    globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  });
  async function setup(change: (host: Host) => void = () => {}) {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    change(host);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const settle = async () => { await new Promise((r) => setTimeout(r)); await fixture.whenStable(); };
    await settle();
    const click = async (id: number, init: MouseEventInit = {}, target = 'input.sg-select') => {
      element.querySelector(`[data-row="${id}"] ${target}`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
      await settle();
    };
    return { host, element, settle, click, ids: () => [...host.selected()] };
  }
  const names = (rows: readonly Row[]) => rows.map((row) => row.name);

  it('reports what was selected and deselected', async () => {
    const { host, click } = await setup();
    await click(1);
    await click(2);
    await click(1);
    expect(host.selections.map((s) => [names(s.rows), names(s.added), names(s.removed)])).toEqual([
      [['Ann'], ['Ann'], []], [['Ann', 'Bob'], ['Bob'], []], [['Bob'], [], ['Ann']],
    ]);
  });
  it('selects a range with Shift, without rows that may not be selected', async () => {
    const { host, click, ids } = await setup();
    await click(2);
    await click(4, { shiftKey: true }, '.sg-cell');
    expect(ids()).toEqual([2, 3]);
    expect(host.selections).toHaveLength(2);
  });
  it('replaces the selection in single mode, by clicking the row', async () => {
    const { host, element, click, ids } = await setup((h) => h.mode.set('single'));
    expect(element.querySelector('.sg-select')).toBeNull();
    await click(1, {}, '.sg-cell');
    await click(2, {}, '.sg-cell');
    await click(4, {}, '.sg-cell');
    expect(ids()).toEqual([2]);
    expect(names(host.selections[1].removed)).toEqual(['Ann']);
  });
  it('selects all matches on all pages and keeps the selection when the search changes', async () => {
    const { host, settle, ids } = await setup((h) => h.size.set(1));
    host.grid().selectAll();
    expect(ids()).toEqual([1, 2, 3]);
    host.search.set('Ann');
    await settle();
    expect(ids()).toEqual([1, 2, 3]);
    host.grid().clearSelection();
    expect(names(host.selections[1].removed)).toEqual(['Ann', 'Bob', 'Cas']);
  });
  it('does nothing without a selection mode', async () => {
    const { host, element, click, ids } = await setup((h) => h.mode.set('none'));
    await click(1, { ctrlKey: true }, '.sg-cell');
    host.grid().selectAll();
    expect(ids()).toEqual([]);
    expect(element.querySelector('[aria-selected]')).toBeNull();
  });
  it('does not emit when the application sets the selection', async () => {
    const { host, element, settle } = await setup();
    host.selected.set(new Set([2]));
    await settle();
    expect(element.querySelector('[data-row="2"]')!.getAttribute('aria-selected')).toBe('true');
    expect(host.selections).toEqual([]);
  });
  it('leaves deleted rows out of the count and the event', async () => {
    const { host, element, settle, click } = await setup();
    await click(1);
    await click(2);
    host.rows.update((rows) => rows.slice(1));
    await settle();
    expect(element.querySelector('.sg-count')!.textContent).toBe('Selected: 1');
    await click(3);
    expect(names(host.selections[2].rows)).toEqual(['Bob', 'Cas']);
  });
  it('reports loaded data and errors from a server', async () => {
    let fail = false;
    const failure = new Error('503');
    const { host, settle } = await setup((h) =>
      h.source.set({ mode: 'pages', load: () => (fail ? Promise.reject(failure) : Promise.resolve({ rows: [{ id: 9, name: 'Eve' }], total: 1 })) }));
    expect(host.loads).toEqual([{ rows: [{ id: 9, name: 'Eve' }], total: 1, appended: false }]);
    fail = true;
    host.size.set(50);
    await settle();
    expect(host.errors).toEqual([{ error: failure }]);
  });
});
