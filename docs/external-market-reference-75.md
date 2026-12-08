# Owner-supplied external market references, 75-player scope

The owner expressly authorized all 75 candidates in both Game and Real, including disclosed discrepancies. Exact input SHA-256: `70d3200db0b1a05d806ceeb052ff97e53c29a307dcf8b137f14199dcb7635034`. Individual IDs, person IDs, dates, amounts and state hashes are bound in `lib/economicData/externalReferenceScope.json`.

Provider is TRANSFERMARKT_REFERENCE, context REAL_WORLD, policy owner-external-reference-75-v1. These are owner-supplied references attributed to Transfermarkt; the original export is not independently authenticated. The decision is operational and grants no third-party license. HIGH confidence records person matching, not independent verification of price. The UI explicitly states this provenance and never calls the price a native FC27 value.

Only missing Current slots may be selected. Existing prices and the two held Current entries must remain unchanged. The existing transactional writer rechecks EA ID, birthdate, immutable source hash and expected absent Current. No migrations, new players or API collection are needed. Both contexts intentionally consume the same selected reference.

Before execution, attest the isolated direct connection and compare the Production cluster with the Console receipt. Preserve a read-only protected baseline, intent before each operation, one transaction at a time, independent readback, and stop on conflict or unknown result. Reconcile by request ID and scoped state hash; never automatically repeat an uncertain write. Rollback removes only the newly selected Current with its expected observation ID/revision, keeping State and Observation history. Deploy rollback is the previous exact SHA/deployment; it must not trigger an automatic data rollback.

For the 19,258-player priority universe, 75 confirmed new selections would change 11,911 displayable values to 11,986. Counts alone are insufficient: compare all protected observations/state hashes and the 75 individual reader results. Runtime remains read-only.
