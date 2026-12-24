import { Component, DestroyRef, inject, signal } from '@angular/core';
import { SignalGrid } from 'sig-grid';
import { createStocks, random, Stock, stockColumns, trade } from './data';

@Component({
  selector: 'app-live',
  imports: [SignalGrid],
  template: `
    <sg-grid label="Stock prices" [(rows)]="rows" [columns]="columns" [pageSize]="50">
      <button sgToolbar type="button" (click)="running.set(!running())">{{ running() ? 'Pause' : 'Resume' }}</button>
    </sg-grid>
  `,
})
export class Live {
  readonly columns = stockColumns;
  readonly rows = signal<readonly Stock[]>(createStocks(5000));
  readonly running = signal(true);

  constructor() {
    const next = random(3);
    // Five times per second, 10% of the stocks are traded.
    const timer = setInterval(() => {
      if (!this.running()) return;
      this.rows.update((rows) => rows.map((stock) => (next() < 0.1 ? trade(stock, next) : stock)));
    }, 200);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
