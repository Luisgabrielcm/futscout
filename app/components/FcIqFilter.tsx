import type { GetPlayersParams } from '../../lib/playerCatalogParams'
import { playerCatalogQuery } from '../../lib/playerCatalogParams'
import { FC_IQ_CODES } from '../../lib/fcIq'
export default function FcIqFilter({ params, locale }: { params: GetPlayersParams; locale: 'pt' | 'en' }) {
  const query = new URLSearchParams(playerCatalogQuery(params))
  return <form method="get" className="profileSection">
    {[...query].filter(([key]) => key !== 'fcIq' && key !== 'page').map(([key, value]) => <input type="hidden" key={key} name={key} value={value} />)}
    <label htmlFor="fcIq">FC IQ · Game · {locale === 'pt' ? 'funções interpretadas' : 'decoded roles'}</label>{' '}
    <select id="fcIq" name="fcIq" defaultValue={params.fcIq ?? ''}><option value="">{locale === 'pt' ? 'Todas' : 'All'}</option>
      {Object.entries(FC_IQ_CODES).map(([code, role]) => <option value={code} key={code}>{role.position} · {role.name} {role.familiarity}</option>)}
    </select>{' '}<button type="submit">{locale === 'pt' ? 'Aplicar' : 'Apply'}</button>
    <small style={{display:'block'}}>{locale === 'pt' ? 'Cobertura parcial do elenco 1199; ausência no filtro não significa ausência de familiaridade.' : 'Partial roster 1199 coverage; absence from this filter does not mean no familiarity.'}</small>
  </form>
}
