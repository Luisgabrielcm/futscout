<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md — FutScout

## Nacionalidade no perfil e convocação

- Concentrar as bandeiras de cidadania no cabeçalho compartilhado em Game/Vida Real e PT/EN. Preservar a principal e mostrar adicionais somente com evidência verificada, vinculada à identidade pessoal e ao contexto. Não inferir cidadania por nascimento, clube ou convocação.
- Bandeiras têm o mesmo tamanho e espaçamento; links abrem o catálogo completo da nacionalidade, incluindo vínculos secundários comprovados, sem parâmetros de convocação.
- Não repetir Nacionalidade/confederação abaixo do cabeçalho. Preservar a seção Seleção, seus dados, estilo e links exclusivamente para convocações comprovadas. Cidadania adicional nunca cria outra seleção.

## Ações compartilhadas de jogadores e listas

- Aplicar a mesma geometria às ações em cards, perfis e superfícies equivalentes: quatro colunas no desktop, duas no celular (inclusive 320 px), controles de 44 px, mesma largura, tipografia, espaçamento e bordas; rótulos curtos sem quebra. Não criar botões fictícios para preencher ações condicionais.
- Preservar o Design System e usar somente a camada compartilhada de interações para elevação discreta, foco e estados. Não alterar cores esportivas, nem acrescentar sublinhados ou bordas de hover locais.
- Separar adicionar/criar uma lista de consultar as listas atuais. Manter “+ Adicionar” (“+ Add” em inglês) como ação de inclusão. Mostrar “Listas” somente se o jogador pertence a alguma; ocultar automaticamente ao remover da última, independentemente dos favoritos gerais. O menu contém exclusivamente seus vínculos reais, com nomes clicáveis para a lista correspondente.
- Menus abrem para baixo, fora do fluxo, sem redimensionar cards; rolam internamente, fecham com clique externo ou Esc e atualizam pelos stores compartilhados. Não duplicar favoritos, comparação ou vínculos; ações JavaScript aguardam hidratação.
- Validar zero, uma e várias listas em PT/EN, Game/Vida Real e desktop/mobile. Preservar catálogo, automações e PR #75. Publicar somente pelo promotor exclusivo, com journal e rollback. Scripts e fixtures de testes permanecem no Git/CI e não devem ser acrescentados ao pacote de runtime.

## Busca compartilhada

- Toda pesquisa de jogadores utiliza o planejador determinístico de `lib/globalSearch.ts` e o leitor central `getPlayers`. Não voltar a unir nome, nacionalidade e clube por um OR de substrings.
- Nacionalidades e gentílicos usam `nationalitySearch.ts`; aliases ampliam consultas, nunca comprovam cidadania. Não derivar nacionalidade de seleção, nascimento ou país do clube. Incluir cidadanias secundárias apenas quando houver fonte e vínculo individual comprovados.
- Aliases de clubes e campeonatos mantêm o mesmo ID registrado. Aplicar identidade, presença e vínculo no contexto escolhido antes da contagem e paginação. O diretório não depende de um clube ter jogadores.
- A página inicial resolve a intenção global; cada outra aba preserva sua responsabilidade. Consultas combinadas produzem os filtros canônicos existentes, mantendo ordenação explícita, contexto e ações compartilhadas.
- Sugestões são limitadas, com debounce, cancelamento, teclado e revisão da fonte. Nunca enviar o catálogo completo de jogadores durante a digitação, expor proveniência privada ou adicionar dependência de IA generativa.
- Preparar `search:entities` junto às opções na compilação versionada. Uma publicação ou rollback invalida as sugestões e filtros pela mesma revisão das outras projeções.
- Novas nacionalidades e aliases devem passar pelos testes de cobertura, ambiguidade, SQL parametrizado e jornadas PT/EN nos dois contextos. Preservar Scout IA pausada, PR #75 e promotor exclusivo.

## 1. Projeto

FutScout é uma aplicação web de scout e análise de jogadores de futebol inspirada em experiências como SoFIFA, mas com foco em uma interface mais moderna, prática e orientada ao Career Mode.

Stack principal:

- Next.js 16
- React 19
- TypeScript
- PostgreSQL
- Prisma 7
- App Router

O projeto deve priorizar:

- dados reais;
- automação;
- escalabilidade;
- integridade de dados;
- clareza arquitetural;
- baixo trabalho manual;
- evolução incremental com testes.

