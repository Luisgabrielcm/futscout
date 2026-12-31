/** Reviewed historical campaign facts for selected smaller clubs.
 * EA identity and primary source evidence stay server-side.
 * These results never count as titles.
 */
export type ClubCampaignMilestone = {
  competitionName: string
  edition: string
  season: number
  stage: 'SEMIFINAL' | 'RUNNER_UP' | 'LEAGUE_POSITION'
  position?: number
}

type ReviewedCampaign = ClubCampaignMilestone & {sourceUrl: string}
type ReviewedClub = {eaClubId: string; identitySourceUrl: string; editorialReason:string; campaigns: readonly ReviewedCampaign[]}

const reviewed: readonly ReviewedClub[] = [
  {
    eaClubId: '483',
    editorialReason:'A documented series of exceptional European campaigns for a club outside the established continental giants.',
    identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/villarreal-cf/483',
    campaigns: [
      {competitionName:'UEFA Champions League',edition:'2021/22',season:2021,stage:'SEMIFINAL',sourceUrl:'https://www.uefa.com/uefachampionsleague/history/clubs/70691--villarreal/'},
      {competitionName:'UEFA Europa League',edition:'2015/16',season:2015,stage:'SEMIFINAL',sourceUrl:'https://www.uefa.com/uefaeuropaleague/history/clubs/70691--villarreal/'},
      {competitionName:'UEFA Europa League',edition:'2010/11',season:2010,stage:'SEMIFINAL',sourceUrl:'https://www.uefa.com/uefaeuropaleague/history/clubs/70691--villarreal/'},
      {competitionName:'LaLiga',edition:'2007/08',season:2007,stage:'RUNNER_UP',sourceUrl:'https://www.laliga.com/en-GB/news/500-games-in-the-elite-for-villarreal'},
      {competitionName:'UEFA Champions League',edition:'2005/06',season:2005,stage:'SEMIFINAL',sourceUrl:'https://www.uefa.com/uefachampionsleague/history/clubs/70691--villarreal/'},
      {competitionName:'UEFA Cup',edition:'2003/04',season:2003,stage:'SEMIFINAL',sourceUrl:'https://www.uefa.com/uefaeuropaleague/history/clubs/70691--villarreal/'},
    ],
  },
  {
    eaClubId: '1943',
    editorialReason:'Documented top-flight placements and promotion campaign for a club with a limited top-flight history.',
    identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/afc-bournemouth/1943',
    campaigns: [
      {competitionName:'Premier League',edition:'2025/26',season:2025,stage:'LEAGUE_POSITION',position:6,sourceUrl:'https://www.afcb.co.uk/news/2026/may/24/match-report-v-forest/'},
      {competitionName:'Championship',edition:'2021/22',season:2021,stage:'RUNNER_UP',sourceUrl:'https://www.premierleague.com/en/news/4075565'},
      {competitionName:'Premier League',edition:'2016/17',season:2016,stage:'LEAGUE_POSITION',position:9,sourceUrl:'https://www.premierleague.com/en/news/2603059'},
    ],
  },
  {
    eaClubId: '1808',
    editorialReason:'Documented exceptional cup runs and European-qualification league campaign.',
    identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/brighton/1808',
    campaigns: [
      {competitionName:'FA Cup',edition:'2022/23',season:2022,stage:'SEMIFINAL',sourceUrl:'https://www.thefa.com/news/2023/apr/23/emirates-fa-cup-semi-final-report-20230423'},
      {competitionName:'Premier League',edition:'2022/23',season:2022,stage:'LEAGUE_POSITION',position:6,sourceUrl:'https://www.premierleague.com/en/news/3486463'},
      {competitionName:'FA Cup',edition:'2018/19',season:2018,stage:'SEMIFINAL',sourceUrl:'https://www.thefa.com/news/2019/apr/06/mancity-brighton-facupsf-060419'},
      {competitionName:'FA Cup',edition:'1982/83',season:1982,stage:'RUNNER_UP',sourceUrl:'https://www.brightonandhovealbion.com/media-article/All-things-Brighton-beautiful'},
    ],
  },
  {
    eaClubId: '1925',
    editorialReason:'Documented cup semifinal and exceptional top-flight league placement.',
    identitySourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/brentford/1925',
    campaigns: [
      {competitionName:'Premier League',edition:'2022/23',season:2022,stage:'LEAGUE_POSITION',position:9,sourceUrl:'https://www.premierleague.com/en/news/4075529'},
      {competitionName:'EFL Cup',edition:'2020/21',season:2020,stage:'SEMIFINAL',sourceUrl:'https://www.brentfordfc.com/en/news/article/tottenham-hotspur-2-brentford-0-540501'},
    ],
  },
  {
    eaClubId:'144',
    identitySourceUrl:'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/fulham/144',
    editorialReason:'The first major European final is an exceptional documented campaign, rather than a title or an inferred size ranking.',
    campaigns:[{competitionName:'UEFA Europa League',edition:'2009/10',season:2009,stage:'RUNNER_UP',sourceUrl:'https://www.uefa.com/uefaeuropaleague/news/0250-0c50f4f42d9b-b99f75c54493-1000--forlan-double-gives-atletico-glory/'}],
  },
  {
    eaClubId:'12',
    identitySourceUrl:'https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/middlesbrough/12',
    editorialReason:'The club’s first European final is a documented exceptional campaign, independently of the incomplete trophy archive.',
    campaigns:[{competitionName:'UEFA Cup',edition:'2005/06',season:2005,stage:'RUNNER_UP',sourceUrl:'https://www.uefa.com/uefaeuropaleague/news/0252-0cd9b1313b03-1633022547b9-1000--sevilla-run-away-with-the-trophy/'}],
  },
]

/** Editorial review is per identity and sporting context. A missing or partial
 * title total is never a classifier. New clubs require an explicit reason and
 * a dated, competition-specific proof; continental giants remain excluded. */
export const clubCampaignEditorialPolicy = 'INDIVIDUAL_EXCEPTIONAL_CAMPAIGN_REVIEW_V1'

/** Explicit club review avoids treating an incomplete title archive as a size ranking. */
export function hasClubCampaignHighlights(eaClubId: string): boolean {
  return reviewed.some(item => item.eaClubId === eaClubId)
}

export function clubCampaignMilestones(eaClubId: string): ClubCampaignMilestone[] {
  const club=reviewed.find(item => item.eaClubId === eaClubId)
  return (club?.campaigns??[])
    .map(({competitionName,edition,season,stage,position}) => ({competitionName,edition,season,stage,...(position===undefined?{}:{position})}))
    .sort((a,b) => b.season-a.season || a.competitionName.localeCompare(b.competitionName))
}
