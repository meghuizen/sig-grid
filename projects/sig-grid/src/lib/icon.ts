import { Component, input } from '@angular/core';

const PATHS = {
  search: 'M7 2a5 5 0 1 0 0 10A5 5 0 0 0 7 2zM10.6 10.6 14 14',
  close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  up: 'M8 13V3M4 7l4-4 4 4',
  down: 'M8 3v10M4 9l4 4 4-4',
  filter: 'M2 3h12L9.5 8.5V13l-3-1.5v-3z',
  back: 'M13 8H3M7 4 3 8l4 4',
  forward: 'M3 8h10M9 4l4 4-4 4',
  toggle: 'M6 3.5 10.5 8 6 12.5',
  previous: 'M10 3.5 5.5 8l4.5 4.5',
  first: 'M12 3.5 7.5 8l4.5 4.5M4 3.5v9',
  last: 'M4 3.5 8.5 8 4 12.5M12 3.5v9',
  edit: 'M3 13l.7-3L10.5 3.2l2.3 2.3L6 12.3z',
  export: 'M8 2v8M4.5 7 8 10.5 11.5 7M3 13.5h10',
  grip: 'M6 3.5v.01M10 3.5v.01M6 8v.01M10 8v.01M6 12.5v.01M10 12.5v.01',
};

@Component({
  selector: 'sg-icon',
  template: `<svg viewBox="0 0 16 16" aria-hidden="true"><path [attr.d]="paths[name()]" /></svg>`,
  styles: `
    :host { display: inline-flex; flex: none; }
    svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class GridIcon {
  readonly name = input.required<keyof typeof PATHS>();
  protected readonly paths = PATHS;
}
