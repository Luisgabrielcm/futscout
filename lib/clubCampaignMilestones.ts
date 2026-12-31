/** Reviewed historical campaign facts. Facts are separate from the honours publication.
 * Source identifiers stay server-side; only edition and stage reach the public view.
 */
export type ClubCampaignMilestone = {
  competitionName: string
  edition: string
  season: number
  stage: 'SEMIFINAL'
}

const reviewed: readonly (ClubCampaignMilestone & {
  eaClubId: string
  officialClubId: string
  sourceUrl: string
})[] = [
  {
    eaClubId: '483',
    officialClubId: '70691',
    competitionName: 'UEFA Champions League',
    edition: '2021/22',
    season: 2021,
    stage: 'SEMIFINAL',
    sourceUrl: 'https://pt.uefa.com/uefachampionsleague/history/clubs/70691--villarreal/',
  },
  {
    eaClubId: '483',
    officialClubId: '70691',
    competitionName: 'UEFA Champions League',
    edition: '2005/06',
    season: 2005,
    stage: 'SEMIFINAL',
    sourceUrl: 'https://pt.uefa.com/uefachampionsleague/history/clubs/70691--villarreal/',
  },
]

/** Only clubs reviewed for the smaller-club history treatment show notable campaigns. */
export function hasClubCampaignHighlights(eaClubId: string): boolean {
  return reviewed.some(item => item.eaClubId === eaClubId)
}

export function clubCampaignMilestones(eaClubId: string): ClubCampaignMilestone[] {
  return reviewed
    .filter(item => item.eaClubId === eaClubId)
    .map(({competitionName,edition,season,stage}) => ({competitionName,edition,season,stage}))
    .sort((a,b) => b.season-a.season)
}