---

## 2. Regra obrigatória do Next.js

Esta versão do Next.js possui mudanças importantes em relação a versões anteriores.

Antes de alterar código relacionado a APIs, convenções, configuração ou comportamento do Next.js:

- consultar a documentação disponível em `node_modules/next/dist/docs/`;
- não assumir APIs antigas;
- respeitar avisos de depreciação;
- evitar padrões incompatíveis com Next.js 16.

---

## 3. Fontes de dados e responsabilidades

### EA SPORTS FC

A EA é a fonte principal para dados do jogo.

Usar para:

- jogadores;
- clubes;
- ligas;
- overall oficial;
- atributos;
- subatributos;
- posições;
- posições alternativas;
- PlayStyles;
- Skill Moves;
- Weak Foot;
- demais dados disponíveis no payload oficial.

O `externalId` de Player, Club e outras entidades EA representa a identidade da EA.

Nunca substituir ou confundir `externalId` com IDs de outras fontes.

### API-Football

API-Football é usada para dados do futebol real.

Usar para:

- identificação complementar de jogadores;
- identificação complementar de clubes;
- estatísticas reais;
- temporadas;
- competições;
- transferências;
- títulos;
- elencos;
- informações adicionais quando confiáveis.

IDs da API-Football devem ser armazenados em campos próprios, como:

- `Player.apiFootballId`
- `Club.apiFootballId`

Nunca reutilizar `externalId` para isso.

### TransferRoom

TransferRoom é a referência planejada para valor de mercado real do jogador.

Valores de mercado não devem ser confundidos com valores de transferências.

Transferências reais da API-Football devem preservar:

- data;
- clube de origem;
- clube de destino;
- valor ou tipo bruto retornado pela API.

Exemplos:

- `€180M`
- `Free`
- `Loan`

O valor de mercado atual é um conceito separado.

---

## 4. Identidade e integridade dos jogadores

`Player.externalId` da EA é autoritativo.

Nunca associar um jogador com `externalId` não nulo a outro registro apenas porque o slug ou nome coincide.

Jogadores diferentes podem possuir nomes iguais.

Slugs podem receber sufixos quando necessário para evitar colisões.

Antes de salvar um `apiFootballId`:

- verificar se ele já pertence a outro jogador;
- nunca sobrescrever silenciosamente;
- tratar como conflito.

Matches automáticos devem ser conservadores.

É preferível deixar um jogador sem associação do que salvar uma associação incorreta.

---

## 5. Matcher API-Football de jogadores

O matcher atual utiliza:

- nome;
- data de nascimento;
- nacionalidade;
- clube.

Score atual:

- nome: até 40;
- nascimento: 35;
- nacionalidade: 10;
- clube: 15.

Classificação:

- `MATCH FORTE`: >= 90
- `REVISAR`: >= 75
- `MATCH FRACO`: < 75

Auto-save exige:

- `MATCH FORTE`;
- nascimento correto;
- clube correto;
- `nameScore >= 80`.

Nunca enfraquecer esses critérios sem justificativa e autorização.

Antes de melhorar o matcher, preservar compatibilidade com IDs já validados.

---

## 6. Matcher API-Football de clubes

O matcher de clubes deve ser conservador.

Antes de persistir `Club.apiFootballId`:

- verificar duplicidade;
- rejeitar equipes femininas quando o clube FutScout é masculino;
- rejeitar reservas e categorias de base;
- evitar falsos positivos por nomes curtos;
- considerar futuramente país e liga como sinais adicionais.

Nunca inventar IDs.

---

## 7. Controle de tentativas do matcher

Existe:

`ApiFootballPlayerMatchAttempt`

Objetivo:

- impedir que jogadores não resolvidos consumam API repetidamente;
- registrar histórico operacional do matcher.

Status esperados:

- `matched`
- `not_resolved`
- `review`
- `weak`
- `conflict`
- `error`

O rate limit HTTP 429 não deve gerar tentativa concluída para um jogador se o processo não terminou.

Retries devem respeitar `nextRetryAt`.

---

## 8. Cache de elencos API-Football

Existe:

`ApiFootballTeamRosterCache`

A ordem obrigatória de resolução deve ser:

1. cache em memória;
2. cache PostgreSQL;
3. API-Football.

O cache persistente é indexado por:

- `apiTeamId`;
- `season`.

