import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { SignalGrid } from './grid';
import { Column, DataSource, LoadRequest, LoadResult } from './types';

interface Row { id: number; name: string }
const make = (from: number, count: number): Row[] => Array.from({ length: count }, (_, i) => ({ id: from + i, name: `Row ${from + i}` }));

@Component({
  imports: [SignalGrid],
  template: `<sg-grid [(rows)]="rows" [columns]="columns" [source]="source()" [(search)]="search" [(page)]="page" [(pageSize)]="size" locale="en" />`,
})
class Host {
  readonly rows = signal<readonly Row[]>([]);
  readonly columns: Column<Row>[] = [{ id: 'name', editable: true }];
  readonly source = signal<DataSource<Row> | undefined>(undefined);
  readonly search = signal('');
  readonly page = signal(0);
  readonly size = signal(0);
}

describe('grid with a server', () => {
  beforeAll(() => {
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as any;
    globalThis.matchMedia ??= (() => ({ matches: false })) as any;
  });
  async function setup(change: (host: Host) => void) {
    const fixture = TestBed.createComponent(Host);
    change(fixture.componentInstance);
    await fixture.whenStable();
    const settle = async (ms = 0) => { await new Promise((r) => setTimeout(r, ms)); await fixture.whenStable(); };
    await settle();
    return { host: fixture.componentInstance, element: fixture.nativeElement as HTMLElement, settle };
  }

  it('uses the last id as after and stops at an incomplete block', async () => {
    const after: unknown[] = [];
    const { host, settle } = await setup((h) => {
      h.size.set(10);
      h.source.set({ mode: 'cursor', load: (r) => { after.push(r.after); const start = Number(r.after ?? 0) + 1; return of({ rows: make(start, start > 20 ? 5 : 10) }); } });
    });
    await settle(20);
    expect(after).toEqual([null, 10, 20]);
    expect(host.rows()).toHaveLength(25);
  });
  it('follows tokens until next is null and skips duplicate rows', async () => {
    const pages: Record<string, LoadResult<Row>> = { null: { rows: make(1, 5), next: 'b' }, b: { rows: make(5, 5), next: 'c' }, c: { rows: make(10, 1), next: null } };
    const { host, settle } = await setup((h) => h.source.set({ mode: 'cursor', load: (r) => Promise.resolve(pages[String(r.after)]) }));
    await settle(20);
    expect(host.rows().map((r) => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
  it('does not keep loading on a repeated token', async () => {
    const load = vi.fn(() => of({ rows: make(1, 5), next: 'x' }));
    const { settle } = await setup((h) => h.source.set({ mode: 'cursor', load }));
    await settle(50);
    expect(load.mock.calls.length).toBeLessThanOrEqual(2);
  });
  it('ignores an old response that arrives later', async () => {
    const answers: Record<string, Subject<LoadResult<Row>>> = { '': new Subject(), newer: new Subject() };
    const { host, settle } = await setup((h) => h.source.set({ mode: 'pages', load: (r) => answers[r.search] }));
    host.search.set('newer');
    await settle(300);
    expect(answers[''].observed).toBe(false);
    answers['newer'].next({ rows: make(100, 1), total: 1 });
    answers[''].next({ rows: make(1, 1), total: 1 });
    await settle();
    expect(host.rows()[0].id).toBe(100);
  });
  it('goes to page 1 with a single request on a new search', async () => {
    const requests: LoadRequest[] = [];
    const { host, settle } = await setup((h) => { h.size.set(10); h.source.set({ mode: 'pages', load: (r) => { requests.push(r); return of({ rows: make(1, 10), total: 100 }); } }); });
    host.page.set(4);
    await settle();
    host.search.set('x');
    await settle(300);
    expect(requests.map((r) => [r.page, r.search])).toEqual([[0, ''], [4, ''], [0, 'x']]);
  });
  it('shows an error and retries', async () => {
    let fail = true;
    const { element, host, settle } = await setup((h) => h.source.set({ mode: 'pages', load: () => (fail ? Promise.reject(new Error('503')) : Promise.resolve({ rows: make(1, 2), total: 2 })) }));
    expect(element.querySelector('[role=alert]')!.textContent).toContain('Loading failed');
    fail = false;
    element.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    await settle();
    expect(host.rows()).toHaveLength(2);
  });
  it('reports duplicate column ids', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.columns.push({ id: 'name' });
    expect(() => fixture.detectChanges()).toThrow('more than once');
  });
});
