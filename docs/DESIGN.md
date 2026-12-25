# Design System (`Folio`)

This document records the canonical visual tokens, typography, theme boundaries and layout invariants for `sgttomas/chirality-app` (`MOD-11`, `MOD-15`, `DEL-10-04`, `IF-35`). It serves as the reference for UI changes and visual verification across both the standalone HTML desk (`frontend/desk/`) and the custom T3 Code frontend (`frontend/look/`).

## Core Principles

1. **One shared token source:** Both the standalone desk and the T3 host skin read the same Folio custom properties from `frontend/desk/folio.css` (`:root, .ch-desk` and `:root.dark, .ch-desk[data-tone="dark"]`). When updating palette values, keep synchronized mirrors aligned in `frontend/look/palette.ts` (checked by `frontend/look/look.test.ts`), `frontend/artwork/shell.patch` (first-paint splash/body colours) and `frontend/desk/desk-base.css` (`--ch-alert`).
2. **Yield to user choice (`IF-35`):** In the T3 Code host (`frontend/look/colour.css`), Folio tokens apply only when no explicit host theme is selected (`html:root:not([data-theme-id]:not([data-theme-id=""]))`). Any theme, font or sidebar row arrangement chosen in T3 Settings takes precedence.
3. **Never hide controls or states (`IF-35`):** Styling must never conceal a button, error badge, thread state, approval prompt or host control. If upstream T3 renames a selector mark, the element must gracefully retain T3's own readable styling.
4. **Legibility over ornament:** Paper-like light surfaces and warm dark surfaces prioritize sustained reading of engineering prose, tables, diffs and method specifications (`--surface-grain: none`).

## Colour Tokens (`frontend/desk/folio.css`)

| Token | Light (`:root` / `.ch-desk`) | Dark (`:root.dark` / `[data-tone="dark"]`) | Semantic Role |
|---|---|---|---|
| `--folio-ground` | `#f8f5ee` | `#171511` | Sidebar rail (`--sidebar`), secondary/muted surfaces (`--secondary`, `--muted`), code blocks (`--code-background`) |
| `--folio-surface` | `#fcfaf4` | `#1c1a15` | App chrome, toolbars, sidebar control surfaces and row hover |
| `--folio-paper` | `#fffdf8` | `#211e18` | Primary canvas (`--background`), reading surface, cards, popovers, message and terminal background |
| `--folio-ink` | `#29231a` | `#eae4d6` | Primary text and foreground |
| `--folio-soft` | `#5f584a` | `#b3aa97` | Secondary prose and supporting labels |
| `--folio-faint` | `#6d6454` | `#9d937e` | Muted metadata and secondary captions |
| `--folio-rule` | `#e6e0d1` | `#2f2b23` | Hairline borders and dividers (`--border`, `--sidebar-border`) |
| `--folio-rule-strong` | `#d0c8b5` | `#474234` | Input boundaries and stronger structural rules (`--input`) |
| `--folio-copper` | `#99552f` | `#d58c60` | Focus rings (`--ring`), active/waiting highlights, warning and update indicators, terminal cursor |
| `--folio-wash` | `#f1e5d6` | `#322316` | Accent hover/selection tint (`--accent`, active/selected sidebar rows) |
| `--folio-action` | `#33291d` | `#e8dcc1` | Primary action fill (`--primary`) |
| `--folio-action-ink` | `#f6f0e2` | `#292216` | Text on primary action fill (`--primary-foreground`) |
| `--folio-sage` | `#4d6650` | `#9fbb9c` | Success status (`--success`) |
| `--folio-slate` | `#4d5c75` | `#9cb0ce` | Informational status (`--info`) |
| `--folio-rose` | `#8a5268` | `#c795ac` | Secondary editorial accent |
| `--folio-alert` | `#9c3425` | `#ffafa0` | Errors and tool error icons (`--error`, `--tool-error-icon`) |

## Typography (`frontend/desk/font.css`, `frontend/look/look.css`)

- **Bundled typefaces:** Self-hosted IBM Plex font assets embedded in `frontend/desk/font.css` (SIL Open Font License 1.1) and exposed under the three Chirality family names in `frontend/look/look.css` (`DEL-10-04`), so both the offline HTML desk and custom frontend render deterministically with zero external font fetches:
  - `Chirality Plex Serif`: product name, headings and reading/answer prose.
  - `Chirality Plex Sans`: controls, composer chrome, navigation and tables.
  - `Chirality Plex Mono`: code, commands, file paths, revision SHAs, digests, workbook ranges and terminal output.

## Layout and Host Integration Invariants

- **Light and dark parity:** Every styled surface in `frontend/desk/` and `frontend/look/` must maintain readable foreground/background contrast in both light and dark modes (`Look.browser.test.tsx`).
- **Settings precedence:** Choosing any built-in T3 theme (`data-theme-id` set), custom font or thread-row arrangement must override Folio defaults cleanly (`LookChoices.browser.test.tsx`).
- **Composer and panel safety:** Maximized Skills/viewer panels must clearly indicate the destination conversation when quoting into a draft (`IF-31`), and Copy must remain reachable even when insertion is refused.
- **Zero visual clipping:** Interactive toolbars, quoted provenance chips, workbook range selectors and PDF/Word selection actions must remain visible and unclipped at desktop window widths without obscuring host chrome.

## Visual Verification Checklist

Before merging a UI change touching `frontend/desk/` or `frontend/look/`:

1. Run `npm run direct` (includes `tests/offline.mjs` headless Chromium check) and the browser look tests (`Look.browser.test.tsx`, `LookChoices.browser.test.tsx`, `LookWords.browser.test.tsx`).
2. Inspect rendered screenshots in both **light** and **dark** modes, and with a **non-Folio T3 theme selected**, confirming readable contrast, intact controls and unclipped panels.
3. Attach or cite exact HEAD verification evidence in the PR alongside independent review.
