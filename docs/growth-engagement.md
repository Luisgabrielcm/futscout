# Crescimento, navegação e receita — primeira etapa

Objetivo: ajudar o visitante a encontrar e comparar jogadores com menos esforço.
12–13 páginas por sessão e RPM maior são hipóteses a testar, não resultados
garantidos. Não dividir conteúdo em páginas artificiais, forçar recarregamentos
ou contar cliques como visualizações.

## Entrega desta branch

- Perfis completos oferecem atalhos para o catálogo por posição, posição até
  21 anos ordenada por potencial e posição na mesma liga do jogo, quando conhecida.
  O filtro existente também considera posições secundárias. Não há score de
  similaridade inventado, lista hardcoded ou nova consulta no perfil.
- Catálogo e perfis permitem retomar até oito jogadores vistos nesta aba, com
  histórico limpável em `sessionStorage` e fallback em memória. Armazenam somente
  slug e nome; não copiam salários, valores ou outros dados econômicos.
- Descrição SEO individual em PT/EN preserva canonical e hreflang existentes.
- GA4 opcional, desligado por padrão. Nenhuma conta, tag de anúncios, chamada de
  API paga, migração ou modificação produtiva faz parte desta entrega.

## Ativação da medição, quando houver uma conta

1. Criar uma propriedade GA4 e fluxo web para o domínio aprovado do FutScout.
2. **Desativar a Medição otimizada (Enhanced Measurement) do fluxo** antes de
   ativar este código. O app envia visualizações manualmente, inclusive após
   navegação no App Router; os eventos automáticos podem duplicar visualizações
   e coletar URLs/termos que este adaptador não envia. Não instalar outra tag ou
   container em paralelo.
3. Conferir os controles de coleta, retenção e acesso da propriedade e completar
   a política de privacidade do FutScout com o responsável e o uso de Analytics.
   O controle desta branch é para medição; não substitui uma CMP de publicidade.
4. Definir `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-...` no ambiente aprovado e reconstruir
   o app. É um identificador público, não uma credencial. Sem ID válido, não há
   tag nem interface de consentimento. Ativar em Production exige aprovação.
5. Validar primeiro em ambiente privado de homologação com a propriedade de
   teste: antes de aceitar e após recusar, nenhuma requisição Analytics deve
   ocorrer. Depois de aceitar, verificar uma única `page_view` por navegação no
   relatório em tempo real/Tag Assistant; testar aceitar, recusar, revogar e
   recarregar. Testar também favoritos/comparação e navegação voltar/avançar.
6. Para desligar globalmente, remover o ID e reconstruir. Para revogar por
   visitante, usar “Preferências de medição”: bloqueia eventos com `ga-disable`
   e remove os cookies host-only com prefixo dedicado.

A tag só é carregada após escolha positiva. A preferência fica neste navegador;
se o armazenamento estiver bloqueado, vale apenas durante esta execução. Google
Signals e personalização de anúncios ficam desativados. O adaptador envia apenas
rotas públicas sem query/hash, tipo de página, idioma e ações predefinidas. Não
envia texto de busca, slugs de favoritos/comparação, nomes de visitantes ou IDs
de conta. O Google ainda recebe dados técnicos da conexão após consentimento;
isso não é uma promessa de anonimato. Eventos de admin/API/rotas desconhecidas
não são enviados. A medição representa os visitantes que consentiram.

## Eventos e interpretação

| Evento | O que mede |
| --- | --- |
| `page_view` | Entrada ou navegação para rota pública; filtros/paginação aplicados no catálogo também contam. Mesma rota/contexto repetida por um efeito React não duplica. |
| `profile_open` | Clique no link de um card; é intenção, não outra visualização. |
| `discovery_position`, `discovery_youth`, `discovery_league` | Clique em um caminho de descoberta do perfil. |
| `recent_player_open` | Retomada de um perfil no histórico da sessão. |
| `favorite_add`, `favorite_remove` | Alteração válida da seleção de favoritos. |
| `compare_add`, `compare_remove`, `compare_open` | Alteração válida da seleção ou abertura do comparador. |

Usar `page_type` e `language` como dimensões de evento, se necessárias nos
relatórios. Os slugs públicos dos perfis aparecem no caminho da página, mas os
parâmetros privados do navegador nunca são enviados pelo adaptador. `page_referrer`
usa somente a rota pública anterior da execução, sem query; a primeira entrada
fica vazia. Essa redução limita atribuição de campanhas/origem. Hashes e mudanças
de parâmetros de retorno do mesmo perfil não geram outra visualização.

## Próximos testes de produto e monetização

