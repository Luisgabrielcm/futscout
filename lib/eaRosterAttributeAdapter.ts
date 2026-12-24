// Stored six card groups, not estimated averages. GK uses a different meaning.
export const EA_OUTFIELD_ATTRIBUTE_FIELDS={pace:'pacdiv',shooting:'shohan',passing:'paskic',dribbling:'driref',defending:'defspe',physical:'phypos',
 acceleration:'acceleration',sprintSpeed:'sprintspeed',positioning:'positioning',finishing:'finishing',shotPower:'shotpower',longShots:'longshots',volleys:'volleys',penalties:'penalties',vision:'vision',crossing:'crossing',freeKickAccuracy:'freekickaccuracy',shortPassing:'shortpassing',longPassing:'longpassing',curve:'curve',agility:'agility',balance:'balance',reactions:'reactions',ballControl:'ballcontrol',dribblingStat:'dribbling',composure:'composure',interceptions:'interceptions',headingAccuracy:'headingaccuracy',defensiveAwareness:'defensiveawareness',standingTackle:'standingtackle',slidingTackle:'slidingtackle',jumping:'jumping',stamina:'stamina',strength:'strength',aggression:'aggression',gkDiving:'gkdiving',gkHandling:'gkhandling',gkKicking:'gkkicking',gkPositioning:'gkpositioning',gkReflexes:'gkreflexes'} as const
export function outfieldRosterAttributes(raw:Record<string,unknown>){
 if(raw.preferredposition1===0)throw Error('GOALKEEPER_DUAL_FIELDS_ARE_NOT_OUTFIELD_COMPOSITES')
 return Object.fromEntries(Object.entries(EA_OUTFIELD_ATTRIBUTE_FIELDS).map(([target,source])=>{const value=raw[source];if(!Number.isInteger(value)||Number(value)<0||Number(value)>99)throw Error('EA_SOURCE_ATTRIBUTE_MISSING_OR_INVALID:'+source);return[target,Number(value)]}))
}
export function keeperRosterAttributes(raw:Record<string,unknown>){
 if(raw.preferredposition1!==0)throw Error('EXACT_GOALKEEPER_POSITION_REQUIRED')
 return Object.fromEntries(Object.entries(EA_OUTFIELD_ATTRIBUTE_FIELDS).filter(([k])=>k.startsWith('gk')).map(([k,source])=>{const v=raw[source];if(!Number.isInteger(v)||Number(v)<0||Number(v)>99)throw Error('EA_SOURCE_ATTRIBUTE_MISSING_OR_INVALID:'+source);return[k,Number(v)]}))
}
