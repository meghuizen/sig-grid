import { InjectionToken, makeEnvironmentProviders } from '@angular/core';
import { LabelOverrides } from './labels';

export interface GridConfig {
  /** Language for all grids. Pass a signal to switch language at runtime. */
  locale?: string | (() => string);
  /** Custom texts or extra languages: `{ es: { search: 'Buscar' } }`. */
  labels?: LabelOverrides;
  /** Custom saving of exports, for example in a mobile app. A download by default. */
  saveFile?: (file: Blob, name: string) => void | Promise<void>;
}

export const GRID_CONFIG = new InjectionToken<GridConfig>('sg-grid config', { factory: () => ({}) });

/** `provideSignalGrid({ locale: this.locale })` in app.config.ts. */
export const provideSignalGrid = (config: GridConfig) =>
  makeEnvironmentProviders([{ provide: GRID_CONFIG, useValue: config }]);
