import type {Locale} from './i18n'
/** Missing evidence is not a zero standing, relegation, or proof that a club is fictional. */
export function clubRealUnavailableText(clubId:string,locale:Locale) {
  const aliases=['1cf11f0f-60fe-483c-ae2e-5be8c64bc4f5']
  if(aliases.includes(clubId)) return locale==='pt'?'A correspondência deste registro Game com um clube e uma competição Real ainda não está comprovada.':'A verified Real club and competition association is not yet available for this Game record.'
  if(clubId==='cmtafm5ob098u9gucdbf2zysj') return locale==='pt'?'A participação nesta edição ainda não está comprovada na fonte.':'Participation in this edition is not yet confirmed by the source.'
  if(clubId==='cmt9d64k404qrukuciefnks2l') return locale==='pt'?'A classificação por fases desta edição ainda está em validação.':'The standings for this edition’s stages are still being validated.'
  return locale==='pt'?'Classificação e calendário Real ainda não publicados para esta edição.':'Real standings and fixtures have not been published for this edition yet.'
}
