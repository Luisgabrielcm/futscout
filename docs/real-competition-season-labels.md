# Calendários da aba Vida real

Rótulo de apresentação versionado em realCompetitionSeason.ts, por ID API-Football. Não são IDs EA, nomes aproximados, nacionalidade ou país do clube. Nenhum ano, estatística, troféu ou vínculo armazenado é alterado.

API-Football documenta o parâmetro season como ano inicial para temporadas regulares (por exemplo 2025 identifica 2025/2026): [documentação do provedor](https://www.api-football.com/news/post/how-to-get-started-with-api-football-the-complete-beginners-guide).

## Regras e exceções

- Duas datas anuais: IDs 2/3/848 (torneios de clubes UEFA), 5 (Nations League), 39/48 (Premier League/League Cup), 61/66 (Ligue 1/Coupe de France), 78/81 (Bundesliga/DFB-Pokal), 140/143 (La Liga/Copa del Rey). Ano bruto 2026 torna-se 2026/27 somente na apresentação.
- Ano civil/edição anual: 1 (World Cup), 4 (Euro Championship), 10/667 (amistosos), 103 (Eliteserien), 528 (Community Shield), 531 (UEFA Super Cup), 556 (Supercopa de España), 1168 (Intercontinental Cup). Não se herda o calendário da liga para as supercopas.
- Eliminatórias 32/34/960 e IDs não classificados preservam o ano bruto. Não se presume que uma edição ou fase classificatória indique ano de início/fim.
- Quando há calendários diferentes no mesmo ano bruto, o seletor separa 2026/27 de 2026. A identidade do filtro inclui ano bruto e tipo de calendário; nenhuma linha muda de temporada na fonte. Tabelas principal e detalhes usam o mesmo formatador.
- Títulos já escritos como 2025/2026 mantêm sua precisão textual. Títulos somente com ano recebem formato cruzado apenas quando têm um ID de competição reconhecido; nomes não são usados para inferir IDs. A projeção atual não fornece títulos comprovados para os perfis de validação.

## Referências oficiais consultadas em 13/12/2026

- [LALIGA 2026/27](https://www.laliga.com/en-ES/laliga-easports/calendar).
- [UEFA Champions League 2026/27](https://www.uefa.com/uefachampionsleague/news/02a6-20d57cfcd03e-407c22a7f465-1000--2026-27-champions-league-teams-draws-format-final/).
- [EFL: League Cup 2026/27](https://www.efl.com/news/2026/january/12/efl-kick-off-dates-confirmed-for-2026-27-season/).
- [DFB-Pokal: calendário 2026/27](https://www.dfb.de/maenner/wettbewerbe/dfb-pokal/rahmentermine).
- [FFF/LFP: calendário 2026/27](https://media.fff.fr/uploads/files/db509044d79863d25e097a847f53638a.pdf).
- [RFEF: Copa del Rey setembro/2026 a abril/2027](https://rfef.es/es/noticias/vuelve-la-copa-comienza-el-camino-hacia-la-cartuja).
- [Eliteserien: ano civil 2026](https://www.eliteserien.no/nyheter/se-hovedterminlisten-for-2026). Europa não implica automaticamente temporada cruzada.

## Camisas Real

Os DTOs publicados Real de clube/seleção não incluem uma atribuição de camisa com identidade, vínculo e proveniência confirmados. PlayerCareerData.shirtNumber isolado não tem esse contrato e não é usado. As atribuições autenticadas 1199 são explicitamente Game; não autorizam uma camisa Real. Os dois campos usam a estrutura visual gameTeamFields e mostram —. O aviso de seleção não confirmada permanece. Nenhum número é copiado, pesquisado, gravado ou inferido.
