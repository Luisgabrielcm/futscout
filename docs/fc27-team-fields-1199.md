# Camisa e posição por equipe no FC27

A fonte é o Squads oficial EA FC 27 PC64 MAIN 1199. O manifesto do provedor
identifica 1199, e o nome do binário contém 2026-11-23. A data efetiva de
publicação no servidor permanece desconhecida.

- Binário conservado: squads_20261123_1199_1.original.bin.
- SHA-256 do binário: 1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864.
- SHA-256 do export já existente: 4575bb3c8545d38daea6859557e8b315f1cf2e5037215642a3d03d237c54fd57.
- Tabelas: teamplayerlinks para camisa e posição; teams e leagueteamlinks para
  identidade e contexto. A legenda numérica foi corroborada pela documentação
  em https://sofifa.com/document?profile=new; ela não é a fonte dos vínculos.

| ID EA | Contexto | ID EA da equipe | Equipe | Liga EA | jerseynumber | position | PT / EN |
|---|---|---|---|---|---|---|---|
| 209331 | Clube | 436 | Trabzonspor | 68 | 10 | 12 | MD / RM |
| 209331 | Seleção | 111130 | Egito | 78 | 10 | 18 | MEI / CAM |
| 231747 | Clube | 243 | Real Madrid | 53 | 10 | 25 | ATA / ST |
| 231747 | Seleção | 1335 | França | 78 | 10 | 25 | ATA / ST |

O vínculo Real Madrid Classic (132704, liga 2255) é excluído. Para camisa e posição por
equipe, a apresentação exige ID do jogador, ID da equipe, contexto Game nativo
e versão/hash exatos do elenco. Mudança, ausência de identidade ou projeção
resultam em `—`. A posição geral do jogador permanece no cabeçalho e no mapa.

## CAF e UEFA — candidaturas de marca

O tipo de entidade BrandAssetEntityType hoje admite CLUB e LEAGUE. Nenhum
registro aprovado desse contrato pode representar a identidade de uma
confederação. Não cadastrar CAF/UEFA como liga nem reutilizar as marcas de
AFCON, UEFA Champions League ou EURO.

| Candidato | Evidência de identidade e marca institucional | Política de origem | Estado |
|---|---|---|---|
| CAF | https://www.cafonline.com/media/1hofyhgg/caf-statutes-2024.pdf#page=38 | https://www.cafonline.com/en/terms-of-service/ | REVIEW_REQUIRED / DISPLAY_BLOCKED |
| UEFA | https://www.uefa.com/news-media/topic/about%20uefa/legal/ | https://www.uefa.com/termsconditions/ | REVIEW_REQUIRED / DISPLAY_BLOCKED |

Para ingressar no Registry, vincular um tipo de entidade específico pelo ID
institucional CAF ou UEFA e preservar a identidade separada da imagem.
Selecionar a arte institucional em versão autorizada, comparar visualmente
com o material institucional, registrar origem, formato, dimensões e SHA-256.
Registrar condições de uso e decisão de exibição separadamente. Até passar
esses controles, manter apenas o texto. Nenhum arquivo de logo foi copiado.
