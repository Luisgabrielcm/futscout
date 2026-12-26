import Link from "next/link"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
import type { FcIqRole } from "../../lib/fcIq"
import type { Locale } from "../../lib/i18n"
import { englishFcIqRole } from "../../lib/i18n/fcIq"
import { displayPosition } from "../../lib/i18n/presentation"
import { parsePlayerCatalogParams } from "../../lib/playerCatalogParams"

export default function FcIqRoleLinks({ role, locale, context = "GAME", showSeparator = false }: {
  role: Pick<FcIqRole, "code" | "position" | "name" | "familiarity">
  locale: Locale
  context?: "GAME" | "REAL"
  showSeparator?: boolean
}) {
  const name = locale === "en" ? englishFcIqRole(role.name, role.position) : role.name
  const position = parsePlayerCatalogParams({ position: role.position }).position
  const filters = { membershipContext: context, position, fcIq: role.code }
  const level = role.familiarity === "++" ? "plusplus" : "plus"

  return <>
    <Link className="fcIqRoleLink" prefetch={false}
      href={relatedPlayersHref(locale, { ...filters, fcIqLevel: "normal" })}>{name}</Link>
    {showSeparator ? <span aria-hidden="true">·</span> : " "}
    <Link className="fcIqRoleLink gameRoleFamiliarity" prefetch={false}
      aria-label={`${name} ${role.familiarity} · ${displayPosition(role.position, locale)}`}
      href={relatedPlayersHref(locale, { ...filters, fcIqLevel: level })}><strong>{role.familiarity}</strong></Link>
  </>
}
