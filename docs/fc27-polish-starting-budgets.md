# Two proven FC27 starting-budget references

| EA ID | Male team | EA league | EUR reference |
|---|---|---|---|
|110749|Zagłębie Lubin|66, Poland Ekstraklasa|3,200,000|
|131464|Wieczysta Kraków|66, Poland Ekstraklasa|3,300,000|

Source: https://nienagrani.pl/ea-fc-27-ekstraklasa-oceny-druzyn-zawodnikow/

The article explicitly describes these as starting career transfer budgets,
not club worth or squad valuation. It identifies FC27 and the FIFACM update of
8 December 2026, read on 12 December; the article was published on 15 December.
The preserved capture was obtained on 26 December 2026, SHA-256:
`910c7d6d9f45e995392528c01ecb87b7ff2ffa2f5012d55268c7c7bdafc6f8ca`.

The budget column has 18 league rows. The two figures have one decimal place
in millions: do not invent extra precision. Each team's EA ID, exact name,
male gender and league 66 were checked in the frozen FC27 export and native
league links; the ID-keyed Futship pages independently corroborate identity.
There is no automatic name-based match or database identity update.

Direct FIFACM capture is unavailable (403; the browser showed maintenance).
Its indexed historical version values alone were not accepted. The new article
provides the missing starting-career context for these two references.
Other reviewed guides were rejected where they use clubworth, estimated
percentages of squad value, modified game finances or another game/edition.
The other 27 public EA identities still lack admissible starting-budget evidence.

Reproduction, without database or network access:

```
node scripts/apply-fc27-polish-starting-budgets.mjs BASE_JSON CAPTURE_HTML TEAMS_EXPORT OUTPUT_JSON
```

The importer pins both source hashes and the complete 603-budget input baseline,
requires empty destinations, then adds only these two entries. All earlier
references, source metadata, stars, Player, Real economics and UI remain intact.
