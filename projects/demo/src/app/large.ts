import { Component, signal } from '@angular/core';
import { CellEdit, GridCell, SignalGrid } from 'sig-grid';
import { createInvoices, Invoice, invoiceColumns } from './data';

@Component({
  selector: 'app-large',
  imports: [SignalGrid, GridCell],
  template: `
    <sg-grid label="Invoices" [(rows)]="rows" [columns]="columns" exportName="invoices" [movable]="true" (cellEdit)="last.set($event)">
      <select sgToolbar aria-label="Number of rows" (change)="load(+$any($event.target).value)">
        @for (size of sizes; track size) { <option [value]="size" [selected]="size === 100000">{{ size.toLocaleString('en') }}</option> }
      </select>
      <ng-template sgCell="country" [sgCellOf]="rows()" let-row><strong>{{ row.country }}</strong></ng-template>
    </sg-grid>
    <output hidden data-testid="edit">{{ last()?.column }}={{ last()?.value }}</output>
  `,
})
export class Large {
  readonly sizes = [1000, 10_000, 100_000];
  readonly columns = invoiceColumns;
  readonly rows = signal<readonly Invoice[]>(createInvoices(100_000));
  readonly last = signal<CellEdit<Invoice> | null>(null);

  load(count: number) {
    this.rows.set(createInvoices(count));
  }
}
