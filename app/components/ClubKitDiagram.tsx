import Link from 'next/link'
import {localizedHref,type Locale} from '../../lib/i18n'
import type {PublicDiagram} from '../../lib/clubHistoryAdmission'
import styles from './ClubKitDiagram.module.css'

/** Five licensed PNG components at the exact recorded source coordinates.
 * No remote image requests, photograph or inferred base colour. */
export function ClubKitDiagram({locale,name,diagram}:{locale:Locale;name:string;diagram:PublicDiagram}){
  const pt=locale==='pt'
  return <figure className={styles.figure}>
    <svg viewBox="0 0 100 135" width="100" height="135" role="img" aria-label={(pt?'Diagrama do uniforme principal de ':'Home kit diagram for ')+name+' · '+diagram.edition}>
      {diagram.parts.map((p,i)=><g key={i}><rect x={p.x} y={p.y} width={p.width} height={p.height} fill={p.color}/><image x={p.x} y={p.y} width={p.width} height={p.height} href={p.dataUri}/></g>)}
    </svg>
    <figcaption>{pt?'Uniforme principal':'Home kit'} · {diagram.edition}<br/>{pt?'Diagrama composto':'Composed diagram'} · <Link href={localizedHref(locale,'/creditos')+'#club-kit-diagrams'}>{diagram.licence}</Link></figcaption>
  </figure>
}
