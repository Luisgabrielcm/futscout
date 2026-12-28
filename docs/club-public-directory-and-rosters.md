# Diretório público de clubes e elencos

## Descoberta e preservação

As listagens públicas Game e Vida Real partilham a mesma elegibilidade: presença
comprovada de um clube masculino na edição vigente, por identidade EA. A seleção
é aplicada antes da busca, contagem, ordenação e paginação. Não depende do número
de jogadores, do licenciamento individual dos atletas ou de um total fixado na UI.
Clubes genéricos, continentais e Resto do Mundo permanecem elegíveis quando
comprovados. Uma versão incompatível exige revisão; não se herda a elegibilidade
de outra versão conhecida.

O registro compacto de presença é derivado da auditoria nativa existente. Contém
somente IDs de clubes e vínculos de liga necessários à descoberta. Não contém o
snapshot completo, jogadores, evidências privadas ou credenciais. A descoberta
não remove cadastros, históricos, vínculos reais nem URLs individuais antigas.
Importar um clube para uma Carreira mantém seu escopo e suas validações próprios;
presença pública de um clube continental não prova importação de um elenco completo.

Os vínculos e a contagem de jogadores continuam pertencendo ao contexto solicitado.
Ligas Game usam os agrupamentos comprovados do jogo; Vida Real mantém os vínculos
publicados de seu contexto. País do clube exige evidência da identidade Real;
não é deduzido da liga. As opções de país usam somente países comprovados, em
leitura compartilhada em lote, sem consultas por card.

## Apresentação

Cards e Lista são alternativas do mesmo resultado paginado. A preferência de
visualização dos clubes é independente da preferência dos jogadores; as tabelas
de jogadores reutilizam a configuração de colunas do catálogo.

Estrelas oficiais, inclusive meias estrelas, vêm de `fc27ClubGameData`, na escala
0–5. Não são calculadas a partir do Rating FutScout. O orçamento inicial de
transferências é uma referência de nova Carreira e aparece explicitamente como
GAME também nas páginas Vida Real. Ausência continua indisponível. Nenhum
orçamento existente é recalculado ou substituído.

O cabeçalho concentra identidade, liga, país e quantidade de jogadores. As abas
principais são Visão geral, Elenco, Classificação, Calendário e Troféus. URLs e
ações secundárias de história e transferências são preservadas. A visão geral
não duplica o elenco completo abaixo de uma longa sequência de cards.

## Titulares, reservas e demais jogadores

O contexto GAME utiliza vínculos nativos autenticados contra edição, versão,
integridade da seleção e identidade do jogador. SUB é reserva confirmado; RES
permanece entre os demais jogadores. O contexto REAL utiliza somente a última
escalação oficial disponível, com sua data e indicação de defasagem. Uma
formação sugerida é identificada como sugestão e não prova titularidade.

Todos os jogadores da página são classificados exatamente uma vez. A partição
do elenco completo é preservada entre páginas. Cards e Lista reutilizam os
leitores, os cards principais e a tabela compacta do catálogo, incluindo
favoritos, comparação, potencial e apresentação econômica. Ordenação e navegação
da tabela permanecem no clube e contexto de origem. Não se consulta um jogador
individualmente para compor cada card.

## Zonas de classificação

Somente a descrição explícita da classificação autenticada da competição e
temporada pode marcar uma zona. Não são inventados cortes por posição nem
reaplicadas regras de uma liga em outra. Champions é azul; Europa, laranja;
Conference, verde; acesso direto, verde-água; playoff de acesso, roxo; playoff
de rebaixamento, amarelo; rebaixamento, vermelho. Libertadores e Sul-Americana
têm cores e legendas distintas. Fases preliminares, de liga, de grupos e playoffs
são identificadas quando declaradas pela fonte. Cor sempre acompanha texto
acessível e legenda; dados desconhecidos não recebem uma zona presumida.

## Operação

Esta entrega não modifica jogadores, economias, identidades, snapshots ou banco.
Mantém `beta-next: false` e `MODEL_B_CONSENT_GAP`. Gates públicos e privados devem
referir-se ao SHA final. A publicação passa exclusivamente por admissão,
exclusividade, journal e verificação pública do promotor. O deployment anterior
e a seleção vigente são preservados para reconciliação e rollback.
