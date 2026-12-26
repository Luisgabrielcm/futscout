# Three proven FC27 starting-budget references

| EA ID | Male team | EA league | EUR reference |
|---|---|---|---|
|110749|Zagłębie Lubin|66, Poland Ekstraklasa|3,200,000|
|131464|Wieczysta Kraków|66, Poland Ekstraklasa|3,300,000|
|113301|SC Delhi (published as Hyderabad)|2149, Indian Super League|680,000|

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
The other 26 public EA identities still lack admissible starting-budget evidence.

## Hyderabad / SC Delhi continuity

Native EA templates preserve the same male team ID 113301: Hyderabad FC in FC26
and SC Delhi in FC27, both in league 2149. Only identity fields were read from
FC26; no previous-edition money is imported. The FC26 binary hash is
`8f18196a8204ae1af39b4a8f00db1a90d6d165847cb4bcc771caf6e3cdf95fdc`.
The frozen one-team identity export hash is
`6294ccae56409e1483a2d0eaf4dcf9bc6336e9d2bb1bbf1c7c63fe05858d21c0`.

The ISL independently confirms the rebranding and relocation:
https://www.indiansuperleague.com/news/super-sunday-double-header-jamshedpur-bengaluru-play-hosts-to-mohammedan-sporting-and-sc-delhi
Captured official-page hash:
`705cc584accfc8066df3e39f08fb282089881cb015c8d16151c3d8463fab7489`.

The frozen FIFAUTEAM FC27 table supplies €0.68M under the legacy name Hyderabad,
explicitly for a new default Original Manager Career. Its capture hash remains
`b2cc69975599fb071953398dd44f50996fd0413ca5070856c0ba9ebc85e8a48d`.
The reviewed alias uses EA ID continuity, not similar spelling. The source's
two decimals in millions are retained; no indexed rounded amount is substituted.
No stored club name, Real identity or player membership is changed.

Reproduction, without database or network access:

```
node scripts/apply-fc27-polish-starting-budgets.mjs BASE_JSON POLISH_HTML TEAMS_EXPORT OUTPUT_JSON LEGACY_IDENTITY ORIGINAL_CAREER_HTML
```

The importer pins both source hashes and the complete 603-budget input baseline,
requires empty destinations, then adds only these three entries. All earlier
references, source metadata, stars, Player, Real economics and UI remain intact.
