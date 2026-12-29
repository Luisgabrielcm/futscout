import type { Locale } from './config'
const messages = {
  title: ['Encontre o jogador ideal', 'Find your ideal player'],
  subtitle: ['Explore jogadores, clubes e campeonatos do EA FC 27.', 'Explore EA FC 27 players, clubs and competitions.'],
  shortcuts: ['Atalhos de pesquisa', 'Search shortcuts'],
  prospects: ['Jovens promessas', 'Young prospects'], freeAgents: ['Agentes livres', 'Free agents'],
  potential: ['Maiores potenciais', 'Highest potential'], bargains: ['Contratações econômicas', 'Budget signings'],
  clubs: ['Explore os clubes', 'Explore clubs'], competitions: ['Campeonatos', 'Competitions'],
  rankings: ['Rankings do FutScout', 'FutScout rankings'], challenges: ['Desafios de Modo Carreira', 'Career Mode challenges'],
  overall: ['Overall', 'Overall'], potentialRank: ['Potencial', 'Potential'], market: ['Mercado', 'Market value'], all: ['Ver todos', 'View all'],
  rebuild: ['Reconstruir o elenco', 'Rebuild the squad'], develop: ['Revelar jovens talentos', 'Develop young talent'],
  grow: ['Construir uma nova força', 'Build a new contender'], promote: ['Conquistar o acesso', 'Win promotion'], compete: ['Voltar ao topo', 'Return to the top'],
} as const
export type HomeMessage = keyof typeof messages
export function homeText(locale: Locale, key: HomeMessage) { return messages[key][locale === 'en' ? 1 : 0] }
