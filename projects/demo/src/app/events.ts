import { Component, signal } from '@angular/core';
import { RowId, SignalGrid } from 'sig-grid';
import { createInvoices, Invoice, invoiceColumns } from './data';

/** Shows every event of the grid. Paid invoices cannot be selected. */
@Component({
  selector: 'app-events',
  imports: [SignalGrid],
  template: `
    <sg-grid
      label="Unpaid invoices" [(rows)]="rows" [columns]="columns" [movable]="true"
      selection="multiple" [(selected)]="selected" [canSelect]="canSelect"
      (rowSelection)="log('rowSelection', $event.rows.length + ' selected, ' + $event.added.length + ' added, ' + $event.removed.length + ' removed')"
      (rowClick)="log('rowClick', $event.row.number)"
      (cellClick)="log('cellClick', $event.column + ' = ' + $event.value)"
      (cellContextMenu)="$event.event.preventDefault(); log('cellContextMenu', $event.row.number + ', ' + $event.column)"
      (cellFocus)="log('cellFocus', $event.row.number + ', ' + $event.column)"
      (editStart)="log('editStart', $event.column)"
      (cellEdit)="log('cellEdit', $event.column + ': ' + $event.previousValue + ' > ' + $event.value)"
      (editStop)="log('editStop', $event.saved ? 'saved' : 'not saved')"
      (rowOpen)="log('rowOpen', $event.row.number)"
      (rowClose)="log('rowClose', $event.row.number)"
      (rowMove)="log('rowMove', $event.row.number + ' ' + $event.position + ' ' + $event.target.number)"
      (columnMove)="log('columnMove', $event.column + ': ' + $event.from + ' > ' + $event.to)"
      (columnResize)="log('columnResize', $event.column + ': ' + $event.width)"
      (sortChange)="log('sortChange', $event.length + ' columns')"
      (filtersChange)="log('filtersChange', $event.length + ' filters')"
      (searchChange)="log('searchChange', $event)"
    />
    <ol aria-label="Event log" tabindex="0">
      @for (entry of entries(); track entry.id) { <li><strong>{{ entry.name }}</strong> {{ entry.detail }}</li> }
      @empty { <li>No events yet</li> }
    </ol>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; }
    sg-grid { flex: 1; min-height: 0; }
    ol { flex: none; height: 120px; margin: 0; padding: 8px 12px; overflow: auto; list-style: none; font: 13px/1.5 ui-monospace, monospace; border: 1px solid var(--sg-line); border-radius: 8px; }
    @media print { :host { display: block; } ol { display: none; } }
  `,
})
export class Events {
  readonly columns = invoiceColumns;
  readonly rows = signal<readonly Invoice[]>(createInvoices(1000));
  readonly selected = signal<ReadonlySet<RowId>>(new Set());
  readonly entries = signal<readonly { id: number; name: string; detail: string }[]>([]);
  readonly canSelect = (invoice: Invoice) => invoice.status !== 'paid';
  private count = 0;

  log(name: string, detail: string) {
    this.entries.update((entries) => [{ id: this.count++, name, detail }, ...entries].slice(0, 100));
  }
}
