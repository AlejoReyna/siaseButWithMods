# Kardex

**Confirmed from live DOM:** endpoint `/cgi-bin/wspd_cgi.sh/econkdx01.htm`, title `SIASE - Kardex`, frame `center`.

## Native contract

- `form[name="mi_forma"][method="POST"]` posts to `/cgi-bin/wspd_cgi.sh/control.p`.
- Hidden inputs: `HTMLTrund` and `HTMLResill`; values are session/form state and were discarded.
- `div#kdx` contains the complete record.
- `div#noof` is an inner status/header region.
- `div#btnImp` contains `input[type="button"][value="Imprimir"][onclick="imprimir()"]`.
- The main result table had 61 rows and up to 11 cells. Additional summary/layout tables follow it.

**Data available for parsing:** plan semester, modality, subject key/name, six opportunity columns, laboratory marker/score, accumulated-credit text, and optional average text. The page uses `td` cells rather than reliable `th` markup.

**Must preserve:** the POST form and hidden fields, all opportunity columns, lab semantics, totals, average if present, and native print behavior. **Safe to enhance:** a read-only summary and accessible table headings. **Fragile:** selecting the largest table as a fallback, hard-coded cell indexes without a fixture, or replaying a previously captured URL outside the center frame.

The parser identifies the table through the `Sem.` and `Materia` headings and reads its own rows. The dashboard snapshot retains the first passing score for each subject. The six typed opportunities and modality stay in the mobile view's in-memory model.

## UI v2 implementation

The current page enhancer is additive and only activates when all of these are present: `body`, `#kdx`, and a table with a `Sem.`/`Materia` header row. It keeps the native POST form, hidden fields, record rows, opportunity cells, laboratory column, and `imprimir()` control intact.

At desktop widths, the enhancer adds a summary and styles the native table. At mobile widths, the Shadow DOM view lists semesters in descending order and collapses groups whose subjects all passed. The sticky area shows the semester counts, accumulated credits and available average. Subject details expose the six native opportunity slots and any modality or lab information. The mobile print button delegates to the original control, and print media exposes the native form and table.
