/** Explicit provider identities and separately reviewed edition labels. Never a name matcher or a Game mapping. */
export const REAL_COMPETITION_IDENTITIES = [
    { id: 140, season: 2026, name: "La Liga", type: "League", country: "Spain", edition: "2026/27", evidence: "https://www.laliga.com/laliga-easports/resultados/2026-27/jornada-17" },
    { id: 143, season: 2026, name: "Copa del Rey", type: "Cup", country: "Spain", edition: "2026/27", evidence: "https://rfef.es/es/noticias/fechas-horarios-y-televisiones-de-los-dieciseisavos-de-copa" },
    { id: 2, season: 2026, name: "UEFA Champions League", type: "Cup", country: "World", edition: "2026/27", evidence: "https://www.uefa.com/uefachampionsleague/news/02a8-2174c9e9019d-f909a77bd77a-1000--do-not-publish-202627-champions-league-all-the-league-phase-fixtures/" },
    { id: 3, season: 2026, name: "UEFA Europa League", type: "Cup", country: "World", edition: "2026/27", evidence: "https://www.uefa.com/uefaeuropaleague/news/02a8-2177782493b9-69ba3288701d-1000--2026-27-uefa-europa-league-league-phase-fixtures-by-team/" },
    { id: 848, season: 2026, name: "UEFA Europa Conference League", type: "Cup", country: "World", edition: "2026/27", evidence: "https://www.uefa.com/uefaconferenceleague/news/02a8-217779a8ad3a-b4c75bb82a48-1000--conference-league-league-phase-fixtures-and-results-by-team/" },
    { id: 556, season: 2026, name: "Super Cup", type: "Cup", country: "Spain", edition: "2027", evidence: "https://rfef.es/es/noticias/la-rfef-presenta-en-estambul-la-supercopa-de-espana-2027" },
] as const;
export const realCompetitionIdentity = (id: number, season: number) => REAL_COMPETITION_IDENTITIES.find(r => r.id === id && r.season === season);
