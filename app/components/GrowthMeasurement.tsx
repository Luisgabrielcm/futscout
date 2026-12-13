"use client"

import Script from "next/script"
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import type { Locale } from "../../lib/i18n"
import { ANALYTICS_PREFERENCE_KEY, GROWTH_EVENT, createAnalyticsPreferenceStore, createGrowthAnalytics,
  gaMeasurementId, growthPage, isGrowthAction } from "../../lib/growthAnalytics"

const preferences = createAnalyticsPreferenceStore(() => typeof window === "undefined" ? undefined : window.localStorage)
function subscribe(listener: () => void) {
  const unsubscribe = preferences.subscribe(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === ANALYTICS_PREFERENCE_KEY || event.key === null) preferences.notify()
  }
  window.addEventListener("storage", onStorage)
  return () => { unsubscribe(); window.removeEventListener("storage", onStorage) }
}
const serverPreference = () => "unknown" as const
const serverReady = () => false
const clientReady = () => true

function googleCommand() {
  const host = window as Window & { dataLayer?: IArguments[] }
  host.dataLayer ??= []
  // Google's command queue uses an Arguments object, as in the official snippet.
  const send: (...args: unknown[]) => void = function () {
    // eslint-disable-next-line prefer-rest-params
    host.dataLayer!.push(arguments)
  }
  return send
}
function disable(id: string, disabled: boolean) {
  const host = window as unknown as Record<string, unknown>
  host[`ga-disable-${id}`] = disabled
  if (disabled) {
    // Config uses host-only cookies and a dedicated prefix.
    for (const cookie of document.cookie.split(";")) {
      const name = cookie.trim().split("=")[0]
      if (/^futscout_ga(?:_|$)/.test(name)) document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`
    }
  }
}

export default function GrowthMeasurement({ locale, measurementId }: { locale: Locale; measurementId?: string }) {
  const id = gaMeasurementId(measurementId)
  return id ? <ConfiguredMeasurement locale={locale} id={id} /> : null
}

function ConfiguredMeasurement({ locale, id }: { locale: Locale; id: string }) {
  const pathname = usePathname()
  const query = useSearchParams().toString()
  const preference = useSyncExternalStore(subscribe, preferences.getSnapshot, serverPreference)
  const hydrated = useSyncExternalStore(subscribe, clientReady, serverReady)
  const [editing, setEditing] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const analytics = useMemo(() => createGrowthAnalytics({ send: (...args) => googleCommand()(...args), disable }), [])
  const eligible = Boolean(growthPage(pathname, query))
  const allowed = preference === "granted" && eligible

  useEffect(() => {
    if (allowed && loaded) analytics.page(id, window.location.origin, pathname, query)
    else analytics.stop()
  }, [allowed, loaded, id, pathname, query, analytics])
  useEffect(() => {
    if (!allowed || !loaded) return
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return
      const action = event.target.closest("[data-growth-event]")?.getAttribute("data-growth-event")
      if (isGrowthAction(action)) analytics.action(action)
    }
    const onSubmit = (event: SubmitEvent) => {
      const action = event.target instanceof HTMLFormElement ? event.target.getAttribute("data-growth-submit") : null
      if (isGrowthAction(action)) analytics.action(action)
    }
    const onAction = (event: Event) => analytics.action((event as CustomEvent<unknown>).detail)
    document.addEventListener("click", onClick)
    document.addEventListener("submit", onSubmit)
    window.addEventListener(GROWTH_EVENT, onAction)
    return () => { document.removeEventListener("submit", onSubmit); document.removeEventListener("click", onClick); window.removeEventListener(GROWTH_EVENT, onAction) }
  }, [allowed, loaded, analytics])
  useEffect(() => () => analytics.stop(), [analytics])

  function choose(value: "granted" | "denied") {
    if (value === "denied") { analytics.stop(); disable(id, true) }
    preferences.set(value)
    setEditing(false)
  }
  if (!eligible || !hydrated) return null
  const open = preference === "unknown" || editing
  return <>
    {allowed && <Script id="futscout-analytics" src={`https://www.googletagmanager.com/gtag/js?id=${id}`}
      strategy="afterInteractive" onReady={() => setLoaded(true)} />}
    <div className="measurementPreferences">
      <button type="button" onClick={() => setEditing(!editing)} aria-expanded={open} aria-controls="measurement-choice">
        {locale === "pt" ? "Preferências de medição" : "Measurement preferences"}
      </button>
      {open && <aside id="measurement-choice" className="measurementChoice" aria-label={locale === "pt" ? "Medição opcional" : "Optional measurement"}>
        <p>{locale === "pt"
          ? "Podemos usar o Google Analytics para medir a navegação e melhorar o FutScout? Ele usa cookies e recebe dados de uso. Você pode recusar e mudar sua escolha aqui a qualquer momento."
          : "May we use Google Analytics to measure navigation and improve FutScout? It uses cookies and receives usage data. You can decline and change your choice here at any time."}</p>
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">{locale === "pt" ? "Privacidade do Google" : "Google privacy"}</a>
        <div>
          <button type="button" onClick={() => choose("denied")}>{locale === "pt" ? "Recusar medição" : "Decline measurement"}</button>
          <button type="button" onClick={() => choose("granted")}>{locale === "pt" ? "Permitir medição" : "Allow measurement"}</button>
        </div>
      </aside>}
    </div>
  </>
}
