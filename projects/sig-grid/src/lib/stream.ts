import { afterNextRender, assertInInjectionContext, DestroyRef, inject, Signal, signal, WritableSignal } from '@angular/core';
import { defer, ObservableInput, Subscription } from 'rxjs';
import { RowId } from './types';

/** One message from the server. An empty message only tells that the connection works. */
export interface RowChange<T> {
  /** New and changed rows. A known id replaces the row in place. */
  rows?: readonly T[];
  removed?: readonly RowId[];
  /** Forget all rows first. Send this with the first message after connecting if the server starts over with a full list. */
  reset?: boolean;
}

export type StreamStatus = 'connecting' | 'open' | 'reconnecting' | 'closed' | 'error';

export interface StreamOptions<T> {
  /** The same signal as `[(rows)]` of the grid. */
  rows: WritableSignal<readonly T[]>;
  /** Opens the connection: an Observable, an async generator or another async iterable. Stop when `signal` aborts. */
  open: (signal: AbortSignal) => ObservableInput<RowChange<T>>;
  /** The `id` field by default, as in the grid. */
  rowId?: (row: T) => RowId;
  /** Where new rows go. 'last' by default. */
  newest?: 'first' | 'last';
  /** Keeps at most this many rows and drops the oldest, for a list without an end. */
  limit?: number;
  /** Messages are collected for this many ms and shown together. 100 by default. */
  interval?: number;
  /** Reconnects after an error, waiting 1 to 30 seconds. True by default. */
  retry?: boolean;
}

export interface RowStream {
  /** 'open' from the first message on, 'closed' when the server finished or after `close()`. */
  readonly status: Signal<StreamStatus>;
  /** The last error, or null once connected again. */
  readonly error: Signal<unknown>;
  readonly paused: Signal<boolean>;
  /** Number of rows that changed while paused. */
  readonly waiting: Signal<number>;
  /** Freezes the list. The connection stays open and changes are kept for later. */
  pause(): void;
  resume(): void;
  /** Connects again now, for example after `close()` or with another query. */
  reconnect(): void;
  close(): void;
}

/** Keeps `rows` up to date from a streaming server. Call it where `inject()` works, such as in a field of a component. */
export function streamRows<T>(options: StreamOptions<T>): RowStream {
  assertInInjectionContext(streamRows);
  const { rows, open, newest = 'last', limit = Infinity, interval = 100, retry = true } = options;
  const id = options.rowId ?? ((row: T) => (row as { id: RowId }).id);
  const status = signal<StreamStatus>('connecting');
  const error = signal<unknown>(null);
  const paused = signal(false);
  const waiting = signal(0);
  let changed = new Map<RowId, T>();
  let removed = new Set<RowId>();
  let reset = false;
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  let subscription: Subscription | undefined;
  let controller: AbortController | undefined;

  const flush = () => {
    clearTimeout(flushTimer);
    flushTimer = undefined;
    if (paused() || (!changed.size && !removed.size && !reset)) return;
    const base = reset ? [] : removed.size ? rows().filter((row) => !removed.has(id(row))) : rows();
    const next = base.map((row) => {
      const key = id(row);
      const update = changed.get(key);
      if (update === undefined) return row;
      changed.delete(key);
      return update;
    });
    // What is left is new.
    const added = [...changed.values()];
    const all = newest === 'first' ? [...added.reverse(), ...next] : [...next, ...added];
    rows.set(all.length <= limit ? all : newest === 'first' ? all.slice(0, limit) : all.slice(-limit));
    changed = new Map();
    removed = new Set();
    reset = false;
    waiting.set(0);
  };

  /** Limits the memory while paused: new rows that would drop off the list anyway are not kept. */
  const trim = () => {
    const known = new Set(reset ? [] : rows().map(id));
    const fresh = [...changed.keys()].filter((key) => !known.has(key));
    for (const key of fresh.slice(0, Math.max(0, fresh.length - limit))) changed.delete(key);
  };

  const receive = (message: RowChange<T>) => {
    if (message.reset) {
      changed.clear();
      removed.clear();
      reset = true;
    }
    for (const key of message.removed ?? []) {
      changed.delete(key);
      removed.add(key);
    }
    for (const row of message.rows ?? []) changed.set(id(row), row);
    if (paused()) {
      if (changed.size > 3 * limit) trim();
      waiting.set(changed.size + removed.size);
    } else flushTimer ??= setTimeout(flush, interval);
  };

  const disconnect = () => {
    clearTimeout(retryTimer);
    controller?.abort();
    subscription?.unsubscribe();
  };

  const connect = () => {
    disconnect();
    const { signal: abort } = (controller = new AbortController());
    subscription = defer(() => open(abort)).subscribe({
      next: (message) => {
        attempts = 0;
        status.set('open');
        error.set(null);
        receive(message);
      },
      complete: () => {
        flush();
        status.set('closed');
      },
      error: (reason: unknown) => {
        // An aborted request also ends with an error, but that was intended.
        if (abort.aborted) return;
        flush();
        error.set(reason);
        status.set(retry ? 'reconnecting' : 'error');
        if (!retry) return;
        // Partly random, so that not all clients return at the same moment after a restart of the server.
        const wait = Math.min(30_000, 1000 * 2 ** attempts++);
        retryTimer = setTimeout(connect, wait / 2 + (Math.random() * wait) / 2);
      },
    });
  };

  // Only in the browser: during server-side rendering a stream would never let the page finish.
  let destroyed = false;
  let started = false;
  afterNextRender(() => {
    if (!destroyed && !started && status() !== 'closed') {
      started = true;
      connect();
    }
  });
  inject(DestroyRef).onDestroy(() => {
    destroyed = true;
    disconnect();
    clearTimeout(flushTimer);
  });

  return {
    status: status.asReadonly(),
    error: error.asReadonly(),
    paused: paused.asReadonly(),
    waiting: waiting.asReadonly(),
    pause: () => {
      flush();
      paused.set(true);
    },
    resume: () => {
      paused.set(false);
      flush();
    },
    reconnect: () => {
      started = true;
      attempts = 0;
      status.set('connecting');
      connect();
    },
    close: () => {
      disconnect();
      flush();
      status.set('closed');
    },
  };
}

/** Reads a response with one JSON object per line (NDJSON) while it is still arriving. */
export async function* readNdjson<T>(response: Response): AsyncGenerator<T, void, undefined> {
  if (!response.ok || !response.body) throw new Error(`Stream failed with HTTP status ${response.status}`);
  const reader = response.body.getReader();
  // Keeps the first bytes of a character that is split over two chunks.
  const decoder = new TextDecoder();
  let rest = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      const lines = (rest + decoder.decode(value, { stream: !done })).split('\n');
      rest = done ? '' : lines.pop()!;
      for (const line of lines) if (line.trim()) yield JSON.parse(line) as T;
      if (done) return;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
