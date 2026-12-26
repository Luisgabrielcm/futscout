# Missing FC27 starting budgets — 26 December 2026

The 632 published EA identities had 599 starting budgets and 33 absences.
This review adds only EA team 310: FC Rapid 1923, male, Romania Liga I.
The preserved FC27 teams export identifies FC Rapid as team 310; the FC27 page
https://www.fifacm.com/27/team/310/rapid-bucuresti independently confirms
ID 310, Romania Liga I and foundation in 1923. This is not SK Rapid Wien.

The frozen FIFAUTEAM table names Rapid București and explicitly supplies
`data-eur-current="€3,82M"` for a new Original Manager Career with default
finances. The amount is EUR 3,820,000, at the precision of that reference.
It is not club worth, a Real value, a particular save balance or a calculated
amount. The independent FC27 page's rounded €3.8M is identity corroboration,
not the numeric source used by the importer.

Source: https://fifauteam.com/transfer-budget-list-fc-27-career-mode/

The supplemental capture hash is
`b2cc69975599fb071953398dd44f50996fd0413ca5070856c0ba9ebc85e8a48d`.
The original capture hash `faeb91863553cf29efc0660f015f8318b83c521f68dd6f4fe4cf3b324e2af330`
remains unchanged in the original source metadata. These are different raw
captures; the new entry records its own provenance. The frozen teams export
hash is `00c70c0a4dd7526110493b376de84cbcbbc3619aef25147a0926cae6d0ebbcdf`.

Reproduce after the original base builder:

```
node scripts/apply-fc27-rapid-budget.mjs BASE_JSON CAPTURE_HTML TEAMS_EXPORT OUTPUT_JSON
```

The script validates both frozen hashes, the unique EA ID/name/gender,
the unique source row and an empty destination. It never reads clubworth.
No Player, Club, League, Real data or snapshots are written.

The remaining 32 public EA IDs stay absent:
132681, 131464, 1598, 112638, 131461, 112372, 264, 211, 280, 111701,
263, 266, 101047, 393, 1884, 1874, 267, 278, 101059, 101100, 110468,
100135, 1961, 113888, 100325, 110075, 4, 110749, 543, 149, 143, 113301.

No proven budget mapping for these identities was found in the preserved
table. The native `teams` table has no budget field; `factory_teams` contains
only World XI (111072), not these clubs. Hyderabad and East Bengal source
rows do not prove a mapping to Sporting Club Delhi (113301) or United Tigers
(132681). No mapping by similar name, clubworth or historic edition is used.
