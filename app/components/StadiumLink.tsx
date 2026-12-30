import type {Locale} from '../../lib/i18n'

/** The URL is resolved server-side from authenticated Real venue evidence. */
export default function StadiumLink({name,href,locale}:{name:string;href?:string|null;locale:Locale}) {
  if (!href || !href.startsWith('https://www.google.com/maps/search/?api=1&')) return <>{name}</>
  return <a href={href} target="_blank" rel="noopener noreferrer" className="stadiumMapLink">
    <span aria-hidden="true">⌖ </span>{name}<small style={{display:'block',fontSize:13}}>{locale==='pt'?'Ver no Google Maps':'View on Google Maps'} ↗</small>
  </a>
}
