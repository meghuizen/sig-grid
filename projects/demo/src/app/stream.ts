import { Component, signal } from '@angular/core';
import { readNdjson, RowChange, SignalGrid, streamRows } from 'sig-grid';
import { Payment, paymentColumns, PaymentServer } from './payments';

/** Set this to use a real server, as the browser tests do. */
const streamUrl = (globalThis as { streamUrl?: string }).streamUrl;

@Component({
  selector: 'app-stream',
  imports: [SignalGrid],
  template: `
    <sg-grid label="Payments" [(rows)]="rows" [columns]="columns" exportName="payments">
      <button sgToolbar type="button" (click)="stream.paused() ? stream.resume() : stream.pause()">
        {{ stream.paused() ? 'Resume (' + stream.waiting() + ')' : 'Pause' }}
      </button>
      <button sgToolbar type="button" (click)="server.drop()">Break the connection</button>
      <span sgToolbar role="status" aria-label="Connection">{{ stream.status() }}</span>
    </sg-grid>
  `,
})
export class Stream {
  readonly columns = paymentColumns;
  readonly rows = signal<readonly Payment[]>([]);
  readonly server = new PaymentServer();
  readonly stream = streamRows<Payment>({
    rows: this.rows,
    newest: 'first',
    limit: 1000,
    open: async function* (this: Stream, signal: AbortSignal) {
      const response = streamUrl ? await fetch(streamUrl, { signal }) : this.server.connect(signal);
      yield* readNdjson<RowChange<Payment>>(response);
    }.bind(this),
  });
}
