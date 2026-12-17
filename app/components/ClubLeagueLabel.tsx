import Link from "next/link"
import type { ReactNode } from "react"

/** A Real-only competition is not a populated EA catalog league page. */
export function ClubLeagueLabel({ href, children }: { href: string | null; children?: ReactNode }) {
  return href ? <Link className="entityLeagueLink" href={href}>{children}</Link> : <span className="entityLeagueLink">{children}</span>
}
