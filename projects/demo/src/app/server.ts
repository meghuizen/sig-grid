import { Component, computed, signal } from '@angular/core';
import { DataSource, LoadRequest, LoadResult, SignalGrid } from 'sig-grid';
import { createInvoices, Invoice, invoiceColumns } from './data';

/** Simulated API over 25,000 rows. In a real app this is an HttpClient call. */
class InvoiceApi {
  private readonly all = createInvoices(25_000);
  failNext = false;

  private async find(request: LoadRequest, signal: AbortSignal): Promise<Invoice[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    signal.throwIfAborted();
    if (this.failNext) {
      this.failNext = false;
      throw new Error('503');
    }
    const text = request.search.toLowerCase();
    const found = this.all.filter(
      (m) =>
        (!text || `${m.name} ${m.number} ${m.city}`.toLowerCase().includes(text)) &&
        request.filters.every((f) => f.operator !== 'in' || f.value.includes(m[f.column as keyof Invoice])),
    );
    const [key] = request.sort;
    if (key) {
      const sign = key.direction === 'asc' ? 1 : -1;
      const read = (m: Invoice) => m[key.column as keyof Invoice] ?? '';
      found.sort((a, b) => (read(a) < read(b) ? -sign : read(a) > read(b) ? sign : a.id - b.id));
    }
    return found;
  }

  async page(request: LoadRequest, signal: AbortSignal): Promise<LoadResult<Invoice>> {
    const found = await this.find(request, signal);
    const start = request.page * request.limit;
    return { rows: found.slice(start, start + request.limit), total: found.length };
  }

  /** Without `next` the grid uses the last id as `after`. */
  async afterId(request: LoadRequest, signal: AbortSignal): Promise<LoadResult<Invoice>> {
    const found = await this.find(request, signal);
    const start = request.after === null ? 0 : found.findIndex((m) => m.id === request.after) + 1;
    return { rows: found.slice(start, start + request.limit) };
  }

  /** An opaque token, as most search engines return. */
  async token(request: LoadRequest, signal: AbortSignal): Promise<LoadResult<Invoice>> {
    const found = await this.find(request, signal);
    const start = request.after === null ? 0 : Number(atob(String(request.after)));
    const end = start + request.limit;
    return { rows: found.slice(start, end), total: found.length, next: end < found.length ? btoa(String(end)) : null };
  }
}

@Component({
  selector: 'app-server',
  imports: [SignalGrid],
  template: `
    <sg-grid label="Invoices from the server" [columns]="columns" [source]="source()" exportName="server">
      <select sgToolbar aria-label="Loading method" (change)="mode.set($any($event.target).value)">
        <option value="afterId">After-id</option><option value="token">Token</option><option value="page">Pages</option>
      </select>
      <button sgToolbar type="button" (click)="api.failNext = true">Make the next request fail</button>
    </sg-grid>
  `,
})
export class Server {
  readonly api = new InvoiceApi();
  readonly columns = invoiceColumns;
  readonly mode = signal<'afterId' | 'token' | 'page'>('afterId');
  readonly source = computed<DataSource<Invoice>>(() => {
    const mode = this.mode();
    return { mode: mode === 'page' ? 'pages' : 'cursor', exportLimit: 5000, load: (request, signal) => this.api[mode](request, signal) };
  });
}
