# EA FC27 official visual resources

The proprietor reports supplier authorization for original PlayStyles, PlayStyles+, player portraits, crests, logos and flags, and explicitly authorizes Game publication. The source contract/document, duration and expiry were not supplied in this conversation; this receipt records the owner declaration, not independent contractual review. No authorization is inferred from purchase of the game or extended to unrelated third-party resources.

The first incremental release selects the 36 original normal and 36 original gold PlayStyle textures from existing validated exports. Texture identities 29 (Enforcer) and 32 (Cross Claimer) use the subsequent named official-asset visual matches. Player abilities, levels, PT/EN names and layout are unchanged. Original FutScout SVGs remain available for rollback.

Rollback: promote the preceding Production deployment; no database rollback or migration is needed. The asset registry is the only functional change.

The build 1202 crest release is limited to the 14 reviewed original EA files listed in [the crest receipt](fc27-legacy-crests-build-1202.json). The owner confirmed the applicable scope for Game publication. The receipt binds the reviewed PNG and Legacy texture hashes to EA and FutScout club IDs. United Tigers SC uses the original generic EA artwork. Lazio retains EA ID 115841, its existing FutScout ID and slug. The six tournament marks and the changed ISL file require their own verified asset match and applicable authorization.

The [competition visual registry](../lib/fc27NativeCompetitionVisuals.json) records seven PNG exports supplied by the owner from FIFA Editor Tool 2.3.1, matched against the FC27 build 1202 competition identifiers and checked visually. It binds each published PNG to its SHA-256 and indexed Legacy texture path. The Game version of Carabao Cup uses the original EFL Cup mark present in the export. The Indian Super League entry uses the original EA export under the reported Game authorization. Any separate third-party ISL SVG requires its own authorization.

The six tournaments use EA-scoped directory entries because they have no confirmed FutScout league identity or roster in the native snapshot. The shared Game registry is the publication source. Reuse the exact associations and hashes on later builds until a verified replacement is available. Discovery of a new texture or identity is a review trigger before changing public artwork.
