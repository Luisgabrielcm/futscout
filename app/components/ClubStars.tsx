import type { Locale } from '../../lib/i18n'
import styles from './ClubStars.module.css'

/** Official native star value only. No club/player rating conversion here. */
export default function ClubStars({ value, locale = 'pt' }: { value: number | null; locale?: Locale }) {
  const valid = value !== null && Number.isFinite(value) && value >= 0 && value <= 5 && Number.isInteger(value * 2)
  const label = locale === 'pt' ? 'Estrelas Game' : 'Game stars'
  if (!valid) return <span className={styles.stars} aria-label={`${label}: ${locale === 'pt' ? 'não informadas' : 'not informed'}`}>—</span>
  return <span className={styles.stars} aria-label={`${label}: ${value}/5`}>
    <span className={styles.icons} aria-hidden="true">{Array.from({ length: 5 }, (_, i) =>
      <span key={i} className={styles.star} data-fill={value >= i + 1 ? 'full' : value > i ? 'half' : 'empty'}>★</span>)}</span>
    <span aria-hidden="true" className={styles.number}>{value.toLocaleString(locale === 'pt' ? 'pt-BR' : 'en-US')}/5</span>
  </span>
}
