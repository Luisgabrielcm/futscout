// FC26/27 split: trait2 starts after the 30 bits in trait1.
export const careerTraits = [
  {
    mask: 256,
    key: "solid-player",
    pt: {
      label: "Jogador resistente",
      description: "Traço de resistência física registrado no Modo Carreira."
    },
    en: {
      label: "Solid Player",
      description: "Career Mode trait associated with physical resilience."
    }
  },
  {
    mask: 512,
    key: "team-player",
    pt: {
      label: "Jogador de equipe",
      description: "Traço do Modo Carreira associado ao jogo coletivo."
    },
    en: {
      label: "Team Player",
      description: "Career Mode trait associated with a team-oriented profile."
    }
  },
  {
    mask: 2048,
    key: "injury-prone",
    pt: {
      label: "Propenso a lesões",
      description: "Traço do Modo Carreira que indica predisposição a lesões."
    },
    en: {
      label: "Injury Prone",
      description: "Career Mode trait indicating a predisposition to injuries."
    }
  },
  {
    mask: 4096,
    key: "leadership",
    pt: {
      label: "Liderança",
      description: "Traço de liderança do jogador no Modo Carreira."
    },
    en: {
      label: "Leadership",
      description: "Career Mode trait associated with player leadership."
    }
  }
] as const

export const careerTraitMask = careerTraits.reduce((mask, trait) => mask | trait.mask, 0)
export type CareerTraitKey = (typeof careerTraits)[number]['key']

export function gameCareerTraits(trait2: number): CareerTraitKey[] {
  return careerTraits.filter(trait => (trait2 & trait.mask) !== 0).map(trait => trait.key)
}
