# Importação tática de clubes

A importação resolve as identidades do catálogo central. A camada de sugestões nunca escreve no catálogo.

## Evidência EA

O índice `lib/fc27ClubLineups.json` foi gerado do Squads oficial 1202 já extraído e validado no projeto, SHA-256 `970513498cafc50334ca33ac6932bb045812c9f0406b01b942ed5c9f82e4fdc1`. Usa `teamplayerlinks.position`: posições em campo 0–27; substitutos 28; reservas 29. O dicionário coincide com as posições canônicas do projetor EA existente e é corroborado pela [documentação de posições SoFIFA](https://sofifa.com/document?engine=impact) e pelo [dicionário histórico](https://soccergaming.com/forums/threads/creation-master-12-compatible-w-fifa-13.172627/page-21). Nenhum dado externo de escalação é importado.

O desenho é reconstruído das onze posições nativas; não alegamos ter recuperado um ID de formação ou instruções de treinador de uma tabela que não está disponível. Aceitamos somente onze posições únicas, um goleiro, onze identidades EA/internas concordantes, vínculo ao clube e versão/hash idênticos à seleção vigente. O arranjo precisa corresponder exatamente às posições de uma formação suportada. A ordenação lateral respeita os códigos nativos esquerdo/direito. Registros incompletos ou desatualizados usam sugestão.

`buildSquadClubLineups.ts` permite gerar novamente o índice a partir de um `NativeInput` já validado. Uma versão futura sem índice compatível usa automaticamente sugestões, sem reutilizar uma escalação antiga como atual. A atualização do índice exige o mesmo processo de validação/publicação de código; não há coleta ou escrita arbitrária.

## Sugestão e edição

A sugestão compara as formações suportadas, maximiza a cobertura por posições principais/secundárias e prioriza OVR conhecido, com desempate estável. Não inventa jogadores, posições ou atributos. Equipes com dados insuficientes mantêm vagas explícitas. A origem sugerida é exibida discretamente. Ao adicionar outro clube a uma escalação já editada, as posições ocupadas e o planejamento são preservados; somente vagas podem ser preenchidas. A substituição explícita do elenco permite aplicar a escalação do novo clube.

A familiaridade FC IQ +/++ é lida exclusivamente dos dados Game do jogador. A função escolhida é planejamento pessoal; não inventa especialização nem foco atribuído pelo treinador. Os cards reutilizam os links FC IQ e os comandos de movimentação/planejamento existentes. Titulares, reservas e saídas planejadas são conjuntos disjuntos, sem repetir todos os jogadores numa segunda lista.
A ferramenta `scripts/buildSquadClubLineups.ts` é operacional: permanece versionada no repositório, mas não integra o deployment público. O fluxo de código do promotor conserva o bloqueio a alterações em scripts; o pacote da aplicação contém apenas o índice derivado validado e seus leitores. A identidade dos titulares exige também a confirmação central de ID interno, ID EA e nascimento (`nativeIdentityVerified`), sem usar evidências econômicas como substituto desse controle.

## Substituição e seleção por posição
Importar substitui o cenário com a escalação completa do clube. Elencos preenchidos ou editados exigem confirmação a partir do estado persistido mais recente, inclusive se houver edição durante o carregamento. Cancelar preserva o cenário inteiro.

Clicar em uma posição abre um seletor acessível com todos os atletas do elenco aptos pela posição principal ou secundária. A busca paginada utiliza o leitor central do catálogo Game e inclui agentes livres; saídas planejadas não podem retornar silenciosamente à escalação. O campo permanece antes dos controles secundários no celular. Trocas por toque explícito e arraste preservam o mesmo comando compartilhado de escalação para futura Scout IA.
