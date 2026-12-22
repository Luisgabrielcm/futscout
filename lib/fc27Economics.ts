// FC27 save references are separate from real contracts and all market values.
export const FC27_SAVE_SHA = '6e90e8a2dcebc636f65ea90bb8d49850a23ae0617247dfadf0128933a2fc5100'
export type FC27Gate = Readonly<{
  currency: string | null; period: 'WEEK' | null; unitEvidence: string | null;
  commercialRights: 'CONFIRMED' | 'UNKNOWN'; rightsEvidence: string | null;
  launchDecision?: 'OWNER_AUTHORIZED_GAME_REFERENCE'; operationalAuthorizationRef?: string;
  artifactHash: string | null; enabled: boolean;
}>
// Direct user confirmation, not automated verification of every player.
export const FC27_UNIT_CONFIRMATION = Object.freeze({ status: 'USER_CONFIRMED' as const,
  recordedAt: '2026-12-03T12:52:45-04:00', currency: 'EUR' as const, period: 'WEEK' as const,
  evidenceRef: 'docs/fc27-economic-integration.md#unit-confirmation-2026-12-03',
  validationScope: 'Career display units and previously confirmed numeric samples; not 21868 individual UI checks' })
// Owner confirmation is recorded separately from an independently inspected license.
// The exact manifest remains inactive unless explicitly enabled in this deployment.
export const FC27_RELEASE_BINDING = Object.freeze({
  artifactHash: '5be5df34dc256ab94cd529f39c34840b59eaacb58a609bcdf6fce3ee9c1355f1',
  rightsEvidence: 'USER_DECLARATION_COMMERCIAL_ISSUE_RESOLVED_2026-12-04',
  rightsEvidenceType: 'USER_CONFIRMED' as const,
})
export function fc27ReleaseGate(enabled = false): FC27Gate { return Object.freeze({ currency: 'EUR', period: 'WEEK', unitEvidence: FC27_UNIT_CONFIRMATION.evidenceRef,
  commercialRights: 'CONFIRMED', rightsEvidence: FC27_RELEASE_BINDING.rightsEvidence,
  artifactHash: FC27_RELEASE_BINDING.artifactHash, enabled,
  launchDecision: 'OWNER_AUTHORIZED_GAME_REFERENCE',
  operationalAuthorizationRef: 'docs/fc27-salary-policy-v2.md#operational-authorization' }) }
export const FC27_POLICY = fc27ReleaseGate(process.env.FUTSCOUT_FC27_ECONOMICS_ENABLED === '1')
export function fc27PublicationReady(gate: FC27Gate) {
  // Operational authorization does not satisfy the separate commercial gate.
  // The owner explicitly requires optimization-only publication while it is open.
  const authorized = gate.commercialRights === 'CONFIRMED' && !!gate.rightsEvidence?.trim()
  return gate.enabled && Intl.supportedValuesOf('currency').includes(gate.currency ?? '') && gate.period === 'WEEK' &&
    !!gate.unitEvidence?.trim() && authorized &&
    /^[a-f0-9]{64}$/.test(gate.artifactHash ?? '')
}
export type CareerEconomicView = Readonly<{
  salary: { amount: number; currency: string; period: 'WEEK' } | null;
  contractYear: number | null;
  squadContractYear?: number;
  clause: { status: 'YES' | 'UNKNOWN'; amount: number | null; currency: string | null; reference?: { sourceContext: 'GAME' | 'REAL'; verifiedRealContract: false; evidenceRef: string; nativeSaveSHA256?: string } };
  source: 'EA SPORTS FC 27';
}>
export type SaveEconomicRow = { eaId: number; wageOriginalRaw: number; contractValidUntilRaw: number;
  releaseClauseRaw: number; birthDate: string | null; fictionalEvidence: string | null }
export const FC27_SALARY_POLICY_VERSION = 'fc27-game-real-salary-v3'
export type RealIdentityEvidence = {
  eaId: number; birthDate: string; evidenceRef: string; status: 'REAL_CONFIRMED' | 'FICTIONAL_CONFIRMED'
}
export type SaveBirthException = { eaId: number; canonicalBirthDate: string; saveBirthDate: string; evidenceRef: string }
export type CatalogIdentity = { id: string; externalId: string | null; birthDate: string | null; hasRealIdentity: boolean;
  realIdentityEvidence?: RealIdentityEvidence; saveBirthException?: SaveBirthException }