TTL atual:

- 7 dias.

Evitar chamadas externas quando houver cache válido.

Nunca apagar cache persistente como efeito colateral de uma função destinada a limpar apenas cache em memória.

---

## 9. Rate limits

API-Football possui limites de uso.

O sistema deve:

- detectar HTTP 429;
- interromper lotes com segurança;
- preservar progresso;
- evitar retry agressivo;
- reutilizar cache;
- minimizar chamadas repetidas.

Rate limit deve ser tratado de forma centralizada futuramente.

Não criar loops que continuem chamando a API após 429.

---

## 10. Prisma e banco de dados

Usar Prisma 7 com PostgreSQL.

Cliente Prisma:

`app/generated/prisma`

Conexão:

`@prisma/adapter-pg`

Conexões PostgreSQL:

- `DATABASE_URL`: conexão pooled usada pelo runtime da aplicação, inclusive o runtime público;
- `DIRECT_URL`: conexão direta reservada para Prisma CLI e operações administrativas.

O runtime público deve usar `DATABASE_URL` e não deve usar `DIRECT_URL` como fallback automático.

Antes de migrations:

- validar schema;
- verificar impacto;
- evitar alterações destrutivas;
- nunca resetar banco sem autorização explícita.

Comandos como:

- `prisma migrate reset`;
- remoção massiva;
- truncate;
- deleteMany amplo;

não devem ser executados sem aprovação explícita.

---

## 11. Sincronização EA

A sincronização EA é um pipeline de produção já consolidado.

Fluxo:

EA Ratings
→ provider
→ mapper
→ normalizer
→ sync
→ PostgreSQL

A sincronização completa já foi projetada para:

- paginação;
- checkpoint;
- retry;
- erros;
- persistência incremental.

Não reescrever esse pipeline sem necessidade.

Não resetar a sincronização EA apenas para testar outras features.

---

## 12. Estado de dados EA

O FutScout já foi preparado para importar a base completa de jogadores da EA.

Evitar:

- seeds manuais como fonte principal;
- reintrodução de jogadores hardcoded;
- dependência manual de manutenção de atletas.

A arquitetura deve continuar orientada à sincronização automática.

---

## 13. Dados ausentes

Regra fundamental:

NUNCA inventar dados.

Se a fonte não fornecer:

- salário;
- contrato;
- número da camisa;
- logo de liga;
- valor;
- transferência;
- estatística;
- histórico;

o sistema deve representar ausência de dado.

Não criar valores fictícios apenas para preencher a UI.

---

## 14. Overall, potencial e mercado

### Overall oficial

Vem da EA.

### Dynamic Overall

Será um sistema proprietário do FutScout.

Não substituir pelo rating da API-Football.

### Potential

Pode evoluir para um sistema próprio do FutScout.

Não derivar arbitrariamente sem regra definida.

### Market Value

É separado de:

- overall;
- dynamicOverall;
- valor de transferência.

---

## 15. Frontend

A identidade visual do FutScout usa:

- fundo escuro/preto;
- verde;
- bege;
- layout limpo;
- alta legibilidade;
- foco em Career Mode.

A interface deve evitar:

- duplicações;
- excesso de blocos redundantes;
- informações inventadas;
- poluição visual.

As páginas devem continuar responsivas.

---

## 16. Perfil do jogador — roadmap

Preservar no roadmap:

- bandeira de nacionalidade;
- escudo do clube;
- logo da liga quando houver fonte confiável;
- Skill Moves;
- Weak Foot;
- múltiplas posições secundárias;
- funções táticas;
- histórico de carreira;
- histórico de seleção;
- contrato, salário e número da camisa apenas quando houver fonte confiável;
- jogadores similares;
- estatísticas reais;
- transferências reais;
- títulos e campanhas;
- dynamicOverall;
- sistema FutScout de potencial;
- valor de mercado.

---

## 17. Componentes e código legado

Antes de apagar componentes ou scripts aparentemente não utilizados:

- verificar referências;
- verificar se fazem parte de testes ou roadmap;
- não remover apenas por parecer legado.

Código duplicado pode ser consolidado, mas somente após validação.

---

## 18. Testes e validação

Antes de considerar uma alteração concluída:

Executar pelo menos:

`npx tsc --noEmit`

Quando aplicável:

`npm run lint`

Para alterações Prisma:

`npx prisma validate`

Após migration:

