import { Component, computed, signal } from '@angular/core';
import { defineColumns, PivotConfig, SignalGrid } from 'sig-grid';
import { createInvoices, Invoice, invoiceColumns } from './data';

@Component({
  selector: 'app-pivot',
  imports: [SignalGrid],
  template: `
    <sg-grid label="Amount per group" [rows]="rows" [columns]="columns" [pivot]="pivot()" exportName="pivot">
      <label sgToolbar>Rows
        <select (change)="group.set($any($event.target).value)">
          <option value="country,city">Country, city</option><option value="category,status">Category, status</option><option value="city">City</option>
        </select>
      </label>
      <label sgToolbar>Columns
        <select (change)="split.set($any($event.target).value)">
          <option value="category">Category</option><option value="status">Status</option><option value="year">Year</option><option value="">None</option>
        </select>
      </label>
      <label sgToolbar>Value
        <select (change)="aggregate.set($any($event.target).value)">
          <option value="sum">Sum</option><option value="avg">Average</option><option value="count">Count</option><option value="max">Highest</option>
        </select>
      </label>
    </sg-grid>
  `,
})
export class Pivot {
  readonly rows = createInvoices(20_000);
  readonly columns = defineColumns<Invoice>([
    ...invoiceColumns,
    { id: 'year', hidden: true, value: (i) => i.due.slice(0, 4), header: { en: 'Year', nl: 'Jaar', de: 'Jahr', fr: 'Année', ar: 'السنة' } },
  ]);
  readonly group = signal('country,city');
  readonly split = signal('category');
  readonly aggregate = signal<'sum' | 'avg' | 'count' | 'max'>('sum');
  readonly pivot = computed<PivotConfig>(() => ({
    rows: this.group().split(','),
    columns: this.split() ? [this.split()] : [],
    values: [{ column: 'amount', aggregate: this.aggregate() }],
  }));
}
