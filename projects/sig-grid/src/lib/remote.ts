import { computed, DestroyRef, effect, inject, signal, Signal, untracked, WritableSignal } from '@angular/core';
import { from, take } from 'rxjs';
import { DataLoad, DataSource, LoadRequest, LoadResult, RowId } from './types';

type Query = Omit<LoadRequest, 'after' | 'page'>;
const START = { after: null, done: false };

function run<T>(source: DataSource<T>, request: LoadRequest, abort: AbortSignal): Promise<LoadResult<T>> {
  return new Promise((resolve, reject) => {
    const subscription = from(source.load(request, abort))
      .pipe(take(1))
      .subscribe({ next: resolve, error: reject });
    abort.addEventListener('abort', () => subscription.unsubscribe());
  });
}

/** Where the next block starts: the server's token, or otherwise the last id. */
function nextPosition(result: LoadResult<any>, limit: number, id: (row: any) => RowId) {
  if (result.next !== undefined) return { after: result.next, done: result.next === null };
  const last = result.rows.at(-1);
  return { after: last === undefined ? null : id(last), done: result.rows.length < limit };
}

/** Loads data from a DataSource into `rows`. At most one request runs at a time. */
export function createRemote<T>(options: {
  source: Signal<DataSource<T> | undefined>;
  query: Signal<Query>;
  page: Signal<number>;
  rows: WritableSignal<readonly T[]>;
  id: Signal<(row: T) => RowId>;
  onLoad: (load: DataLoad<T>) => void;
  onError: (error: unknown) => void;
}) {
  const { source, query, page, rows, id } = options;
  const loading = signal(false);
  const error = signal(false);
  const total = signal<number | null>(null);
  const position = signal<{ after: string | number | null; done: boolean }>(START);
  const destroyed = new AbortController();
  inject(DestroyRef).onDestroy(() => destroyed.abort());
  let controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSearch: string | undefined;

  const load = async (append: boolean) => {
    const from = source();
    if (!from) return;
    controller.abort();
    const { signal: abort } = (controller = new AbortController());
    const { after } = append ? position() : START;
    loading.set(true);
    error.set(false);
    let loaded: LoadResult<T>;
    try {
      const result = (loaded = await run(from, { ...query(), page: page(), after }, abort));
      if (abort.aborted) return;
      const next = nextPosition(result, query().limit, id());
      if (append) {
        // If the data shifts between two blocks, a row can arrive twice.
        const known = new Set(rows().map(id()));
        const fresh = result.rows.filter((row) => !known.has(id()(row)));
        rows.update((current) => [...current, ...fresh]);
        // Same token returned: stop instead of loading forever.
        if (next.after === after) next.done = true;
      } else rows.set(result.rows);
      total.set(result.total ?? null);
      position.set(next);
      loading.set(false);
    } catch (reason) {
      if (abort.aborted) return;
      error.set(true);
      loading.set(false);
      options.onError(reason);
      return;
    }
    // Outside the try, so that an error in a handler of the application does not look like a failed request.
    options.onLoad({ rows: loaded.rows, total: loaded.total ?? null, appended: append });
  };

  effect((onCleanup) => {
    const active = source();
    const { search } = query();
    if (active?.mode === 'pages') page();
    if (!active) return;
    // Only delay typing; sorting, filtering and paging are immediate.
    const wait = lastSearch !== undefined && lastSearch !== search ? 250 : 0;
    lastSearch = search;
    untracked(() => {
      controller.abort();
      loading.set(true);
      if (wait) timer = setTimeout(() => load(false), wait);
      else load(false);
    });
    onCleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
  });

  return {
    loading: loading.asReadonly(),
    error: error.asReadonly(),
    total: total.asReadonly(),
    hasMore: computed(() => source()?.mode === 'cursor' && !position().done),
    loadMore: () => {
      if (!loading() && !error() && !position().done) load(true);
    },
    retry: () => load(source()?.mode === 'cursor' && position().after !== null && rows().length > 0),
    /** All rows for the current query, block by block. For export. */
    async loadAll(): Promise<readonly T[]> {
      const active = source()!;
      const request = { ...query(), limit: active.exportLimit ?? query().limit };
      const all = new Map<RowId, T>();
      let after: string | number | null = null;
      for (let p = 0; ; p++) {
        const result = await run(active, { ...request, page: p, after }, destroyed.signal);
        destroyed.signal.throwIfAborted();
        for (const row of result.rows) all.set(id()(row), row);
        const next = nextPosition(result, request.limit, id());
        const done =
          active.mode === 'pages'
            ? result.rows.length === 0 || (result.total === undefined ? result.rows.length < request.limit : all.size >= result.total)
            : next.done || next.after === after;
        if (done) return [...all.values()];
        after = next.after;
      }
    },
  };
}
