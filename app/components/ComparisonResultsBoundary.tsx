"use client"

import type { PropsWithChildren } from 'react'
import type { Locale } from '../../lib/i18n'
import { usePlayerSelections } from './usePlayerSelections'

/** Never show the old pair's numbers while a shared selection change is loading. */
export default function ComparisonResultsBoundary({ players, locale, children }: PropsWithChildren<{
  players: string[]; locale: Locale
}>) {
  const { ready, slugs } = usePlayerSelections('comparison')
  if (ready && slugs.join(',') !== players.join(',')) return <p role="status" aria-live="polite">
    {locale === 'pt' ? 'Atualizando a comparação…' : 'Updating comparison…'}
  </p>
  return children
}
