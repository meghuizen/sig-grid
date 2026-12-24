import { Directive, inject, input, TemplateRef } from '@angular/core';

/**
 * Custom cell content: `<ng-template sgCell="status" let-row let-value="value">`.
 * With `[sgCellOf]="rows()"`, `row` and `value` get the right type.
 */
@Directive({ selector: 'ng-template[sgCell]' })
export class GridCell<T = any, K extends string = string> {
  readonly sgCell = input.required<K>();
  readonly sgCellOf = input<readonly T[]>();
  readonly template = inject<TemplateRef<GridCellContext<T, K>>>(TemplateRef);

  static ngTemplateContextGuard<T, K extends string>(_: GridCell<T, K>, context: unknown): context is GridCellContext<T, K> {
    return true;
  }
}

/** `value` has the type of the field, or unknown for a calculated column. */
export interface GridCellContext<T, K extends string> {
  $implicit: T;
  value: K extends keyof T ? T[K] : unknown;
}

/** Custom detail dialog: `<ng-template sgDetail let-row>`. */
@Directive({ selector: 'ng-template[sgDetail]' })
export class GridDetail<T = any> {
  readonly sgDetailOf = input<readonly T[]>();
  readonly template = inject<TemplateRef<{ $implicit: T }>>(TemplateRef);

  static ngTemplateContextGuard<T>(_: GridDetail<T>, context: unknown): context is { $implicit: T } {
    return true;
  }
}
