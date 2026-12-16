import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { ClubLeagueLabel } from "../../../app/components/ClubLeagueLabel"
for (const locale of ["pt", "en"]) {
  test(`${locale}: Real-only competition keeps its name without a broken catalog link`, () => {
    const html=renderToStaticMarkup(createElement(ClubLeagueLabel,{href:null,children:"Championship"}))
    assert.match(html, /Championship/)
    assert.match(html, /entityLeagueLink/)
    assert.doesNotMatch(html, /<a\b|href=/)
  })
  test(`${locale}: existing populated catalog league retains its localized link`, () => {
    const html=renderToStaticMarkup(createElement(ClubLeagueLabel,{href:`/${locale}/ligas/laliga-ea-sports`,children:"LaLiga"}))
    assert.match(html, new RegExp(`href="/${locale}/ligas/laliga-ea-sports"`))
    assert.match(html, /LaLiga/)
  })
}