`npx prisma generate`

Não executar chamadas externas apenas para validar TypeScript.

Criar testes locais/mockados sempre que possível.

---

## 19. Scripts

Scripts podem ter comportamentos diferentes:

- somente leitura;
- teste;
- gravação;
- sincronização;
- auditoria;
- reset.

Antes de executar um script:

- ler o arquivo;
- identificar se ele modifica banco;
- identificar se chama API externa;
- informar o impacto.

Scripts destrutivos nunca devem ser executados automaticamente.

---

## 20. Git

Antes de mudanças relevantes:

- verificar estado do Git;
- revisar arquivos modificados;
- preservar alterações do usuário.

Nunca:

- descartar mudanças;
- executar hard reset;
- sobrescrever trabalho local;

sem autorização.

Preferir mudanças pequenas e revisáveis.

---

## 21. Forma de trabalho dos agentes

Agentes devem trabalhar com responsabilidades separadas.

### Arquiteto

Responsável por:

- arquitetura;
- planejamento;
- dependências entre áreas;
- decisões estruturais;
- revisão de grandes mudanças.

Não deve implementar grandes alterações sem plano.

### Dados e APIs

Responsável por:

- EA;
- API-Football;
- futuras fontes externas;
- normalização;
- matchers;
- rate limit;
- caches;
- pipelines de sincronização.

Não deve redesenhar frontend sem necessidade.

### Backend e Banco

Responsável por:

- Prisma;
- PostgreSQL;
- models;
- migrations;
- índices;
- integridade;
- transações;
- serviços de persistência.

Não deve executar migrations destrutivas sem aprovação.

### Frontend e UI

Responsável por:

- páginas;
- componentes;
- responsividade;
- UX;
- identidade visual;
- filtros;
- visualização de dados.

Não deve alterar schema Prisma apenas para facilitar UI sem aprovação arquitetural.

### QA e Auditoria

Responsável por:

- TypeScript;
- lint;
- testes;
- builds;
- auditorias;
- duplicidades;
- regressões;
- integridade.

Não deve alterar comportamento funcional apenas para fazer um teste passar sem entender a causa.

---

## 22. Regra de ownership

Um agente não deve modificar indiscriminadamente outras áreas.

Se uma tarefa exigir mudança em outra camada:

1. identificar a dependência;
2. explicar a mudança;
3. alterar apenas o mínimo necessário;
4. validar impacto.

Mudanças cross-layer relevantes devem passar por revisão arquitetural.

---

## 23. Mudanças incrementais

Preferir:

- pequenas alterações;
- um objetivo por vez;
- validação depois de cada etapa;
- diffs claros.

Evitar:

- refactors gigantes não solicitados;
- renomeações em massa;
- alterações cosméticas misturadas com mudanças críticas;
- reescrita de código funcional sem benefício comprovado.

---

## 24. Segurança operacional

Nunca executar automaticamente:

- reset de banco;
- exclusão em massa;
- migration destrutiva;
- sincronização completa;
- chamada massiva de API;
- mudanças em produção;
- comandos irreversíveis.

Solicitar autorização antes.

---

## 25. Estado atual do desenvolvimento

O FutScout está em fase de preparação e validação da beta pública e internacional.
A fundação de dados e o pipeline de sincronização EA já possuem implementação consolidada.

Estado implementado:

- integração API-Football com matchers de clubes e jogadores, controle de tentativas, cache persistente de elencos, tratamento de rate limit, matching direcionado, modos cache-only e fail-fast e sincronização de dados reais;
- catálogo público de jogadores, clubes e ligas;
- favoritos e comparação de jogadores;
- melhorias de UX responsiva e mobile nos perfis;
- internacionalização PT-BR/EN, SEO, sitemap e CI preparados para a beta.

O runtime público usa PostgreSQL pela conexão pooled `DATABASE_URL` e serve o catálogo com dados já persistidos. As sincronizações EA e API-Football são operações separadas do runtime público e não devem ser necessárias para atender às páginas do catálogo.

A integração API-Football continua evolutiva, mas não representa sozinha o estágio atual do projeto nem bloqueia automaticamente a beta.

---

## 26. Princípio final

A prioridade do FutScout é:

CORREÇÃO DOS DADOS
>
AUTOMAÇÃO
>
ESCALABILIDADE
>
VELOCIDADE DE IMPLEMENTAÇÃO

