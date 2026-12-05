import { normalizedPlayerSnapshot } from '../lib/eaCatalogSemanticSync'
import type { NormalizedPlayer } from '../types/normalizedPlayer'
import type { TrackedPlayer, TrackingValue } from '../lib/eaRosterTracking'

/** EA ratings keep the existing mapper -> normalizer -> semantic snapshot chain. */
export function trackNormalizedEaPlayers(players: readonly NormalizedPlayer[]): TrackedPlayer[] {
  return players.map(p => {
    const s = normalizedPlayerSnapshot(p)
    return { eaId: s.externalId, birthDate: s.dateOfBirth?.slice(0, 10) ?? null, gender: null,
      fields: JSON.parse(JSON.stringify({ name: s.name, club: s.club, league: s.league, position: s.position,
        positions: s.secondaryPositions, overall: s.officialOverall, potential: s.potential,
        attributes: s.attributes, playStyles: s.playStyles })) as Record<string, TrackingValue> }
  })
}

// Adapter consumes existing Career Reader JSON; never decompresses a save, invokes
// FMT, installs a parser, or decodes unknown trait bits into invented meanings.
export function trackCareerReaderPlayers(records: readonly Record<string, unknown>[]): TrackedPlayer[] {
  const knownAttributes = ['acceleration', 'sprintspeed', 'finishing', 'shotpower', 'longshots', 'volleys', 'penalties',
    'vision', 'crossing', 'shortpassing', 'longpassing', 'curve', 'agility', 'balance', 'reactions', 'ballcontrol',
    'dribbling', 'interceptions', 'headingaccuracy', 'standingtackle', 'slidingtackle', 'jumping', 'stamina', 'strength',
    'aggression', 'attackposition', 'positioning', 'freekickaccuracy', 'composure', 'defensiveawareness', 'marking',
    'gkdiving', 'gkhandling', 'gkkicking', 'gkpositioning', 'gkreflexes']
  return records.map(r => {
    const fields: Record<string, TrackingValue> = {}, number = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
    for (const [input, output] of [['overallrating', 'overall'], ['potential', 'potential'], ['preferredposition1', 'position'],
      ['teamid', 'club'], ['leagueid', 'league']] as const) if (number(r[input])) fields[output] = r[input] as number
    const attributes = Object.fromEntries(knownAttributes.filter(k => number(r[k])).map(k => [k, r[k] as number]))
    if (Object.keys(attributes).length) fields.attributes = attributes
    const positions=[1,2,3,4].map(i=>r['preferredposition'+i]).filter(v=>Number.isInteger(v)&&Number(v)>=0) as number[]
    if(positions.length)fields.positions=positions
    const roles = Object.fromEntries(Object.entries(r).filter(([k, v]) => /^(role\d+(?:level|plus|plusplus)?|tacticalrole\d*)$/i.test(k) && number(v)))
    if (Object.keys(roles).length) fields.roles = roles as Record<string, TrackingValue>
    const traits = Object.fromEntries(Object.entries(r).filter(([k, v]) => /^(trait\d+|icontrait\d+|trait\d+v\w+)$/i.test(k) && number(v)))
    if (Object.keys(traits).length) fields.playStyles = { rawBitfields: traits as Record<string, TrackingValue>, semanticMapping: null }
    for (const [input, output] of [['wage', 'salary'], ['releaseclause', 'clause']] as const) if (number(r[input])) fields[output] = { raw: r[input] as number, currency: null, period: null, zeroMeaning: 'UNKNOWN' }
    if (number(r.contractvaliduntil)) fields.contract = { year: r.contractvaliduntil as number, precision: 'YEAR' }
    if (typeof r.extractedDisplayName === 'string') fields.name = r.extractedDisplayName
    // Integer EA birth dates use the existing reader's 1582-10-14 day origin.
    const birthDate = typeof r.birthDate === 'string' ? r.birthDate.slice(0, 10) : Number.isInteger(r.birthdate)
      ? new Date(Date.UTC(1582, 9, 14) + Number(r.birthdate) * 86400000).toISOString().slice(0, 10) : null
    return { eaId: String(r.playerid ?? r.eaId ?? ''), birthDate, gender: r.gender === 0 || r.gender === 1 ? String(r.gender) : null, fields }
  })
}
