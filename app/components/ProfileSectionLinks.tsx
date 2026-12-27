import type { Locale } from '../../lib/i18n'

export default function ProfileSectionLinks({ locale, sections }: {
  locale: Locale; sections: readonly { id: string; pt: string; en: string }[]
}) {
  return <nav className="playerSectionNav profileQuickLinks" aria-label={locale === 'pt' ? 'Seções do perfil' : 'Profile sections'}>
    {sections.map(section => <a key={section.id} href={`#${section.id}`}>{section[locale]}</a>)}
  </nav>
}
