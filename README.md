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
- `index.html`: Vite app entry for the local metadata editor UI.
- `src/main.js`: Client-side table rendering, inline editing, and local persistence.
- `src/styles.css`: UI styles for the local editor.
- `matrix/html.html`: Table wrapper/body-copy markup for Matrix Page Contents.
- `matrix/default-format.html`: TYPE FORMAT / DEFAULT FORMAT row template.
- `matrix/design-css.html`: Design file CSS includes for Matrix (GitFileBridge-hosted assets).
- `matrix/frontend-js.html`: Front-end JavaScript includes for Matrix.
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

## Notes
- This first implementation uses a mock async persistence adapter and browser LocalStorage.
- Save routing already separates status updates and web-path updates, so Squiz Matrix integration can be added without changing the UI flow.
