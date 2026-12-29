# Brick

Brick is an installable, browser-based app for sorting LEGO set inventories into bags, checking piece counts, and printing or sharing inventory lists.

**Try it:** [filirom1.github.io/brick](https://filirom1.github.io/brick/)

## Get started

Brick is a static site; there is no build step or dependency installation.

1. Open the live site, or serve this directory locally:

   ```sh
   python3 -m http.server 8000
   ```

   Then visit [localhost:8000](http://localhost:8000). Camera scanning requires HTTPS or localhost.
2. Open **Settings** and optionally add a Rebrickable API key.
3. Enter a set number and load its inventory. Create bags, then drag parts or select multiple parts to assign them.
4. Use search, sorting, facets, and **Part finder** to narrow the inventory.
5. Switch to **Read** mode to check counts. Counts start at the expected quantity; use +/− when pieces are missing or extra, then tap ✓ to confirm the count.
6. Use **Export** for a Markdown backup, **QR** to restore a transfer, or **Print** for paper lists. These tools are available in either mode.

## Inventory sources

Rebrickable provides set inventories, part names, photos, and additional identifiers. A key is required to load Rebrickable set data and enables automatic enrichment of Markdown and QR imports. Set it in **Settings**; Brick stores settings in this browser and sends API requests directly to the selected provider.

Alternatively, configure a custom inventory endpoint. Its URL may contain `{set}` for the set number. Return a JSON array, or an object containing `results`, `parts`, or `items`. Rows can use `element_id` or `part_num` (also supported inside `part`), along with `name`, `quantity`, and color details. `element_id` is the primary identifier; an Element ID found in the photo URL is retained as an alternative. If there is no Element ID, Brick stores the part number with a `P` prefix. The endpoint must allow browser CORS requests.

## Organize and identify parts

- **Facets** filter by color, Design ID, and estimated part attributes. Design ID groups the same shape across colors and shows a representative image.
- **Part finder** searches approximate dimensions and color, and can narrow results by name-derived shape and other features. Dimensions and feature labels are estimates parsed from part names.
- **Add parts** offers automatic list scanning or manual Element ID entry. Scanning reads printed IDs and quantities from the live camera or a photo, highlights recognized quantities and IDs in color (green: already present, yellow: new, orange: low confidence), detects and corrects page rotation, and lets you zoom into a photo with the controls, Ctrl+scroll, or a two-finger pinch. Imported photos use PP-OCR in a browser worker and show only new Element IDs; IDs already in the inventory or one OCR edit away from an existing ID are ignored. Photo quantities are entered manually, and the photo overlay labels only new IDs. The review status reports model setup, orientation, OCR, and total timing. The model is downloaded on first use, while photos stay on the device. Live camera recognition still uses Tesseract.js.
- Part cards include shopping searches for available IDs on LEGO, Brickset, BrickOwl, and BrickLink.
- Inventory and settings are saved in this browser. Export Markdown regularly if you need a portable backup.

## Markdown and QR transfers

Markdown exports preserve set and bag names, part names, colors, quantities, and typed identifiers. `#` marks an Element ID; `P` marks a part number. Additional Element IDs follow the primary ID:

```markdown
# 72051-1

## My first bag
- [ ] Plate 1 x 2 | Bright Red | #1234567 #7654321 | × 12
- [ ] Helmet Orc | Pearl Titanium | P5483a | × 1
```

Unassigned parts are exported under `## Unsorted`. Import restores the listed details and bag assignments. Markdown does not include photos or color codes; imports can be enriched automatically when an API key is configured.

QR transfers preserve the inventory and bag assignments, plus available Rebrickable photo URLs. If a transfer does not fit in one code, Brick prints one QR per bag; if needed, it splits a bag into numbered QR parts. Scan every code on the device that will import the inventory, or choose an image of a code. Camera scanning is processed in the browser.

## Development

Run the test suite with Node.js:

```sh
node --test tests/*.test.js
```

`nix-shell` enters the development environment with Node.js 22, Python, and Chromium.

Pushing to `main` deploys the static site to GitHub Pages through the workflow in `.github/workflows/pages.yml`.
