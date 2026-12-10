const roles: Record<string, string> = {
  "Ala atacante": "Attacking Wingback", "Ala invertido": "Inverted Wingback",
  "Armador aberto": "Wide Playmaker", "Armador recuado": "Deep-Lying Playmaker", Armador: "Playmaker",
  "Atacante sombra": "Shadow Striker", "Box-to-box": "Box-to-Box", "Camisa 10 clássico": "Classic 10",
  Centroavante: "Advanced Forward", Contenção: "Holding", "Corta pra dentro": "Inside Forward",
  Defesa: "Defender", "Falso 9": "False 9", "Goleiro-líbero": "Sweeper Keeper",
  "Goleiro-linha": "Ball-Playing Keeper", Goleiro: "Goalkeeper", "Lateral invertido": "Falseback",
  Lateral: "Fullback", Marcador: "Stopper", "Meia aberto": "Wide Midfielder",
  "Meia pelas laterais": "Wide Half", "Meia pelas pontas": "Half-Winger", Oportunista: "Poacher",
  Pivô: "Target Forward", "Sai jogando": "Ball-Playing Defender", "Volante oportunista": "Box Crasher",
  Zaga: "Centre-Half", "Zagueiro aberto": "Wide Back",
}

const focuses: Record<string, string> = {
  Defesa: "Defend", Equilibrado: "Balanced", Armação: "Build-Up", Versátil: "Versatile",
  Apoio: "Support", Ataque: "Attack", Combatividade: "Aggressive", "Roubada de bola": "Ball-Winning",
  Deslocamento: "Roaming", "Com abertura": "Wide",
}

export function englishFcIqRole(name: string, position: string) {
  if (name === "Ala") return position === "LE" || position === "LD" ? "Wingback" : "Winger"
  return roles[name] ?? name
}

export function englishFcIqFocus(focus: string) {
  return focuses[focus] ?? focus
}
