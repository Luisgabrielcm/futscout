# FC27 SoFIFA transfer-budget references

These 26 previously empty references are keyed by native male EA team ID.
The observed source is the explicit transfer-budget field on SoFIFA FC27,
roster 270012 dated 16 December 2026. It is not club worth, a squad-value
estimate, real-world finances or a balance from a user save.

The source displayed precision is retained (millions to one decimal or whole
thousands). No absent amount is changed to zero and no earlier reference
is overwritten. Game availability/selectability is a separate question; a
reported budget does not prove that a club is selectable in every Career setup.

Frozen rendered-browser evidence SHA-256:
`b9eb00dfd4b9d2fc64ad7f92c4bb866b6c929ff1053de5bf390f884ed84faac2`.
Native EA export SHA-256:
`00c70c0a4dd7526110493b376de84cbcbbc3619aef25147a0926cae6d0ebbcdf`.

| EA ID | Source name | EUR displayed | Source roster |
|---|---|---|---|
|132681|United Tigers SC|€363K|[270012](https://sofifa.com/team/132681/270012/)|
|1598|Bahia|€16.3M|[270012](https://sofifa.com/team/1598/270012/)|
|112638|Buriram United|€5.1M|[270012](https://sofifa.com/team/112638/270012/)|
|131461|Inter Kashi|€627K|[270012](https://sofifa.com/team/131461/270012/)|
|112372|Ludogorets|€3.4M|[270012](https://sofifa.com/team/112372/270012/)|
|264|Omonia Nicosia|€7.6M|[270012](https://sofifa.com/team/264/270012/)|
|211|Dinamo Zagreb|€8.5M|[270012](https://sofifa.com/team/211/270012/)|
|280|Olympiacos FC|€27.3M|[270012](https://sofifa.com/team/280/270012/)|
|111701|Al Ain|€8M|[270012](https://sofifa.com/team/111701/270012/)|
|263|Hajduk Split|€6.7M|[270012](https://sofifa.com/team/263/270012/)|
|266|SK Slavia Praha|€10.3M|[270012](https://sofifa.com/team/266/270012/)|
|101047|Dynamo Kyiv|€9.7M|[270012](https://sofifa.com/team/101047/270012/)|
|393|PAOK|€16.7M|[270012](https://sofifa.com/team/393/270012/)|
|1884|Panathinaikos FC|€7.4M|[270012](https://sofifa.com/team/1884/270012/)|
|1874|Ferencvárosi Torna Club|€7M|[270012](https://sofifa.com/team/1874/270012/)|
|267|Sparta Praha|€9.2M|[270012](https://sofifa.com/team/267/270012/)|
|101059|Shakhtar Donetsk|€16.8M|[270012](https://sofifa.com/team/101059/270012/)|
|101100|Atlético Nacional|€10.4M|[270012](https://sofifa.com/team/101100/270012/)|
|110468|Viktoria Plzeň|€6.2M|[270012](https://sofifa.com/team/110468/270012/)|
|100135|APOEL FC|€7.2M|[270012](https://sofifa.com/team/100135/270012/)|
|113888|Qarabağ FK|€4.4M|[270012](https://sofifa.com/team/113888/270012/)|
|100325|HJK Helsinki|€1.6M|[270012](https://sofifa.com/team/100325/270012/)|
|110075|FCV Farul Constanța|€2M|[270012](https://sofifa.com/team/110075/270012/)|
|543|SSV Jahn Regensburg|€1.5M|[270012](https://sofifa.com/team/543/ssv-jahn-regensburg/270012/?r=270012&set=true)|
|143|Exeter City|€1.4M|[270012](https://sofifa.com/team/143/270012/)|
|278|AEK Athens|€12.5M|[270012](https://sofifa.com/team/278/aek-athens/270012/)|

Reproduce offline:

```
node scripts/apply-fc27-sofifa-budgets.mjs BASELINE_JSON BROWSER_EVIDENCE NATIVE_EA_EXPORT OUTPUT_JSON
```

The importer pins all three inputs and admits only the exact 26 IDs. It makes
no network calls, database writes, identity changes or player/Real updates.
