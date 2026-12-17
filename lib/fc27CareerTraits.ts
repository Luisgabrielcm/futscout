export const careerTraits = [
  {
    mask: 256, key: 'one-club-player',
    pt: { label: 'Jogador de um só clube', description: 'Traço associado ao vínculo do jogador com seu clube no Modo Carreira.' },
    en: { label: 'One Club Player', description: 'Career Mode trait associated with the player’s attachment to their club.' },
  },
  {
    mask: 512, key: 'injury-prone',
    pt: { label: 'Propenso a lesões', description: 'Traço do Modo Carreira que indica predisposição a lesões.' },
    en: { label: 'Injury Prone', description: 'Career Mode trait indicating a predisposition to injuries.' },
  },
] as const

export const careerTraitMask = careerTraits.reduce((mask, trait) => mask | trait.mask, 0)
export type CareerTraitKey = (typeof careerTraits)[number]['key']

export function gameCareerTraits(trait2: number): CareerTraitKey[] {
  return careerTraits.filter(trait => (trait2 & trait.mask) !== 0).map(trait => trait.key)
}
