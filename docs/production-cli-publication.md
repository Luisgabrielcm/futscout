# Procedimento padrão de publicação CLI

O procedimento validado em 15/12/2026 publicou `e00823a` no projeto Vercel
`prj_bxwmEhksloSEAEbCqdEUJRAmeiQm`, organização
`team_mvpRKJmPcSfb8So1RbdxvzyI` (`fut-scout`). A integração GitHub usa `master`,
mas uma publicação por CLI deve declarar explicitamente o projeto e Production.

## Configuração preservada

A configuração não está integralmente nas variáveis persistentes do projeto:
o runtime validado combina 48 overrides da receita privada com variáveis do
projeto/plataforma, totalizando 93 nomes. Não recriar esses overrides manualmente
nem assumir que `deploymentId` os herdará ao enviar novos arquivos por REST.

Carregar a receita privada existente em memória, confirmar sua procedência e
digest contra o recibo da última publicação. Valores não devem aparecer em
argumentos, logs, arquivos `.env`, commits ou relatórios. Usar o ambiente do
processo e argumentos `--env NOME --build-env NOME`. Quando uma cópia operacional
for necessária, conservar somente a versão protegida por DPAPI do usuário Windows.

`DATABASE_URL` continua sendo a conexão pooled do runtime. `DIRECT_URL` não é
fallback. Preservar cada flag de job conforme o deployment vigente; nunca
acrescentar `0` ou `1` por conveniência. Mudança de HEAD ou configuração concorrente
exige reconciliação antes de promover.

## Sequência obrigatória

1. Ler o alias `futscout.vercel.app`, projeto, organização, SHA, variáveis por
   nome/escopo e metadados. Registrar o deployment anterior para rollback.
2. Preparar checkout limpo baseado no HEAD público, integrando apenas o delta
   autorizado. Preservar commits concorrentes; não usar force push ou recuar master.
3. Reutilizar artefatos privados e seus hashes. Conferir o pacote com `deploy --dry`:
   nenhum `.env`, audit, node_modules ou dado privado estranho ao runtime.
4. Executar os testes afetados, TypeScript e lint. Não repetir componentes
   inalterados sem necessidade.
5. Usar o CLI oficial autenticado, com `deploy <checkout> --prod --skip-domain
   --project <projeto> --scope fut-scout --yes --json --no-wait`, metadado do SHA
   exato e todos os overrides recuperados. O domínio permanece no deployment anterior.
6. Aguardar READY e exigir os mesmos 93 nomes de runtime, todos os controles de
   aplicação no build, digest da receita preservado e escopos do projeto intocados.
   Identificadores automáticos de deployment e controles internos da plataforma
   são distinguidos das configurações da aplicação.
7. Conferir os hashes dos arquivos, Game/Real, comparação, PT/EN, desktop/mobile e
   integridade dos dados protegidos. READY sozinho não autoriza promoção.
8. Reconfirmar que o alias ainda aponta para o deployment anterior; registrar
   intenção durável e promover somente o ID validado com `vercel promote <id>
   --yes --scope fut-scout`.
9. Validar o alias, SHA, READY e funcionamento público; gravar recibo sem segredos.
   Em resultado indeterminado, reconciliar em vez de repetir criação/promoção.
10. Rollback: promover o deployment anterior registrado, após conferir concorrência.
    Uma publicação somente de infraestrutura/leitura não exige rollback de banco.

Os scripts históricos em `audit/output` são recibos de operações específicas e
possuem guards de SHA/deployment. Não executá-los cegamente contra um novo HEAD.
O procedimento não autoriza migrations, sincronizações, escritas de dados,
mudanças persistentes de ambiente ou ativação de jobs.
