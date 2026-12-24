import type { NativeFc27Profile } from './nativeFc27Profile.server'
/** A number is contextual: never carry it to a different displayed club. */
export function nativeShirtNumber(profile: NativeFc27Profile | null | undefined, displayedEaClubId?: string | null): number | null {
  if (!profile?.gameClub || !displayedEaClubId || profile.gameClub.eaTeamId !== displayedEaClubId) return null
  return profile.gameClubShirtNumber
}
export function profileBirthDate(value: string | null | undefined, locale: 'pt' | 'en'): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null
  return new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-GB', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
}
/** Existing groups and individual attributes, with no invented face/aggregate scores. */
export function nativeGoalkeeperGroups(a: Record<string, number>) {
  return {
    pace: { acceleration: a.acceleration, sprintSpeed: a.sprintspeed },
    shooting: { positioning: a.positioning, finishing: a.finishing, shotPower: a.shotpower, longShots: a.longshots, volleys: a.volleys, penalties: a.penalties },
    passing: { vision: a.vision, crossing: a.crossing, freeKickAccuracy: a.freekickaccuracy, shortPassing: a.shortpassing, longPassing: a.longpassing, curve: a.curve },
    dribbling: { agility: a.agility, balance: a.balance, reactions: a.reactions, ballControl: a.ballcontrol, dribblingStat: a.dribbling, composure: a.composure },
    defending: { interceptions: a.interceptions, headingAccuracy: a.headingaccuracy, defensiveAwareness: a.defensiveawareness, standingTackle: a.standingtackle, slidingTackle: a.slidingtackle },
    physical: { jumping: a.jumping, stamina: a.stamina, strength: a.strength, aggression: a.aggression },
  }
}

/** Project a confirmed shirt only for the same EA team in the displayed context. */
export function selectedClubShirt(club: { eaId: string; shirt?: number | null } | null | undefined, displayedEaClubId?: string | null) {
  const shirt = club?.shirt
  return club?.eaId && club.eaId === displayedEaClubId && typeof shirt === "number" && Number.isInteger(shirt) && shirt >= 1 && shirt <= 99 ? shirt : undefined
}
