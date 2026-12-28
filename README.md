# Brick

An English-language PWA for sorting LEGO set inventories into bags, printing bag lists, and exchanging compact Markdown files.

## Use

Serve this directory over HTTPS (or `localhost`) and open `index.html`. The app shell works offline after installation; inventory data stays in the browser.

1. Open **Settings** and configure Rebrickable (API key) or a custom API.
2. Enter a set number, such as `10297-1`, and load its inventory.
3. Create bags. The bag list sticks while scrolling. Drag parts onto a bag, or select cards (Shift-click selects a range). Press Ctrl+A/Cmd+A or use **Select all**/**Select none** for the visible results, then assign them.
4. Use the **Color**, **Estimated size**, **Piece count**, or **Design ID** facets to filter. Values with 10 or fewer pieces are hidden; design facets group colors and show a representative image.
5. In reading mode, counts start at the expected quantity. Tap ✓ to confirm or adjust the count; changes are saved immediately.
6. Print the inventory, or use **Export**/**Import** for Markdown. Import, export, QR, print, and Settings remain available in reading mode.

The **Part finder** starts collapsed and filters live by width/length in studs, height in plates, colors available in the set, and name-derived top surface, shape, orientation, connection, and mold details. Its logarithmic sliders adapt their maximum to the largest parsed dimensions in the loaded inventory while giving smaller dimensions more adjustment precision; +/- steppers and editable values allow exact increments. The height control also shows the Rebrickable brick-height equivalent (3 plates per brick), and parsing converts named brick heights and fractions into plates for matching. Width and length are matched regardless of orientation. The controls update a perspective 3D bounding-volume preview (smooth and partial top surfaces adjust its studs); clicking the piece opens the named color list for the set. Exact matches appear before close matches (within one unit per entered dimension and a small RGB color distance). Dimensions and feature facets are estimated from part names, not measured API data; unusual shapes still use their bounding dimensions. Facet bars show total pieces in each value group. Color swatches use the API RGB value when supplied. Part cards have a collapsed **Where to buy** section with LEGO, Brickset, BrickOwl, and BrickLink searches for each available Design and Element ID.

## API

The Rebrickable API v3 documentation exposes a catalog `name` field but documents no language/locale parameter, so the app uses the catalog's default part names (normally English). Custom APIs can return localized names if desired.

API requests run in the browser, so the remote server must allow CORS. A Rebrickable key is optional for Markdown and QR imports; with a key, imports and QR links automatically load catalog names, photos, and additional identifiers. Use the phone's camera or a QR app to open a printed QR link; Brick imports the transfer when the site opens. An API accepts a URL containing `{set}` and a JSON array or an object with `results`, `parts`, or `items`. Rows use `element_id` (at the row or nested `part` level) when available. If absent, `part_num` is stored as a `P`-prefixed Part ID, never as an Element ID; rows with neither identifier are rejected. Other recognized fields include `name`, `quantity`, and `color` (`id`, `name`, optionally `rgb`). The official Element ID remains primary; IDs parsed from the photo URL are kept as alternatives.

## Markdown format

Exports contain the set, bag headings, part names, colors, quantities, and available alternate identifiers. Each entry is a human-readable checklist line; `#` marks an Element ID and `P` marks a Part ID. Alternate Element IDs follow the primary identifier:

```markdown
# 72051-1

## My first bag
- [ ] Plate 1 x 2 with 1 Stud | Bright Red | #1234567 #7654321 | × 12
- [ ] Helmet Orc | Pearl Titanium | P5483a | × 1
```

Unsorted entries are placed under `## Unsorted`. Import restores the name, color, quantity, identifiers, and bag assignment. Earlier exports using the explicit `element_id:` format remain importable; untyped ID lines are rejected. Markdown does not include photos or color codes. QR transfers preserve available Rebrickable photo URLs for parts without Element IDs, along with every bag, typed part identifier, quantity, color, and bag assignment. To reduce QR size, the encoder compares delta, shared-prefix, and Elias–Fano Element ID encodings alongside varint and bit-packed inventory metadata, then selects the smallest Deflate-compressed result. If the complete inventory exceeds one QR code's capacity, printing creates one QR per bag (plus Unsorted when needed), placed after that bag's printed list. Open every bag QR link with the phone's camera or QR app on the device that will import the inventory. If any per-bag transfer still exceeds QR capacity, the app falls back to numbered QR fragments; open every fragment link to reassemble the transfer. Printed lists use a compact table with the quantity in a right-aligned final column, prefixed with `×`. Each table repeats the set ID and bag name in its footer on every page it spans; each QR uses modules at least 0.8 mm wide and is at least 40 mm across to improve print reliability.