| Ordem | Trabalho | Evidência para decidir |
| --- | --- | --- |
| 1 | Medir uma linha de base por dispositivo, idioma e origem durante um período representativo. | Sessões, visualizações/sessão, engajamento, abertura de perfis e uso de comparação; comparar períodos equivalentes. |
| 2 | Validar descoberta e retorno aos perfis; ajustar texto/posição se necessário. | Mais perfis úteis consultados e comparações concluídas, sem piorar conclusão de tarefas, abandono ou desempenho. |
| 3 | Revisar Search Console, indexação, sitemap, canonical, 404 e conteúdo próprio útil por intenção de busca. | Impressões/cliques orgânicos e consultas relevantes; não criar milhares de páginas de filtros duplicadas. |
| 4 | Medir LCP, INP e CLS em dispositivos reais antes e depois de qualquer anúncio. | Percentil 75 por dispositivo: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1 como metas de experiência. Não foi executado teste de carga nesta branch. |
| 5 | Após aprovação da rede de anúncios, experimentar poucos espaços responsivos com dimensões reservadas e carregamento adequado. | Receita/sessão, RPM de página, visibilidade e experiência juntos. Nenhum anúncio real foi ativado nesta etapa. |
| 6 | Avaliar demanda de anunciantes, patrocínio e assinatura como frentes separadas. | Receita incremental e retenção medidas; não somar estimativas a receita realizada. |

Não há um número de usuários suportados ou ganho de RPM demonstrado por estas
mudanças. Testes de carga e otimização de consultas/cache requerem ambiente de
homologação e perfil de tráfego; não usar o banco produtivo para simular carga.

RPM de página = receita publicitária ÷ visualizações de página × 1.000.
RPM de impressão = receita publicitária ÷ impressões de anúncio × 1.000.
Não multiplicar páginas por anúncios e aplicar RPM de página novamente.
Receita por sessão = receita publicitária ÷ sessões; receita bruta não é lucro.
Mais páginas não garante RPM maior, e R$12 é apenas um exemplo de simulação.

Referências: [visualizações manuais GA4](https://developers.google.com/analytics/devguides/collection/ga4/views),
[consentimento básico](https://developers.google.com/tag-platform/security/guides/consent?consentmode=basic),
[controles de privacidade](https://developers.google.com/tag-platform/security/guides/privacy),
[RPM de página](https://support.google.com/adsense/answer/190515?hl=pt-BR),
[Core Web Vitals](https://web.dev/articles/vitals).

## Validação local desta entrega

- TypeScript, lint e build de produção com Turbopack passaram. Build usa URLs
  PostgreSQL fictícias, sem banco externo. Há dois avisos já existentes em
  `instrumentation.ts` sobre APIs Node no Edge; esse arquivo não foi alterado.
- Nove testes novos cobrem descoberta, histórico, armazenamento bloqueado,
  sanitização, consentimento, visualizações e revogação. Passaram novamente após
  a revisão final do adaptador.
- Regressão: 2.545 testes passaram, nove testes opt-in ficaram ignorados. Oito
  testes do executor `tests/unit/scripts/testDiscovery.test.ts` foram excluídos
  desse segundo comando porque a execução integral falha ao abrir o socket IPC
  do CLI `tsx` neste ambiente (`listen EPERM`). Não foram considerados aprovados.
- Value e Contract: 183 testes passaram. Os comandos usaram `node --import tsx`
  para evitar o CLI com IPC; nenhum script de sincronização/migração foi rodado.
- Não há validação HTTP com banco real, teste de carga, teste visual em navegador
  nem teste contra uma propriedade GA4 real nesta entrega. O Chromium disponível
  no host aponta para um binário ausente. A suíte completa/Quality gates deve
  ser confirmada em um executor sem essa limitação antes de integrar a branch.
- Branch `work/growth-engagement-foundation`, base `766c629`. O envio ao
  repositório público para revisão foi autorizado. `vercel.json` desativa deploy
  automático especificamente desta branch. Merge e deploy continuam pendentes
  de revisão e aprovação separadas; Analytics permanece sem ID configurado.

## Regressão de navegação em navegador

O CI inclui `scripts/growthJourney.test.mjs`: seis cenários Chromium com os
componentes React reais, dados sintéticos, HTTP local e recursos externos
interceptados. A fixture adapta somente navegação/carregamento de scripts do
Next; não cria rota no app nem consulta banco ou conta Google. React roda em
StrictMode para detectar problemas de efeitos e assinaturas de armazenamento.

- PT/EN, larguras de 390 e 1.280 px: descoberta, retomada de perfis, histórico
  após recarregar, limpeza, favoritos, seleção para comparar e overflow horizontal.
- Armazenamento bloqueado: histórico em memória e recusa de medição continuam
  utilizáveis, sem requests externos.
- Consentimento: recusar, persistir a escolha, aceitar, navegar, voltar, separar
  ações de visualizações, omitir parâmetros privados e revogar apagando cookies.
  A requisição da tag é atendida por um mock local; nenhum SDK Google é executado.

Esses testes não substituem a homologação privada da aplicação completa com
App Router, dados persistidos, propriedade GA4 real e inspeção visual. A fixture
é um teste de componentes no navegador, não um Preview publicado do FutScout.
