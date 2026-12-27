import { profileScoreTier } from "../../lib/profileRating"
import styles from "./SquadRating.module.css"

/** Presentation only: keep the published value, including its absence. */
export default function SquadRating({ label, value, compact = false, plain = false, loading = false }: {
  label: string; value?: number | null; compact?: boolean; plain?: boolean; loading?: boolean
}) {
  const known = typeof value === "number" && Number.isFinite(value)
  const shown = known ? value : loading ? "…" : "—"
  return <span className={styles.badge} data-tier={known ? profileScoreTier(value) : "unknown"} data-compact={compact || undefined} data-plain={plain || undefined}
    aria-label={`${label}: ${shown}`}>
    <span className={styles.label}>{label}</span><strong className={styles.value}>{shown}</strong>
  </span>
}