export function validSaveBirthException(row: SaveEconomicRow, local: CatalogIdentity) {
  const proof = local.saveBirthException
  return !!proof && proof.eaId === row.eaId && local.externalId === String(row.eaId) &&
    proof.canonicalBirthDate === local.birthDate && proof.saveBirthDate === row.birthDate &&
    proof.canonicalBirthDate !== proof.saveBirthDate && /^[a-f0-9]{64}$/.test(proof.evidenceRef) &&
    !row.fictionalEvidence && !!confirmedRealIdentityRef(local)
}
// Existing confirmed identities remain valid. A new documentary proof can be
// supplied without an API association; it must bind this exact EA ID and DOB.
// Missing external linkage is UNKNOWN, never evidence that a player is fictional.
export function confirmedRealIdentityRef(local: CatalogIdentity): string | null {
  const evidence = local.realIdentityEvidence
  if (evidence) return evidence.status === 'REAL_CONFIRMED' && String(evidence.eaId) === local.externalId &&
    evidence.birthDate === local.birthDate && evidence.evidenceRef.trim() ? evidence.evidenceRef : null
  return local.hasRealIdentity ? 'EXISTING_CONFIRMED_REAL_IDENTITY' : null
}
export type CareerIdentityClass = 'GAME_AND_REAL' | 'GAME_ONLY' | 'REAL_ONLY' | 'FICTIONAL_GAME_PLAYER' | 'IDENTITY_CONFLICT' | 'UNMATCHED'
export function classifyCareerIdentity(row: SaveEconomicRow | undefined, locals: readonly CatalogIdentity[]): CareerIdentityClass {
  if (locals.length > 1) return 'IDENTITY_CONFLICT'
  const local = locals[0]
  if (!row) return local && confirmedRealIdentityRef(local) ? 'REAL_ONLY' : 'UNMATCHED'
  if (!local) return row.fictionalEvidence ? 'FICTIONAL_GAME_PLAYER' : 'UNMATCHED'
  if (local.externalId !== String(row.eaId) || !row.birthDate || !local.birthDate ||
    row.birthDate !== local.birthDate && !validSaveBirthException(row, local))
    return 'IDENTITY_CONFLICT'
  if (local.realIdentityEvidence && (String(local.realIdentityEvidence.eaId) !== local.externalId ||
    local.realIdentityEvidence.birthDate !== local.birthDate || !local.realIdentityEvidence.evidenceRef.trim())) return 'IDENTITY_CONFLICT'
  if (row.fictionalEvidence || local.realIdentityEvidence?.status === 'FICTIONAL_CONFIRMED')
    return confirmedRealIdentityRef(local) || local.hasRealIdentity ? 'IDENTITY_CONFLICT' : 'FICTIONAL_GAME_PLAYER'
  return confirmedRealIdentityRef(local) ? 'GAME_AND_REAL' : 'GAME_ONLY'
}
export function careerView(row: SaveEconomicRow, gate: FC27Gate): CareerEconomicView | undefined {
  if (!fc27PublicationReady(gate)) return undefined
  if (![row.eaId, row.wageOriginalRaw, row.contractValidUntilRaw, row.releaseClauseRaw].every(Number.isSafeInteger) ||
      row.eaId <= 0 || row.wageOriginalRaw <= 0 || row.releaseClauseRaw < 0 ||
      row.contractValidUntilRaw < 1900 || row.contractValidUntilRaw > 2200) throw Error('FC27_INVALID_RECORD')
  return { salary: { amount: row.wageOriginalRaw, currency: gate.currency!, period: 'WEEK' },
    contractYear: row.contractValidUntilRaw,
    clause: row.releaseClauseRaw > 0 ? { status: 'YES', amount: row.releaseClauseRaw, currency: gate.currency } :
      { status: 'UNKNOWN', amount: null, currency: null }, source: 'EA SPORTS FC 27' }
}
export type EconomicCell = { value: string; source: string; method?: 'FC27_EXTRACTED'; sourceUrl?: string }
export type CareerEconomicCells = { salary: EconomicCell | null; contract: EconomicCell | null; clause: EconomicCell | null }
export function squadGameContractCell(view: CareerEconomicView | undefined, locale: 'pt' | 'en'): EconomicCell | null {
  return view?.squadContractYear ? { value: String(view.squadContractYear),
    source: locale === 'pt' ? 'EA SPORTS FC 27 · Elenco oficial' : 'EA SPORTS FC 27 · Official squad' } : null
}
const careerCurrencyFormats = Object.fromEntries((['pt', 'en'] as const).flatMap(locale =>
  ['EUR', 'USD', 'GBP'].map(currency => [
    locale + currency,
    new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }),
  ] as const),
))

export function careerEconomicCells(view: CareerEconomicView | undefined, locale: 'pt' | 'en', context: 'GAME' | 'REAL'): CareerEconomicCells {
  const empty = { salary: null, contract: null, clause: null }
  if (!view) return empty
  const source = context === 'GAME' ? 'EA SPORTS FC 27' : locale === 'pt' ? 'EA SPORTS FC 27 · Referência do jogo — não é contrato real confirmado' : 'EA SPORTS FC 27 · Game reference — not a verified real contract'
  const money = (n: number, currency: string) => (careerCurrencyFormats[locale + currency] ??
    new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : 'en-GB', { style: 'currency', currency, maximumFractionDigits: 0 })).format(n)
  return { salary: view.salary ? { value: money(view.salary.amount, view.salary.currency) + (locale === 'pt' ? '/semana' : '/week'), source, method: 'FC27_EXTRACTED' } : null,
    contract: view.contractYear ? { value: String(view.contractYear), source } : null,
    clause: view.clause.status === 'YES' && view.clause.amount !== null && view.clause.currency ? { value: money(view.clause.amount, view.clause.currency), source: view.clause.reference?.sourceContext === 'REAL' ? locale === 'pt' ? 'Registro Game existente' : 'Existing Game record' : source } : null }
}
// Salary policy v2: eligible FC27 salary is the principal reference. This does
// not change contract/clause precedence, including a confirmed explicit NO.
export function preferExistingReal(existing: CareerEconomicCells, fallback: CareerEconomicCells): CareerEconomicCells {
  return { salary: fallback.salary ?? existing.salary, contract: existing.contract ?? fallback.contract, clause: existing.clause ?? fallback.clause }
}
