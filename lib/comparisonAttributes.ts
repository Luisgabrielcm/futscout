export const OUTFIELD_GROUPS = [
  { key: "pace", title: ["Ritmo", "Pace"], fields: [
    ["acceleration", "Aceleração", "Acceleration"], ["sprintSpeed", "Velocidade", "Sprint speed"],
  ] },
  { key: "shooting", title: ["Finalização", "Shooting"], fields: [
    ["positioning", "Posicionamento", "Positioning"], ["finishing", "Finalização", "Finishing"],
    ["shotPower", "Força do chute", "Shot power"], ["longShots", "Chutes de longe", "Long shots"],
    ["volleys", "Voleios", "Volleys"], ["penalties", "Pênaltis", "Penalties"],
  ] },
  { key: "passing", title: ["Passe", "Passing"], fields: [
    ["vision", "Visão", "Vision"], ["crossing", "Cruzamento", "Crossing"], ["freeKickAccuracy", "Falta", "Free kick accuracy"],
    ["shortPassing", "Passe curto", "Short passing"], ["longPassing", "Passe longo", "Long passing"], ["curve", "Curva", "Curve"],
  ] },
  { key: "dribbling", title: ["Drible", "Dribbling"], fields: [
    ["agility", "Agilidade", "Agility"], ["balance", "Equilíbrio", "Balance"], ["reactions", "Reações", "Reactions"],
    ["ballControl", "Controle de bola", "Ball control"], ["dribblingStat", "Drible", "Dribbling"], ["composure", "Compostura", "Composure"],
  ] },
  { key: "defending", title: ["Defesa", "Defending"], fields: [
    ["interceptions", "Interceptações", "Interceptions"], ["headingAccuracy", "Cabeceio", "Heading accuracy"],
    ["defensiveAwareness", "Consciência defensiva", "Defensive awareness"], ["standingTackle", "Desarme em pé", "Standing tackle"],
    ["slidingTackle", "Carrinho", "Sliding tackle"],
  ] },
  { key: "physical", title: ["Físico", "Physical"], fields: [
    ["jumping", "Impulsão", "Jumping"], ["stamina", "Resistência", "Stamina"], ["strength", "Força", "Strength"], ["aggression", "Agressividade", "Aggression"],
  ] },
] as const

export const KEEPER_FIELDS = [
  ["diving", "Elasticidade", "Diving"], ["handling", "Manejo", "Handling"], ["kicking", "Reposição", "Kicking"],
  ["positioning", "Posicionamento", "Positioning"], ["reflexes", "Reflexos", "Reflexes"],
] as const
