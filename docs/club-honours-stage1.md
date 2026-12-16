# Títulos dos clubes — primeiro contrato de dados

Estado em 16/12/2026: módulo de preparação local, sem leitura pública, migration ou
publicação. A aba Troféus ainda mostra o estado indisponível.

## Fontes verificadas para o piloto

- Real Madrid: <https://www.realmadrid.com/en-US/the-club/track-record/football>
- FC Barcelona: <https://www.fcbarcelona.com/en/football/first-team/honours>

As páginas institucionais apresentam totais por competição e as edições
conquistadas. A API-Football documenta `/trophies` para jogadores e técnicos,
sem parâmetro de clube: <https://www.api-football.com/documentation-v3>.
Títulos de jogadores do elenco atual não são títulos históricos do clube.

## Preparação

`lib/clubHonours.ts` recebe uma observação com ID interno e EA do clube, URL
institucional revisada, horário UTC, SHA-256 do documento e lista de edições
por competição. O preparador recusa troca de identidade/fonte, hash ausente,
edições duplicadas e total que não coincide com a lista. A saída é uma linha
por edição, com a fonte e o hash preservados. Um grupo ausente não significa
zero títulos e não deve substituir uma revisão publicada.

Os nomes das competições e suas edições devem ser revisados contra a fonte
antes da criação da observação. A mesma competição pode mudar de nome;
associar nomes históricos a um identificador exige decisão explícita, sem
somar categorias heterogêneas. O preparador **não** captura HTML, infere
vencedores de placares nem escreve no banco.

## Próxima etapa

Construir captura versionada e auditável das páginas oficiais, medir cobertura
dos 20 clubes e confirmar licenças/condições de uso. Depois, ensaiar snapshots
imutáveis e seleção publicada no PostgreSQL isolado, com revisão de identidade,
leitura independente e reversão. Só então ligar a aba pública. Clubes sem
fonte completa exibem indisponibilidade, sem totais fabricados.
