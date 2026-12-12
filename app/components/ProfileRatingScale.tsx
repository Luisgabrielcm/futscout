import type { Locale } from "../../lib/i18n"

export default function ProfileRatingScale({ locale }: { locale: Locale }) {
  const pt = locale === "pt"
  return <ul className="profileRatingScale" aria-label={pt ? "Escala de desempenho" : "Rating scale"}>
    <li><span className="profileScore tierElite">85+</span>{pt ? "Muito forte" : "Very strong"}</li>
    <li><span className="profileScore tierGood">75–84</span>{pt ? "Bom" : "Good"}</li>
    <li><span className="profileScore tierLimited">65–74</span>{pt ? "Limitado" : "Limited"}</li>
    <li><span className="profileScore tierWeak">0–64</span>{pt ? "Fraco" : "Weak"}</li>
  </ul>
}
