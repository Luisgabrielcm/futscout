import { t, type Locale } from "../../lib/i18n"

import type { Player } from "../../types/player"

import {
    generateScoutAnalysis,
} from "../../utils/generateScoutAnalysis"

type ScoutAnalysisProps = {
  locale?: Locale
  player: Player
}

export default function ScoutAnalysis({ locale = "pt",
  player,
}: ScoutAnalysisProps) {
  const analysis =
    generateScoutAnalysis(player, locale)

  return (
    <section className="scoutAnalysis">
      <div className="scoutAnalysisHeader">
        <h2>{locale === "pt" ? "Como joga" : "How they play"}</h2>
        <p>{t(locale, "Análise baseada nos atributos do jogador no EA SPORTS FC.")}</p>
      </div>

      {analysis.strengths.length + analysis.weaknesses.length + analysis.roles.length === 0 &&
        <p>{locale === "pt" ? "Atributos insuficientes para descrever o estilo." : "Not enough attribute data to describe their style."}</p>}
      <div className="scoutAnalysisGrid">
        {/* PONTOS FORTES */}

        {analysis.strengths.length > 0 && <div className="scoutAnalysisCard">
          <span className="scoutAnalysisLabel">
            {t(locale, "PONTOS FORTES")}</span>

          <div className="scoutAnalysisList strengths">
            {analysis.strengths.map(
              (item) => (
                <div key={item}>
                  <span>✓</span>
                  <p>{item}</p>
                </div>
              )
            )}
          </div>
        </div>}

        {/* PONTOS DE ATENÇÃO */}

        {analysis.weaknesses.length > 0 && <div className="scoutAnalysisCard">
          <span className="scoutAnalysisLabel">
            {t(locale, "PONTOS DE ATENÇÃO")}</span>

          <div className="scoutAnalysisList weaknesses">
            {analysis.weaknesses.map(
              (item) => (
                <div key={item}>
                  <span>•</span>
                  <p>{item}</p>
                </div>
              )
            )}
          </div>
        </div>}

        {/* FUNÇÕES IDEAIS */}

        {analysis.roles.length > 0 && <div className="scoutAnalysisCard">
          <span className="scoutAnalysisLabel">
            {t(locale, "IDEAL PARA")}</span>

          <div className="scoutRoles">
            {analysis.roles.map(
              (role) => (
                <span key={role}>
                  {role}
                </span>
              )
            )}
          </div>
        </div>}
      </div>
    </section>
  )
}
