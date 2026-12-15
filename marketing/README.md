# Mela Seva — marketing deck

`MelaSeva-Overview.pptx` (editable) and `MelaSeva-Overview.pdf` (send-ready).
18 slides, 16:9, built from real screenshots of the running application.

## Rebuilding

Screenshots are captured from a live instance, so start the stack first:

```bash
cd backend && node src/server.js          # plus easydb-server on :27017
cd web && npm run dev                     # :5173
```

Then capture, rebuild, and re-render the PDF:

```bash
node <capture script>          # writes marketing/shots/*.png
/tmp/deckvenv/bin/python marketing/build_deck.py     # -> .pptx
/tmp/deckvenv/bin/python marketing/render_preview.py # -> preview.html
node <topdf script>            # prints preview.html -> .pdf
```

## Layout

- `shots/` — raw full-page captures (2x, untrimmed)
- `crops/` — trimmed down to the region each slide shows
- `build_deck.py` — all slide content and geometry
- `render_preview.py` — exports slides to HTML so the PDF matches the deck exactly

## Notes on the screenshots

Two panels in the running app show a developer placeholder where an external
map would render, because this environment has no map key and no outbound
network. Those panels are cropped out of every slide rather than retouched, so
nothing shown in the deck is fabricated.

The `हिन्दी` language button renders as empty boxes in these captures — this
machine has no Devanagari font installed. It is clipped where it would appear;
on a normal machine it renders correctly.
