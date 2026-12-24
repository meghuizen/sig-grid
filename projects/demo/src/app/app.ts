import { Component, signal } from '@angular/core';
import { Events } from './events';
import { Large } from './large';
import { Live } from './live';
import { locale } from './locale';
import { Pivot } from './pivot';
import { Review } from './review';
import { Server } from './server';
import { Stream } from './stream';
import { Tree } from './tree';

@Component({
  selector: 'app-root',
  imports: [Large, Tree, Pivot, Server, Live, Stream, Events, Review],
  template: `
    <header>
      <h1>sig-grid</h1>
      <select id="language" aria-label="Language" (change)="locale.set($any($event.target).value)">
        @for (l of locales; track l[0]) { <option [value]="l[0]" [selected]="l[0] === locale()">{{ l[1] }}</option> }
      </select>
    </header>
    <nav aria-label="Examples">
      @for (c of cases; track c.id) {
        <button type="button" [attr.aria-current]="c.id === current().id ? 'page' : null" (click)="current.set(c)">{{ c.title }}</button>
      }
    </nav>
    <main>
      <p>{{ current().hint }}</p>
      @switch (current().id) {
        @case ('large') { <app-large /> }
        @case ('tree') { <app-tree /> }
        @case ('pivot') { <app-pivot /> }
        @case ('server') { <app-server /> }
        @case ('live') { <app-live /> }
        @case ('stream') { <app-stream /> }
        @case ('events') { <app-events /> }
        @case ('review') { <app-review /> }
      }
    </main>
  `,
  styles: `
    header, nav { background: var(--band); color: #fff; padding-inline: max(16px, env(safe-area-inset-left)); }
    header { display: flex; align-items: center; justify-content: space-between; padding-block: calc(10px + env(safe-area-inset-top)) 6px; }
    h1 { margin: 0; font-size: 20px; }
    header select { font-size: 16px; height: 36px; color: inherit; background: var(--band); border: 1px solid #fff8; border-radius: 6px; padding: 0 8px; }
    nav { display: flex; overflow-x: auto; }
    nav button { flex: none; min-height: 44px; padding: 0 14px; font: inherit; color: #fffc; background: none; border: 0; border-bottom: 3px solid transparent; cursor: pointer; }
    nav button[aria-current] { color: #fff; border-color: #5fd6ee; font-weight: 600; }
    nav button:focus-visible { outline: 2px solid #fff; outline-offset: -3px; }
    main { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 8px max(16px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
    main > :not(p) { flex: 1; min-height: 0; }
    p { margin: 0 0 8px; }
    @media print {
      header, nav, main > p { display: none; }
      main { display: block; padding: 0; }
    }
  `,
})
export class App {
  readonly locale = locale;
  readonly locales = [['en-GB', 'English'], ['nl-NL', 'Nederlands'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['ar-EG', 'العربية']];
  readonly cases = [
    { id: 'large', title: '100,000 rows', hint: 'Invoices. Double-click opens details, F2 or the pencil edits. Try searching for "amstrdam".' },
    { id: 'tree', title: 'Tree', hint: 'Business units and their budgets. Drag the handle, or use Alt with the arrow keys. Business units stay at the top level.' },
    { id: 'pivot', title: 'Pivot', hint: 'Invoice amounts per group. Double-click a group to see its invoices.' },
    { id: 'server', title: 'Server', hint: 'Simulated API with 25,000 invoices. After-id and token load more while scrolling.' },
    { id: 'live', title: 'Live data', hint: 'Fictional stock prices: 500 of the 5,000 rows change five times per second. Editing and paging keep working.' },
    { id: 'stream', title: 'Streaming', hint: 'Payments from a simulated streaming server, newest first. Scroll down: your place stays put while new payments arrive.' },
    { id: 'review', title: 'Review', hint: 'Double-click an overdue invoice and work through the list with Previous and Next. Marking one as paid does not lose your place.' },
    { id: 'events', title: 'Events', hint: 'Select rows with the checkboxes, Shift-click or Space. Everything you do appears in the log.' },
  ];
  readonly current = signal(this.cases[0]);
}
