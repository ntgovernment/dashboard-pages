# Page Metadata Editor

Local-first metadata editor for page assets with inline editing in a sortable, searchable table.

## Fields

- ID (read-only)
- Status
- Page name
- Search result page description (`seo.description`, field ID `266108`)
- Content owner (`contacts.content-owners`, field ID `266101`)
- URL

## Project Structure

- `index.html`: Vite root entry that redirects to the saved intranet HTML preview.
- `Dashboard-pages _ DET intranet.html`: Saved intranet page used as the main local preview target.
- `src/main.js`: Client-side table rendering, DataTables sorting/filtering, inline editing, and local persistence.
- `src/styles.css`: UI styles for the local editor.
- `src/intranet-dev.js`: Local-only dev entry loaded on localhost for HMR-compatible overrides.
- `src/intranet-dev.css`: Local-only CSS overrides (for example, suppressing external-link pseudo icons while developing).
- `src/jquery-3.4.1.min.js`: Local vendor copy of jQuery used for Matrix snippet/local integration work.
- `src/bootstrap.min.css`: Local vendor copy of Bootstrap CSS used by Matrix snippet/local integration work.
- `src/datatables.lib.js`: Local vendor copy of DataTables and Bootstrap integration.
- `src/jquery.editable.js`: Local vendor copy of jQuery editable plugin.
- `src/update-metadata.js`: Local copy of Matrix `update-metadata.js` helper API script.
- `matrix/html.html`: Table wrapper/body-copy markup for Matrix Page Contents.
- `matrix/default-format.html`: TYPE FORMAT / DEFAULT FORMAT row template.
- `matrix/design-css.html`: Design file CSS includes for Matrix (GitFileBridge-hosted assets).
- `matrix/frontend-js.html`: Front-end JavaScript includes for Matrix, including the active `src/main.js` entry.
- `matrix/server-js.html`: Server-side helper functions (`makeDropdown`, `makeMultiSelect`, `makeStatusDropdown`).

## Matrix Snippet Notes

- The Matrix snippet files under `matrix/` are intended to be pasted into the corresponding Matrix configuration fields.
- `matrix/default-format.html` assumes the server-side helpers in `matrix/server-js.html` are available.
- Current GitFileBridge asset ID for `%globals_asset_url_with_hash%` references is `983924`.

## Scripts

- `npm install`
- `npm run dev`
- `npm run build`
- `npm run preview`

## Intranet HTML Local Dev (HMR)

- Run `npm run dev`.
- Open `http://localhost:5173/` (auto-redirects to the intranet HTML file).
- Direct URL also works: `http://localhost:5173/Dashboard-pages%20_%20DET%20intranet.html`.
- Local dev only (`localhost`/`127.0.0.1`) automatically loads:
  - Vite HMR client (`/@vite/client`)
  - Local dev module (`/src/intranet-dev.js`)
  - Metadata editor runtime (`/src/main.js`, imported by `src/intranet-dev.js`)
  - Font Awesome kit: `https://kit.fontawesome.com/9bf658a5c7.js`
- Local dev also suppresses external-link pseudo icons (`a.icon_external::after`) without changing production styles.

## Runtime Compatibility

- `src/main.js` now supports both table IDs: `#metadata-table` and `#metadataTable`.
- Runtime behavior is host-aware and split into two modes:
  - Local mode (`localhost`, `127.0.0.1`, `::1`, `*.local`): mock-data table renderer and local persistence flow.
  - Non-local mode (including production/live URLs): live-table inline editing over existing server-rendered rows.
- Sorting and filtering are now provided by DataTables in both modes.
- App bootstrap is DOM-safe: `src/main.js` waits for `DOMContentLoaded` before querying table nodes.
- In non-local mode, `src/main.js` does not render mock rows. Instead, it binds editable controls to existing `.edit_area` and `.metadata_option_display` nodes.
- Live save routing in non-local mode:
  - `data-attributename="status"` -> `Squiz_Matrix_API.setAssetStatus(...)`
  - other `data-attributename` fields -> `Squiz_Matrix_API.setAttribute(...)`
  - `data-metadatafieldid` fields -> `Squiz_Matrix_API.setMetadata(...)`
- If `Squiz_Matrix_API` is unavailable, UI editing still opens but saves only update the current page view and do not persist to backend.
- Startup is defensive: if required table nodes (`thead`/`tbody`) are missing, the script logs a warning and skips editor bootstrap instead of throwing runtime errors.
- Optional UI controls are null-safe:
  - If `#global-search` exists, it proxies into DataTables search in local-dev mode.
  - Toast messages display only when `#toast` exists (otherwise a warning is logged).
- This allows the same script to be included on mixed templates without crashing pages that do not provide the full editor markup contract.

## DataTables Behavior

- `src/main.js` initializes DataTables with:
  - Default order: first column (`ID`) ascending.
  - Paging enabled.
  - Table info enabled.
  - DataTables layout `dom: "ftip"` (filter, table, info, pagination).
- For sort/type operations on non-ID columns, HTML cell content is normalized to plain text before comparison.
- If DataTables is not already present on the page, `src/main.js` attempts to load `src/datatables.lib.js` dynamically.
- Matrix snippet usage remains explicit in `matrix/frontend-js.html`, which includes `src/datatables.lib.js` before `src/main.js`.

## Button Style Alignment

- Inline editor action buttons in `src/main.js` use the same class contract as the `eoi-metadata-editor` project:
  - Save: `ntgc-btn btn-sm ntgc-btn--secondary` (+ `data-action="save"`)
  - Cancel: `ntgc-btn btn-sm ntgc-btn--tertiary` (+ `data-action="cancel"`)
- Local overrides in `src/styles.css` mirror the referenced editor button geometry:
  - Action row spacing uses `gap: 4px`.
  - Save button uses pill radius (`border-radius: 9999px`) and compact horizontal padding (`0.5rem`).
  - Cancel button uses compact horizontal padding (`0.25rem`).
- Event handling remains action-driven via `data-action` attributes (`save` / `cancel`), so styling changes do not affect behavior.

## Local Vendor Asset Notes

- Vendor files added under `src/` are local copies intended for local integration/testing and Matrix snippet development.
- These files are not bundled by default unless imported or explicitly referenced by page/snippet markup.
- Keep upstream/minified vendor files as-is when possible to simplify future updates and diffing.

## Notes

- This first implementation uses a mock async persistence adapter and browser LocalStorage.
- Save routing already separates status updates and web-path updates, so Squiz Matrix integration can be added without changing the UI flow.
