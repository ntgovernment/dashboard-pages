# Page Metadata Editor

Local-first metadata editor for page assets with inline editing in a sortable, searchable table.

## Fields
- ID (read-only)
- Status
- Page name
- Search result page description (`seo.description`, field ID `266108`)
- Content owner
- URL

## Scripts
- `npm install`
- `npm run dev`
- `npm run build`
- `npm run preview`

## Notes
- This first implementation uses a mock async persistence adapter and browser LocalStorage.
- Save routing already separates status updates and web-path updates, so Squiz Matrix integration can be added without changing the UI flow.
