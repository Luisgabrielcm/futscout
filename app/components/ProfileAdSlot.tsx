import type { Locale } from "../../lib/i18n"
import PlayerImage from "./PlayerImage"

export default function ProfileAdSlot({ slot, locale }: { slot: "roles" | "analysis"; locale: Locale }) {
  const asset = slot === "roles" ? globalThis.process?.env.FUTSCOUT_PROFILE_AD_ROLES : globalThis.process?.env.FUTSCOUT_PROFILE_AD_ANALYSIS
  if (!asset || !/^\/ads\/[a-z0-9][a-z0-9_-]*\.(?:avif|webp|png|jpe?g)$/i.test(asset)) return null

  const label = locale === "pt" ? "Publicidade" : "Advertisement"
  return <aside className="profileAdvertisement" aria-label={label}>
    <span>{label}</span>
    <PlayerImage locale={locale} src={asset} kind="asset" alt={label} loading="lazy" fallbackText="" />
  </aside>
}
