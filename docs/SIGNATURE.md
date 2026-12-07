# Formula IDs and the shared rulebook

From the founder's Signature Authority v0.1, merged in v0.27.

## One rulebook

`src/signature.js` holds every rule for a formula: what a valid recipe is, which engine made it, and what each instrument may do with it. The app, the BATCH tab, the batch command line and Motion Studio all use it, so a formula is accepted or refused the same way everywhere, with the same plain sentence.

| Instrument | Takes |
|---|---|
| Still (app) | v10 and v9 formulas, AS KEPT or MATCHED, any Text Guard |
| BATCH and batch command line | same as still. MATCHED needs a look fingerprint |
| Motion Studio | v10 only, AS KEPT only, Text Guard off |

## Two IDs

Both are SHA-256 of the formula written as JSON with keys sorted (array order kept), so they come out the same in any browser, in Node and after any round trip.

- **Look ID**: engine + recipe only. This is the look. Rename the formula, add history, add a fingerprint: same look ID. Two files with the same look ID give the same pixels on the same image.
- **Record ID**: the whole formula file. Changes with the name, history or fingerprint. Proves exactly which file was used. Same as the founder's v0.1 ID (bmacBLUEbuzz: a694efd1...).

The KEEP tab shows the first 12 characters of the look ID; hover for both in full. Batch and motion receipts record both.

Neither ID is a digital signature or proof of who made a formula.

## Check a formula from the command line

```
node tools/signature.cjs FORMULA.json [still|batch|motion] [as-kept|matched] [off|crisp|original]
```

Prints both IDs, or the reason it can't be used (exit code 2).

## Tests

`node test/signature.cjs`: 20 checks, including the founder's 12.
