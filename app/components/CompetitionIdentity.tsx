import Link from 'next/link'
import type {ReactNode} from 'react'
import type {Locale} from '../../lib/i18n'
import type {AssetReference} from '../../lib/assetPipeline'
import LeagueLogo from './LeagueLogo'

/** Competition colour is independent of badges, sporting indicators and context. */
export function CompetitionName({children}:{children:ReactNode}){
  return <span className="competitionName">{children}</span>
}

/** Uses only an already resolved identity/asset. Never guesses a route or artwork by name. */
export default function CompetitionIdentity({locale,name,asset,logoUrl,href,size='small',className=''}:{
  locale:Locale;name:string;asset?:AssetReference|null;logoUrl?:string|null;href?:string|null;
  size?:'small'|'medium'|'large';className?:string
}){
  const content=<><LeagueLogo locale={locale} name={name} asset={asset} logoUrl={logoUrl} size={size}/><CompetitionName>{name}</CompetitionName></>
  const classes=`competitionIdentity ${className}`.trim()
  return href?<Link href={href} className={classes} prefetch={false}>{content}</Link>:<span className={classes}>{content}</span>
}
