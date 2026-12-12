import type { Locale } from "./config"

const messages = {
  pt: {
    title: "Continue sua busca", intro: "Encontre outras opções para seu elenco no EA SPORTS FC.",
    position: "Opções na mesma posição", positionHint: "Compare atributos e estilos de jogo.",
    youth: "Até 21 anos nesta posição", youthHint: "Explore por potencial no Modo Carreira.",
    league: "Nesta posição e liga", leagueHint: "Veja alternativas no mesmo campeonato do jogo.",
    recent: "Vistos nesta sessão", recentHint: "Retome os perfis que você acabou de explorar. Histórico apenas nesta aba.",
    clear: "Limpar histórico", open: "Explorar jogadores →",
  },
  en: {
    title: "Continue your search", intro: "Find more options for your squad in EA SPORTS FC.",
    position: "Options in the same position", positionHint: "Compare attributes and play styles.",
    youth: "Age 21 and under in this position", youthHint: "Explore by Career Mode potential.",
    league: "Same position and league", leagueHint: "Find alternatives in the same in-game competition.",
    recent: "Viewed this session", recentHint: "Return to profiles you just explored. History stays in this tab.",
    clear: "Clear history", open: "Explore players →",
  },
} as const

export function discoveryText(locale: Locale, key: keyof typeof messages.pt) {
  return messages[locale][key]
}
