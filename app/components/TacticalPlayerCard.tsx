import Link from 'next/link'
import type { Locale } from '../../lib/i18n'
import { displayPosition } from '../../lib/i18n/presentation'
import { profilePositionFamily } from '../../lib/profileRating'
import { validPitchOverall } from '../../lib/clubPitchLayout'
import PlayerImage from './PlayerImage'

export default function TacticalPlayerCard({locale, name, image, position, positionLabel, overall, href, note, className = ''}: {
  locale: Locale; name: string; image?: string | null; position: string; positionLabel?: string
  overall?: number | null; href?: string | null; note?: string; className?: string
}) {
  const familyPosition = ({G:'GOL',D:'ZAG',M:'MC',F:'ATA'} as Record<string,string>)[position] ?? position
  const content = <>
    <PlayerImage locale={locale} src={image ?? undefined} alt={name} className="pitchPortrait" fallbackClassName="pitchPortrait portraitFallback"/>
    <strong>{name}</strong>
    <span className="tacticalIndicators"><span className="clubPitchPosition positionText" data-position-family={profilePositionFamily(familyPosition)}>{positionLabel ?? displayPosition(position,locale)}</span>
      <span className="pitchOverall"><small>EA</small> {validPitchOverall(overall ?? null) ? overall : '—'}</span></span>
    {note && <small>{note}</small>}
  </>
  const classes = `clubPitchPlayer${className ? ` ${className}` : ''}`
  return href ? <Link href={href} prefetch={false} className={classes} data-position={position}>{content}</Link>
    : <div className={classes} data-position={position}>{content}</div>
}
