import type { Locale } from './config'
const messages = {
  back: ['Voltar para Confederações', 'Back to Confederations'],
  title: ['Confederações', 'Confederations'], teams: ['Seleções no Game', 'In-game national teams'], team: ['Seleção no Game', 'In-game national team'],
  callup: ['Convocação Game', 'Game call-up'], allCountries: ['Todos os jogadores deste país', 'All players from this country'],
  countries: ['Países / nacionalidades — todos os jogadores', 'Countries / nationalities — all players'],
  notice: ['Somente seleções presentes nesta edição e vínculos de convocação comprovados. Nacionalidade não significa convocação.',
    'Only national teams present in this edition and documented call-up memberships. Nationality does not establish a call-up.'],
  rosterNotice: ['Convocação do jogo, não uma convocação atual do futebol real. Nenhum jogador é incluído apenas pela nacionalidade.',
    'An in-game call-up, not a current real-life national squad. Players are never included solely by nationality.'],
  native: ['vínculos Game comprovados', 'documented Game memberships'],
  availability: ['A disponibilidade no catálogo é conferida na convocação.', 'Catalog availability is checked on the call-up page.'],
  unavailable: ['Convocação indisponível', 'Call-up unavailable'], partial: ['Convocação parcial', 'Partial call-up'], complete: ['Convocação completa no catálogo', 'Complete call-up in the catalog'],
  missing: ['As seleções desta edição ainda não estão disponíveis.', 'National teams for this edition are not available yet.'],
  partialNotice: ['Exibimos somente os jogadores com vínculo comprovado e disponíveis no catálogo. Não completamos a convocação por suposição.',
    'Only documented members available in the catalog are shown. Missing call-ups are never filled by assumption.'],
  found: ['resultados nesta convocação', 'results in this call-up'], available: ['disponíveis no catálogo', 'available in the catalog'],
  noTeams: ['Nenhuma seleção encontrada.', 'No national teams found.'], search: ['Buscar seleção', 'Search national teams'],
} as const
export function confederationText(locale: Locale, key: keyof typeof messages) { return messages[key][locale === 'pt' ? 0 : 1] }
