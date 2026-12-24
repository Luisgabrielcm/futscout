import { officialGameNationalCrest } from '../../lib/officialGameFlags'
import { displayNationality } from '../../lib/i18n/countries'
import type { Locale } from '../../lib/i18n'
import CountryFlag from './CountryFlag'
import PlayerImage from './PlayerImage'
export default function GameNationalIdentity({eaTeamId,name,locale,verifiedCode}:{eaTeamId:string;name:string;locale:Locale;verifiedCode?:'CG'}){
 const src=officialGameNationalCrest(eaTeamId)
 return src?<span className="playerNationality"><PlayerImage locale={locale} src={src} alt={(locale==='pt'?'Escudo: ':'Crest: ')+name} kind="asset" width={24} height={18} className="countryFlag" fallbackText="" />{displayNationality(name,locale)}</span>:<CountryFlag locale={locale} country={name} verifiedCode={verifiedCode} game />
}
