# Catalogue UX and public consistency

The full PlayerCard remains the shared PR93 component. Compact rows are an optional
view of the same server-paginated page, not another catalogue or data source.
Both views use `playerCardEconomics`; list preferences are local to the browser.
No complete player dataset, private runtime package or provider export is sent to
the preference component. Choosing columns or changing the view performs no query.

`realPublicEconomics` centralizes the existing Real profile policy for salary,
contract and clause, including manual/research ownership, corroborated references,
explicit Game fallback provenance, missing values and original currencies. The
catalogue mapper and economic filtering/order reader use this same policy. A Game
salary does not become a verified real contract. Non-EUR amounts without an approved
conversion do not participate in numeric EUR filters. Retirement and free agency
require independent membership evidence; missing club metadata is not evidence.

Age and OVR bounds are applied before pagination in both SQL paths. Additional
personal filters use the selected edition's identity-bound values where present,
with the same fallback rules as the player mapper. The extra personal relation is
created only when those filters are used; existing indexed catalogue rows retain
their shape and identity. Unknown attributes never match a numeric lower bound.

Profiles place the context selector before economic information. Section links
target existing sections; goalkeeper-only and unavailable sections are not invented.
Unavailable Real history is retained in disclosures. Real profiles keep transfers
and the existing inactive-by-default advertising slot, without Game alternatives.

Release gates must validate the same final commit, the complete eligible population,
PT/EN, Game/Real, both views and the required responsive widths. Record source
version, comparison coverage and exclusions explicitly. Component fixtures cannot
replace the final Next application rehearsal or public post-publication verification.
No migrations, player updates, model changes, Analytics or advertising activation
are part of this code release. Promotion remains exclusively journalled by the
catalogue promoter, with the observed prior deployment retained for recovery.
