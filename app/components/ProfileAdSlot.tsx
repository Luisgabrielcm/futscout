import "server-only"
import { readFileSync, realpathSync, statSync } from "node:fs"
import { join, resolve, sep } from "node:path"
import type { Locale } from "../../lib/i18n"
import PlayerImage from "./PlayerImage"

function availableBanner(asset: string) {
  try {
    const directory = resolve(process.cwd(), "public", "ads")
    const file = realpathSync(join(directory, asset.slice("/ads/".length)))
    if (!file.startsWith(directory + sep)) return false
    const info = statSync(file)
    if (!info.isFile() || info.size < 12 || info.size > 5 * 1024 * 1024) return false
    const bytes = readFileSync(file)
    if (/\.png$/i.test(asset)) return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    if (/\.jpe?g$/i.test(asset)) return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    if (/\.webp$/i.test(asset)) return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
    return bytes.toString("ascii", 4, 8) === "ftyp" && /avif|avis/.test(bytes.toString("ascii", 8, 32))
  } catch { return false }
}

export default function ProfileAdSlot({ slot, locale, layout = "default" }: { slot: "roles" | "analysis"; locale: Locale; layout?: "default" | "horizontal" }) {
  const asset = slot === "roles" ? globalThis.process?.env.FUTSCOUT_PROFILE_AD_ROLES : globalThis.process?.env.FUTSCOUT_PROFILE_AD_ANALYSIS
  if (!asset || !/^\/ads\/[a-z0-9][a-z0-9_-]*\.(?:avif|webp|png|jpe?g)$/i.test(asset)) return null
  if (layout === "horizontal" && !availableBanner(asset)) return null

  const label = locale === "pt" ? "Publicidade" : "Advertisement"
  if (layout === "horizontal") return <aside className="profileAdvertisement profileAdvertisement--horizontal" aria-label={label}>
    <span>{label}</span>
    <div className="profileAdvertisementMedia">
      <PlayerImage locale={locale} src={asset} kind="asset" alt={label} width={1200} height={200} loading="lazy" fallbackText="" />
    </div>
  </aside>
  return <aside className="profileAdvertisement" aria-label={label}>
    <span>{label}</span>
    <PlayerImage locale={locale} src={asset} kind="asset" alt={label} loading="lazy" fallbackText="" />
  </aside>
}