É melhor uma feature levar mais tempo e preservar integridade do que produzir rapidamente dados incorretos.

---

## 27. Política permanente de acompanhamento EA FC

- Nesta fase, desenvolvimento e filas prioritárias são exclusivamente de futebol masculino, priorizando atletas reais da edição atual. Futebol feminino fica adiado, preservando arquivos, snapshots e registros existentes. Atletas reais ativos fora do EA FC são enriquecidos progressivamente, sem bloquear a conclusão da edição atual.

- Priorizar a cobertura dos jogadores da edição atual; a busca salarial de jogadores históricos é opcional, não um gate obrigatório da edição atual.
- Acompanhar edições e atualizações por snapshots completos e compatíveis, com ID EA, origem, hash, edição, versão/data comprovadas e data de detecção separada.
- Distinguir banco estático residual, ratings, Squads e população de uma carreira. Registro estático ou cache de ratings não prova disponibilidade jogável.
- Remoção de elenco não significa aposentadoria: preservar cadastro, histórico, dados Real e todos os valores de mercado. Retornos reutilizam o mesmo cadastro.
- Reutilizar o pipeline EA, leitores, observações e invalidação existentes. Fontes incompletas ou falhas nunca autorizam remoções.
- A detecção e preparação locais não autorizam migrations, criação de jogadores ou ativação automática de escrita; apresentar o resultado e obter a aprovação correspondente antes da ativação.
## 28. Política de publicação do catálogo e acesso de emergência

- Toda publicação de rotina, manual ou automática, passa pelo promotor exclusivo do FutScout. O promotor verifica a origem e a integridade do candidato, o deployment anterior, a admissão, a exclusividade e o journal durável antes de escrever. Builds automáticos do GitHub podem produzir candidatos sem atribuir o domínio público.
- A conta Owner da Vercel só pode promover diretamente em emergência. Antes da intervenção, pausar novas admissões e execuções, drenar as chamadas e confirmar no journal que não há publicação em andamento. Registrar o motivo, o deployment, a seleção e o estado anterior antes de intervir.
- Após a intervenção administrativa, a identidade independente deve reconciliar as operações pendentes com o deployment e a seleção efetivamente observados. Validar a integridade de Production e o funcionamento público em PT e EN antes de retomar a automação. Preservar o histórico e as evidências.

## 29. Projeção pública uniforme do catálogo

- Aplicar as mesmas regras de apresentação nos componentes e leitores compartilhados de perfis, cards, buscas, favoritos, comparações, rankings e elencos de clubes, ligas e seleções. A regra vale para as populações atuais e futuras.
- Usar a formatação monetária compacta M/K na exibição pública em PT/EN. Preservar moeda, origem, classificação de estimativa, dados brutos de transferências e entradas de filtros. Cálculos, ordenação e filtros operam sobre os valores originais.
- Restringir proveniência técnica, evidências, fornecedores, versões de elenco, métodos de extração, cálculos, parâmetros e metodologias proprietárias ao ambiente interno autorizado. Nas APIs, no HTML, nos payloads React, em bundles, metadados e arquivos estáticos, projetar somente dados públicos necessários ao uso.
- Aplicar a regra a jogadores atuais, históricos e futuros, em todas as abas e nos componentes compartilhados. Preservar rótulos, legendas, valores e estados funcionais. Identificar estimativas no rótulo existente quando necessário e manter as atribuições exigidas conforme as licenças e contratos. Aplicar a [regra oficial de apresentação pública](docs/public-catalog-presentation.md).
- Vincular escudos, bandeiras, clubes, seleções, posições e camisas às identidades e aos contextos confirmados. A afiliação a uma confederação é uma propriedade da associação e não comprova convocação. Manter dados Game e Vida Real independentes.
- Validar o catálogo ativo e histórico inteiro em cada auditoria de projeção. Separar referências efetivamente desconhecidas de dados publicados que não aparecem. As lacunas de origem seguem na investigação automática, conforme permissões e evidências.
- Validar as superfícies compartilhadas em produção em PT/EN, desktop e mobile, pelo fluxo do promotor exclusivo.

- A área inteira do card de jogador abre o perfil no mesmo contexto. Links e controles internos têm destinos e ações independentes. Controles clicáveis não exibem sublinhado em nenhum estado. Indicar foco pelo teclado com contorno visível.

