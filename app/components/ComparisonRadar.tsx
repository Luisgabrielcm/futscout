import type { Locale } from "../../lib/i18n"

type Series = { name: string; values: (number | null)[]; color: string }

export default function ComparisonRadar({ locale, labels, series }: { locale: Locale; labels: string[]; series: Series[] }) {
  const complete = series.filter(item => item.values.every(value => value !== null && Number.isFinite(value) && value >= 0 && value <= 99))
  if (!complete.length) return null
  const title = locale === "pt" ? "Radar de atributos" : "Attribute radar"
  const point = (index: number, ratio: number) => {
    const angle = 2 * Math.PI * index / labels.length - Math.PI / 2
    return [175 + Math.cos(angle) * 84 * ratio, 117 + Math.sin(angle) * 84 * ratio] as const
  }
  const polygon = (values: number[]) => values.map((value, index) => point(index, value).join(",")).join(" ")
  return <figure className="comparisonRadar">
    <figcaption>{title} · EA FC 27</figcaption>
    <svg viewBox="0 0 350 238" aria-hidden="true">
      {[.25, .5, .75, 1].map(ratio => <polygon key={ratio} points={polygon(labels.map(() => ratio))} fill="none" stroke="var(--border)" />)}
      {labels.map((label, index) => {
        const [x,y] = point(index, 1)
        const [tx,ty] = point(index, 1.2)
        return <g key={label}><line x1="175" y1="117" x2={x} y2={y} stroke="var(--border)" />
          <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fill="currentColor" fontSize="11">{label}</text></g>
      })}
      {complete.map(item => <polygon key={item.name} points={polygon(item.values.map(value => value! / 99))}
        fill={item.color} fillOpacity=".14" stroke={item.color} strokeWidth="2" />)}
    </svg>
    <ul>{complete.map(item => <li key={item.name}><span style={{ background: item.color }} aria-hidden="true" />{item.name}</li>)}</ul>
  </figure>
}
