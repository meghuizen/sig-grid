import { Component, signal, viewChild } from '@angular/core';
import { defineColumns, RowMove, SignalGrid, TreeConfig } from 'sig-grid';
import { BusinessUnit, createBusinessUnits } from './data';

@Component({
  selector: 'app-tree',
  imports: [SignalGrid],
  template: `
    <sg-grid label="Business units" [(rows)]="rows" [columns]="columns" [tree]="tree" [movable]="true" [canMove]="canMove" [(expanded)]="expanded" exportName="business-units">
      <button sgToolbar type="button" (click)="grid().expandAll()">Expand all</button>
      <button sgToolbar type="button" (click)="grid().collapseAll()">Collapse all</button>
    </sg-grid>
  `,
})
export class Tree {
  readonly grid = viewChild.required(SignalGrid);
  readonly rows = signal<readonly BusinessUnit[]>(createBusinessUnits(500));
  readonly expanded = signal<ReadonlySet<string | number>>(new Set(['u1', 'u1-d1', 'u1-d1-p1']));
  readonly tree: TreeConfig<BusinessUnit> = {
    parentId: (unit) => unit.parentId,
    withParent: (unit, parentId) => ({ ...unit, parentId: parentId as string | null }),
  };
  /** Only business units are at the top level, and they never belong under something else. */
  readonly canMove = (move: RowMove<BusinessUnit>) => (move.parentId === null) === (move.row.type === 'unit');
  readonly columns = defineColumns<BusinessUnit>([
    { id: 'name', width: 340, editable: true, header: { en: 'Name', nl: 'Naam', de: 'Name', fr: 'Nom', ar: 'الاسم' } },
    {
      id: 'type', width: 150, header: { en: 'Type', nl: 'Type', de: 'Typ', fr: 'Type', ar: 'النوع' },
      options: [
        { value: 'unit', label: { en: 'Business unit', nl: 'Businessunit', de: 'Geschäftsbereich', fr: 'Unité', ar: 'وحدة أعمال' } },
        { value: 'division', label: { en: 'Division', nl: 'Divisie', de: 'Sparte', fr: 'Division', ar: 'قطاع' } },
        { value: 'department', label: { en: 'Department', nl: 'Afdeling', de: 'Abteilung', fr: 'Service', ar: 'قسم' } },
        { value: 'team', label: { en: 'Team', nl: 'Team', de: 'Team', fr: 'Équipe', ar: 'فريق' } },
      ],
    },
    { id: 'budget', type: 'number', width: 150, editable: true, header: { en: 'Budget (EUR)', nl: 'Budget (EUR)', de: 'Budget (EUR)', fr: 'Budget (EUR)', ar: 'الميزانية (EUR)' } },
  ]);
}