- Contagens, elencos, ordenação e Rating FutScout de clubes e ligas usam os mesmos vínculos elegíveis do respectivo contexto. Itens sem elenco ficam fora da listagem por padrão, com registros e URLs históricas preservados. Reutilizar somente escudos e logos com identidade e uso validados.

## Cobertura visual do Game

- A fila obrigatória de escudos e logos do Game inclui clubes e competições com presença comprovada na edição, inclusive entidades com elenco fictício, parcial ou sem jogadores vinculados. Use IDs nativos e evidências de uso atual. A existência de um arquivo Legacy isolado ou uma ausência de jogadores não determina a presença.
- Preserve a representação licenciada ou genérica usada pelo jogo. Registre identidade, versão, integridade e direitos do arquivo antes de publicar pelo registro compartilhado. A licença da EA para o jogo e a autorização de uso no FutScout são evidências distintas.
- Atualize as superfícies públicas a partir do recurso central por entidade e contexto. Preserve Vida Real, vínculos e históricos das entidades fora do escopo Game. A revisão semanal compara sinais nativos e encaminha somente mudanças documentadas para verificação.


## 30. Navegação e estado compartilhados

- Clubes: aplicar a presença masculina comprovada na edição vigente antes da busca, contagem e paginação, igualmente em Game e Vida Real. Não confundir presença do clube com licenciamento dos atletas ou elegibilidade de importação de Carreira. Não remover cadastros históricos por ausência na descoberta.
- Reutilizar estrelas oficiais e orçamento inicial GAME sem derivar estrelas do Rating FutScout. Titulares e reservas exigem vínculo nativo ou escalação oficial do contexto; jogadores restantes não são presumidos reservas. Zonas da classificação exigem descrição autenticada da competição e temporada. Regras completas em `docs/club-public-directory-and-rosters.md`.

- Dê a cada aba uma responsabilidade principal. Jogadores concentra busca e buscas salvas. Favoritos concentra a organização das listas. Histórico reabre páginas visitadas. Comparar mantém a seleção e a análise lado a lado.
- As responsabilidades de cada aba devem complementar as demais. Evite duplicação desnecessária de funcionalidades. Elencos concentra a montagem de equipes, titulares e reservas, reutilizando a busca e os leitores do catálogo.
- Todas as abas atuais e futuras devem utilizar a mesma fonte centralizada de dados e os mesmos componentes compartilhados, quando aplicável. Toda alteração de dados deve refletir automaticamente em todas as áreas dependentes do site, incluindo caches, índices e dados derivados.
- Novas funcionalidades devem nascer integradas às funcionalidades existentes, reutilizando seus serviços, componentes e estados compartilhados.
- Use a URL canônica e o estado compartilhado para comunicar contexto Game/Vida Real, filtros, ordenação e seleção de comparação entre abas. Preserve trabalhos em andamento ao navegar ou trocar o idioma. Mantenha preferências Game e Vida Real independentes onde a área oferece os dois contextos.
- Use as mesmas identidades e projeções do catálogo em perfis, cards, listas, elencos e comparação. Persistir referências e preferências do usuário é suficiente. Resolva dados e vínculos atuais a partir dos leitores compartilhados em cada exibição.
- A navegação entre abas deve preservar filtros, escolhas, favoritos, jogadores selecionados para comparação e elencos em organização.
- A Scout IA deve utilizar as funcionalidades, serviços e controles existentes, sem recriar sistemas paralelos. Propostas de montagem de equipes devem utilizar os comandos validados do módulo squadBuilder e preservar o contexto do elenco.
- Reutilize componentes e controles. Reserve detalhes expansíveis para ações secundárias que o usuário possa precisar. Preserve o layout aprovado, links sem sublinhado e foco visível por teclado.
- Valide jornadas completas em PT e EN, Game e Vida Real, desktop e mobile antes de promover. Preserve a automação do catálogo, o controle de promoção exclusiva e os trabalhos paralelos.
- Preserve a separação entre Game e Vida Real, o desempenho, a identidade visual e a simplicidade de utilização em toda integração.
- Toda nova entrega deve passar por testes de integração entre abas, verificando a propagação dos dados, a preservação do estado e a integração com as funcionalidades existentes.
- Elencos mantém cenários pessoais separados dos dados publicados. Contratações, vendas, empréstimos, funções escolhidas e orçamentos pertencem ao planejamento. Reutilize os comandos do squadBuilder e as validações de squadPlanning também nas futuras operações da Scout IA.
- Importe clubes pelos vínculos centrais do respectivo contexto e confira a completude antes de aplicar. Preserve equipes já salvas ao migrar o formato de preferências. A leitura de elencos completos deve ser limitada em lotes e projetar somente os campos necessários para a interface.
- Some valores econômicos por moeda, preserve ausências e identifique totais parciais. Uma participação salarial de empréstimo exige referência comprovada ou entrada explícita no cenário. Familiaridade FC IQ +/++ vem dos dados do jogador e permanece independente da função escolhida no planejamento.

