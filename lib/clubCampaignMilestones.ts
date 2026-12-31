/** Reviewed historical campaign facts for selected smaller clubs.
 * EA club identity and primary source evidence stay server-side.
 * These results never count as titles.
 */
export type ClubCampaignMilestone = {
  competitionName: string
  edition: string
  season: number
  stage: 'SEMIFINAL' | 'RUNNER_UP' | 'LEAGUE_POSITION'
  position?: number
}

const reviewed: readonly (ClubCampaignMilestone & {
  eaClubId: string
  identitySourceUrl: string
  sourceUrl: string
})[] = [
  {
    eaClubId: '483', identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/villarreal-cf/483',
    competitionName: 'UEFA Champions League', edition: '2021/22', season: 2021, stage: 'SEMIFINAL',
    sourceUrl: 'https://www.uefa.com/uefachampionsleague/history/clubs/70691--villarreal/',
  },
  {
    eaClubId: '483', identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/villarreal-cf/483',
    competitionName: 'UEFA Champions League', edition: '2005/06', season: 2005, stage: 'SEMIFINAL',
    sourceUrl: 'https://www.uefa.com/uefachampionsleague/history/clubs/70691--villarreal/',
  },
  ...(['2015/16','2010/11','2003/04'] as const).map(edition=>({
    eaClubId: '483',
    identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/villarreal-cf/483',
    competitionName: edition==='2003/04'?'UEFA Cup':'UEFA Europa League', edition, season: Number(edition.slice(0,4)), stage: 'SEMIFINAL' as const,
    sourceUrl: 'https://www.uefa.com/uefaeuropaleague/history/clubs/70691--villarreal/',
  })),
  {
    eaClubId: '483', identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/villarreal-cf/483',
    competitionName: 'LaLiga', edition: '2007/08', season: 2007, stage: 'RUNNER_UP',
    sourceUrl: 'https://www.laliga.com/en-GB/news/500-games-in-the-elite-for-villarreal',
  },
  {
    eaClubId: '1943', identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/afc-bournemouth/1943',
    competitionName: 'Premier League', edition: '2025/26', season: 2025, stage: 'LEAGUE_POSITION', position: 6,
    sourceUrl: 'https://www.afcb.co.uk/news/2026/may/24/match-report-v-forest/',
  },
  {
    eaClubId: '1943', identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/afc-bournemouth/1943',
    competitionName: 'Championship', edition: '2021/22', season: 2021, stage: 'RUNNER_UP',
    sourceUrl: 'https://www.premierleague.com/en/news/4075565',
  },
  {
    eaClubId: '1943', identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/afc-bournemouth/1943',
    competitionName: 'Premier League', edition: '2016/17', season: 2016, stage: 'LEAGUE_POSITION', position: 9,
    sourceUrl: 'https://www.premierleague.com/en/news/2603059',
  },
]

/** Explicit club review avoids treating an incomplete title archive as a size ranking. */
export function hasClubCampaignHighlights(eaClubId: string): boolean {
  return reviewed.some(item => item.eaClubId === eaClubId)
}

export function clubCampaignMilestones(eaClubId: string): ClubCampaignMilestone[] {
  return reviewed
    .filter(item => item.eaClubId === eaClubId)
    .map(({competitionName,edition,season,stage,position}) => ({competitionName,edition,season,stage,...(position===undefined?{}:{position})}))
    .sort((a,b) => b.season-a.season || a.competitionName.localeCompare(b.competitionName))
}
