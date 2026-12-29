import type { ReactNode } from 'react'
import { tacticalPitchRows, type TacticalSlot } from '../../lib/tacticalPitch'
import styles from './TacticalPitch.module.css'

export default function TacticalPitch<T extends TacticalSlot>({ rows, label, className = '', renderSlot }: {
  rows: readonly (readonly T[])[]; label: string; className?: string; renderSlot: (slot: T) => ReactNode
}) {
  return <section className={`${styles.pitch} ${className}`} aria-label={label} data-tactical-pitch>
    <div className="pitchMarkings" aria-hidden="true"><i/><i/><i/><i/></div>
    {tacticalPitchRows(rows).map((band, index) => <div className={styles.band} key={index} data-tactical-band={index}>
      {band.map(({slot, column}) => <div key={slot.id} className={styles.slot} style={{gridColumn: `${column} / span 4`}} data-tactical-slot={slot.id} data-tactical-position={slot.position}>
        {renderSlot(slot)}
      </div>)}
    </div>)}
  </section>
}
