import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { readNdjson, RowChange, RowStream, StreamOptions, streamRows } from './stream';

interface Row { id: number; name: string }
const row = (id: number, name = `n${id}`): Row => ({ id, name });

describe('streamRows', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  function setup(options: Partial<StreamOptions<Row>> = {}) {
    const rows = signal<readonly Row[]>([]);
    const connections: Subject<RowChange<Row>>[] = [];
    const aborts: AbortSignal[] = [];
    const open = (abort: AbortSignal) => { aborts.push(abort); connections.push(new Subject()); return connections.at(-1)!; };
    const stream: RowStream = TestBed.runInInjectionContext(() => streamRows({ rows, open, ...options }));
    TestBed.tick();
    const send = (change: RowChange<Row>) => connections.at(-1)!.next(change);
    return { rows, stream, connections, aborts, send, names: () => rows().map((r) => r.name), wait: (ms = 100) => vi.advanceTimersByTime(ms) };
  }

  it('adds, replaces and removes rows, and shows messages together', () => {
    const { rows, stream, send, names, wait } = setup();
    expect(stream.status()).toBe('connecting');
    send({ rows: [row(1), row(2)] });
    const before = rows();
    send({ rows: [row(1, 'changed'), row(3)], removed: [2] });
    expect(rows()).toBe(before);
    wait();
    expect(names()).toEqual(['changed', 'n3']);
    expect(stream.status()).toBe('open');
    const [first] = rows();
    send({ rows: [row(3, 'x')] });
    wait();
    // Untouched rows stay the same object, so the grid does not calculate them again.
    expect(rows()[0]).toBe(first);
    expect(names()).toEqual(['changed', 'x']);
  });
  it('puts the newest first and drops the oldest above the limit', () => {
    const { send, names, wait } = setup({ newest: 'first', limit: 3 });
    send({ rows: [row(1), row(2), row(3)] });
    wait();
    send({ rows: [row(4), row(2, 'two')] });
    wait();
    expect(names()).toEqual(['n4', 'n3', 'two']);
  });
  it('keeps the last rows above the limit when the newest are last', () => {
    const { send, names, wait } = setup({ limit: 2 });
    send({ rows: [row(1), row(2), row(3)] });
    wait();
    expect(names()).toEqual(['n2', 'n3']);
  });
  it('holds changes while paused, without using ever more memory', () => {
    const { stream, send, names, wait } = setup({ limit: 2 });
    send({ rows: [row(1), row(2)] });
    wait();
    stream.pause();
    send({ rows: [row(1, 'one')] });
    for (let i = 3; i < 100; i++) send({ rows: [row(i)] });
    wait(1000);
    expect(names()).toEqual(['n1', 'n2']);
    expect(stream.waiting()).toBeLessThanOrEqual(6);
    stream.resume();
    expect(names()).toEqual(['n98', 'n99']);
    expect(stream.waiting()).toBe(0);
  });
  it('reconnects after an error, keeps the rows, and starts over when the server says so', () => {
    const { stream, connections, send, names, wait } = setup();
    send({ rows: [row(1), row(2)] });
    connections[0].error(new Error('gone'));
    expect(stream.status()).toBe('reconnecting');
    expect(names()).toEqual(['n1', 'n2']);
    wait(1000);
    connections[1].error(new Error('still gone'));
    wait(999);
    expect(connections).toHaveLength(2);
    wait(1001);
    expect(connections).toHaveLength(3);
    send({ reset: true, rows: [row(2), row(3)] });
    wait();
    expect(names()).toEqual(['n2', 'n3']);
    expect([stream.status(), stream.error()]).toEqual(['open', null]);
  });
  it('does not reconnect after the end, after close or without retry', () => {
    const ended = setup();
    ended.connections[0].complete();
    ended.wait(60_000);
    expect([ended.stream.status(), ended.connections.length]).toEqual(['closed', 1]);
    ended.stream.reconnect();
    expect(ended.connections).toHaveLength(2);
    ended.stream.close();
    expect([ended.stream.status(), ended.aborts[1].aborted]).toEqual(['closed', true]);
    const failed = setup({ retry: false });
    failed.connections[0].error(new Error('no'));
    failed.wait(60_000);
    expect([failed.stream.status(), failed.connections.length]).toEqual(['error', 1]);
  });
  it('closes the connection when the component is destroyed', () => {
    const { aborts, connections } = setup();
    TestBed.resetTestingModule();
    expect(aborts[0].aborted).toBe(true);
    expect(connections[0].observed).toBe(false);
  });
});

describe('readNdjson', () => {
  const respond = (chunks: Uint8Array[], status = 200) =>
    new Response(new ReadableStream({ start(c) { for (const chunk of chunks) c.enqueue(chunk); c.close(); } }), { status });
  const collect = async (response: Response) => { const all: unknown[] = []; for await (const item of readNdjson(response)) all.push(item); return all; };

  it('reads lines and characters that are split over chunks', async () => {
    const bytes = new TextEncoder().encode('{"name":"Café"}\r\n\n{"name":"日本"}');
    expect(await collect(respond([...bytes].map((byte) => Uint8Array.of(byte))))).toEqual([{ name: 'Café' }, { name: '日本' }]);
  });
  it('fails on an error status and on half a line', async () => {
    await expect(collect(respond([], 503))).rejects.toThrow('503');
    await expect(collect(respond([new TextEncoder().encode('{"na')]))).rejects.toThrow();
  });
});
