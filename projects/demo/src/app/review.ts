import { Component, computed, signal, viewChild } from '@angular/core';
import { Filter, RowId, SignalGrid, SortKey } from 'sig-grid';
import { createInvoices, Invoice, invoiceColumns, statuses } from './data';

/** A detail screen of the application itself, which goes through the rows as the user filtered and sorted them. */
@Component({
  selector: 'app-review',
  imports: [SignalGrid],
  template: `
    <!-- Hidden instead of removed: the grid knows the order of the rows. -->
    <sg-grid
      #grid label="Invoices to review" [style.display]="editing() ? 'none' : null"
      [(rows)]="rows" [columns]="columns" [(filters)]="filters" [(sort)]="sort" [(currentRow)]="current" [pageSize]="25" [details]="false"
      (rowOpen)="editing.set(true)"
    >
      <button sgToolbar type="button" [disabled]="!invoice()" (click)="editing.set(true)">Review</button>
    </sg-grid>

    @if (editing() && invoice(); as invoice) {
      <section aria-label="Review invoice">
        <div class="bar">
          <button type="button" (click)="editing.set(false)">Back to list</button>
          <button type="button" [disabled]="!position().hasPrevious" (click)="grid.previousRow()">Previous</button>
          <span role="status">{{ position().index + 1 }} of {{ position().count }}</span>
          <button type="button" [disabled]="!position().hasNext" (click)="grid.nextRow()">Next</button>
        </div>
        <h2>{{ invoice.number }}: {{ invoice.name }}</h2>
        <p>{{ invoice.city }}, due {{ invoice.due }}</p>
        <label>Amount (EUR)
          <input type="number" step="0.01" [value]="invoice.amount" (change)="update({ amount: +$any($event.target).value })" />
        </label>
        <label>Status
          <select (change)="update({ status: $any($event.target).value })">
            @for (status of statuses; track status.value) {
              <option [value]="status.value" [selected]="status.value === invoice.status">{{ $any(status.label).en }}</option>
            }
          </select>
        </label>
      </section>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; }
    sg-grid { flex: 1; min-height: 0; }
    section { display: grid; gap: 14px; justify-items: start; }
    .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    h2, p { margin: 0; }
    label { display: grid; gap: 4px; }
    button, input, select { min-height: 40px; padding: 0 12px; font: inherit; color: inherit; background: var(--sg-surface); border: 1px solid var(--sg-line); border-radius: 5px; }
    @media print { :host { display: block; } }
  `,
})
export class Review {
  private readonly list = viewChild.required<SignalGrid<Invoice>>(SignalGrid);
  readonly columns = invoiceColumns;
  readonly statuses = statuses;
  readonly rows = signal<readonly Invoice[]>(createInvoices(1000));
  readonly filters = signal<readonly Filter[]>([{ column: 'status', operator: 'in', value: ['overdue'] }]);
  readonly sort = signal<readonly SortKey[]>([{ column: 'amount', direction: 'desc' }]);
  readonly current = signal<RowId | null>(null);
  readonly editing = signal(false);
  readonly position = computed(() => this.list().navigation());
  readonly invoice = computed(() => this.position().row);

  update(change: Partial<Invoice>) {
    const id = this.current();
    this.rows.update((rows) => rows.map((invoice) => (invoice.id === id ? { ...invoice, ...change } : invoice)));
  }
}
