# Brick

An English-language PWA for sorting LEGO set inventories into bags, printing bag lists, and exchanging compact Markdown files.

## Use

Serve this directory over HTTPS (or `localhost`) and open `index.html`. The app shell works offline after installation; inventory data stays in the browser.

1. Open **Settings** and configure Rebrickable (API key) or a custom API.
2. Enter a set number, such as `10297-1`, and load its inventory.
3. Create bags. The bag list sticks while scrolling. Drag parts onto a bag, or select cards (Shift-click selects a range). Press Ctrl+A/Cmd+A or use **Select all**/**Select none** for the visible results, then assign them.
4. Use the collapsible **Color**, **Estimated size**, and **Piece count** facets to view count bars and filter. Facet values are ordered by most common first. Pick a primary sort and an optional secondary sort; the arrow reverses direction.
5. Print the inventory, or use **Export**/**Import** for Markdown.

Facet bars show the number of part entries in each value group. Color swatches use the API RGB value when supplied. Estimated size is parsed from a dimension pattern in the part name; it is a heuristic, not an API measurement.

## API

The Rebrickable API v3 documentation exposes a catalog `name` field but documents no language/locale parameter, so the app uses the catalog's default part names (normally English). Custom APIs can return localized names if desired.

API requests run in the browser, so the remote server must allow CORS. A custom API accepts a URL containing `{set}` and a JSON array or an object with `results`, `parts`, or `items`. Recognized fields include `part_num`, `name`, `quantity`, `part_img_url`, and `color` (`id`, `name`, optionally `rgb`), including Rebrickable's nested `part`/`color` structure. Custom bearer tokens are sent in `Authorization: Bearer …`.

## Markdown format

Exports contain only the set, bag headings, part IDs, and quantities—no photos or descriptions:

```markdown
# 72051-1

## My first bag
- [ ] `30374` × 12
```

Unsorted entries are placed under `## Unsorted`. Import also accepts earlier Brick exports with French headings, but only restores IDs and quantities; descriptions and photos are ignored. Printed lists use a compact table with the quantity in a right-aligned final column, prefixed with `×`. Each table repeats the set ID and bag name in its footer on every page it spans.
