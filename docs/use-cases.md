# Use cases and tests

Unit: `pnpm test` (85 tests). Types: `pnpm test:types`. Browser: `pnpm test:e2e` (93 tests on desktop, tablet, phone and a 320px screen).

| Use case | What must be right | Test |
|---|---|---|
| A user browses 100,000 invoices | Little DOM, last row reachable, smooth scrolling | `desktop` large table, `speed` |
| Support searches for a customer and makes a typo | "amstrdam" finds Amsterdam, match highlighted | `core` search, `desktop` |
| Support searches for an invoice number | One digit off is not a match | `core` search |
| Names with accents, Arabic, Chinese | Can be found without accents, text unchanged by highlighting | `core` search |
| Blank values | Always last when sorting, can be filtered separately | `core` sort, filter |
| Combining filters | AND between columns, range with an open bound, clearing | `core`, `desktop`, `mobile` |
| Tree with errors in the data | Rows without a parent or in a cycle do not disappear | `core` tree |
| Tree of 50,000 levels | No stack overflow | `core` tree |
| Dragging a department to another division | Parent changes; a row's own child or a forbidden target is refused | `core`, `desktop` tree |
| Moving without a mouse | Alt with arrow keys, and dragging with a finger | `desktop`, `mobile` |
| Pivot with averages | Calculated from source rows, totals add up | `core` pivot, `desktop` |
| Editing a cell | Enter, Escape, Tab, direct typing, validation, date, option list | `desktop` editing |
| Scrolling away while editing | Input is kept | `desktop` editing |
| Live stock prices while editing | Editor stays open, page stays put | `desktop` live data |
| Server with pages | A new search sends one request, for page 1 | `grid`, `desktop` |
| Server with after-id or token | No gaps or duplicate rows, stops at the end | `grid`, `desktop`, `mobile` |
| Streaming server, list without an end | Rows appear while the list still arrives; changes, removals, limit, pausing and reconnecting; reading position and editor stay | `stream` unit, `stream` browser with a real HTTP server |
| Slow server | An old response does not overwrite a new one | `grid` |
| Server fails | Visible message, trying again works | `grid`, `desktop` |
| Selecting rows for a bulk action | Range, select all, kept while filtering, forbidden rows refused | `events` unit and browser |
| Editing item by item from a detail screen | Next and previous follow filter and sort, also across pages and servers; an edit does not lose the place | `navigation` unit, `review` browser |
| Application reacts to the user | Every event fires once, with the right row and column | `events` unit and browser |
| Export | Filtered, all blocks from the server, formulas harmless | `core` csv, `desktop` |
| Another language | Texts, numbers and dates; Arabic from right to left | `core` language, `desktop` |
| Phone, tablet, 320px | Cards or table, nothing off screen, position kept when rotating | `mobile` |
| Printing, portrait and landscape | All rows, nothing cut off, no buttons, dark theme becomes light | `print` |
| Printing long text | Text wraps; numbers, dates and words stay whole | `print` |
| Printing with a filter or open details | Filter and count are shown; open details are printed separately | `print` |
| After printing | Scroll position and behaviour are unchanged | `print` |
| Blind user | Name, help text, level and position; sorting and moving are announced | `a11y` |
| User without a mouse or unable to drag | Moving rows and columns with keys or separate clicks | `a11y` |
| User with low vision | Contrast to WCAG AA in light and dark, high contrast in Windows | `a11y` |
| Developer makes a typo in a column | Unknown fields, wrong types and wrong option values do not compile | `type-tests` |
| Zoneless | There is no zone.js on the page | `desktop` |

Not tested: Safari/iOS, Firefox, real screen readers (NVDA, JAWS, VoiceOver, TalkBack), a real printer and a real backend.
