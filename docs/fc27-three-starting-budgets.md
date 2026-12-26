# Three additional FC27 starting-budget references

The FIFA Game News FC27 Career Mode list explicitly identifies its budgets as
first-season starting budgets. The frozen EUR column supplies:

| EA ID | Male FC27 team | EUR reference |
|---|---|---|
|1961|Cardiff City|7,380,000|
|4|Bolton Wanderers|5,610,000|
|149|Lincoln City|4,850,000|

Source: https://www.fifagamenews.com/fc-27-career-mode-transfer-budgets/

Captured 26 December 2026, SHA-256
`e2bdc106ee0d28176dd31be7afc31ea56065d6d7f10cf2427ff794f6ee7143f1`.
Precision is the source's two decimals in millions. No extra precision is inferred.
The frozen EA teams export independently binds each exact ID, team name and
gender. Futship's FC27 pages keyed by those same EA IDs corroborate the club
identities; their missing transfer-budget values are not numeric sources:

- https://www.futship.com/team/1961-cardiff-city
- https://www.futship.com/team/4-bolton-wanderers
- https://www.futship.com/team/149-lincoln-city

FIFACM search records corroborate IDs but include historical-version URLs with
different budgets or zero. They are not used as the budget source. Direct
FIFACM capture was blocked (403); no access restriction was bypassed.
The 640-row first-season list contains no row for the remaining 29 public EA
identities. The Futship captures do not provide their transfer budgets either.
An absent or ambiguous budget stays absent, never zero or clubworth.

Run the offline, hash-pinned supplement against the previously published JSON:

```
node scripts/apply-fc27-three-starting-budgets.mjs BASE_JSON FROZEN_HTML TEAMS_EXPORT OUTPUT_JSON
```

It requires the exact 600-budget baseline and empty destinations, changing only
these three entries. All previous source metadata, stars and values are retained.
No database, Player, roster, Club, League, Real value or UI code is changed.