## Sistema compartilhado de interações

- Cidadania adicional pode usar Wikidata identificado como fonte comunitária não oficial, exclusivamente com P27 explícito, identidade pessoal corroborada e pacote admitido por hash. Usar `WIKIDATA`/`CORROBORATED`/`PERSONAL`; nunca rotular como fonte oficial ou dado nativo EA. Reutilizar o leitor de cidadania nos cabeçalhos e diretórios dos dois contextos, sem criar vínculo com seleção. Preservar conflitos e quarentena; P1532, convocação e nascimento não comprovam cidadania. As regras detalhadas estão em `docs/wikidata-citizenship.md`.

> Todo elemento clicável, existente ou futuro, deverá utilizar o sistema visual compartilhado de interações. Alterações de padronização deverão ser aplicadas globalmente, salvo quando o proprietário solicitar expressamente uma alteração pontual.

- A fonte única dos estados visuais é `app/interactions.css`, conforme o [design oficial](docs/design-system.md). Não reintroduzir efeitos locais de hover, sublinhados ou focos conflitantes em páginas e componentes.
- Utilizar controles semânticos, foco visível, estados selecionados/desabilitados acessíveis e áreas de toque adequadas. Blocos estáticos não devem parecer clicáveis. Preservar cores funcionais, geometria, movimento tático e preferências de acessibilidade.
- Preservar o link estendido do card oficial e as ações internas independentes; nunca desabilitar um controle com click-through para o perfil.
- Executar a auditoria de interações e as jornadas de regressão nas duas línguas e contextos, desktop e celular. Não alterar dados, Scout IA pausada, PR #75 ou controles de publicação para realizar uma padronização visual.

## Identidade cromática e comportamento visual permanentes

- Usar os tokens semânticos de `app/design-system.css`: títulos principais, seções, subtítulos, texto, legendas, links comuns e ações principais possuem papéis distintos. Não substituir os tokens legados que alimentam cores esportivas e estados funcionais.
- Preservar integralmente cores de atributos, goleiros, Overall, potencial, posições, PlayStyles/Plus, FC IQ/+/++, radares, indicadores, zonas de classificação, cartões, formações, seleção, favoritos e comparação. O registro verificável e a política estão em `docs/design-system.md`.
- Aplicar interações exclusivamente pela camada compartilhada de `app/interactions.css`. Superfícies independentes usam elevação visual de 2 px e sombra discreta em 180 ms, somente com mouse/ponteiro preciso. Não adicionar bordas fortes no hover, neon, sublinhados, setas, tooltips redundantes ou textos decorativos. Preservar tooltips essenciais de controles apenas com ícones.
- Elevação usa transformação de composição, sem deslocar o fluxo nem os vizinhos. Uma ação interna assume o hover do card. Preservar cliques independentes e toda a superfície de navegação, inclusive espaços vazios e bordas. Elementos do campo tático e cores semânticas não recebem animação concorrente.
- Preservar fonte, tamanho, peso, espaçamento, dimensões, layout, legendas e funcionalidades. Respeitar foco visível, movimento reduzido, alto contraste e toque sem hover persistente. Não adicionar JavaScript de animação nem consultas de dados para aplicar identidade visual.
- Toda entrega, atual ou futura, nasce integrada aos dados e estados compartilhados. Validar todas as áreas, Game/Vida Real, PT/EN, desktop, tablet e celular, incluindo 320 px. Comparar cores protegidas, capturas, geometria em repouso e desempenho antes/depois; preservar resultados reprovados.
- Estas regras valem globalmente para componentes atuais e futuros, salvo exceção pontual expressamente autorizada pelo proprietário. Publicação somente pelo promotor exclusivo, com journal concluído, exclusividade liberada e rollback disponível.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
