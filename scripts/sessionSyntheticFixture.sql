-- Disposable integration data ONLY. This file is never a production seed or
-- provider evidence. All identities/names/amounts are deliberately synthetic.
BEGIN;
INSERT INTO "League" (id,"externalId",name,slug,country,"updatedAt")
SELECT 'fixture-league-'||i, 'fixture-league-'||i, 'Fixture League '||i,
 'fixture-league-'||i,'Brazil',now() FROM generate_series(1,5) i;
INSERT INTO "Club" (id,"externalId",name,slug,"leagueId","updatedAt")
SELECT 'fixture-club-'||i,'fixture-club-'||i,'Fixture Club '||i,'fixture-club-'||i,
 'fixture-league-'||((i-1)%5+1),now() FROM generate_series(1,25) i;
INSERT INTO "Player" (id,"externalId",slug,name,"dateOfBirth",nationality,position,"clubId","officialOverall","updatedAt")
SELECT 'fixture-player-'||lpad(i::text,5,'0'),(990000000+i)::text,
 'fixture-player-'||lpad(i::text,5,'0'),'Fixture Player '||lpad(i::text,5,'0'),
 DATE '2006-01-01','Brazil',(ARRAY['MC','ATA','ZAG','PE','GOL'])[(i-1)%5+1],
 'fixture-club-'||((i-1)%25+1),60+(i%31),now() FROM generate_series(1,__ROWS__) i;
INSERT INTO "PlayerAttributes" (id,"playerId",__ATTRIBUTE_COLUMNS__,"updatedAt")
SELECT 'fixture-attributes-'||i,'fixture-player-'||lpad(i::text,5,'0'),__ATTRIBUTE_VALUES__,now()
 FROM generate_series(1,__ROWS__) i;
INSERT INTO "AdminEconomicRevision" (id,"playerId","eaId",section,revision,"requestId",action,payload,"contentHash",actor)
SELECT 'fixture-'||section||'-'||i,'fixture-player-'||lpad(i::text,5,'0'),(990000000+i)::text,
 section,1,'fixture-request-'||section||'-'||i,'EDIT',
 CASE section WHEN 'SALARY' THEN jsonb_build_object('weeklyEur',(500+((i-1)%100)*500)::text,'taxType','GROSS','composition','BASE')
 WHEN 'CONTRACT' THEN jsonb_build_object('start',null,'until',((2028+i%4)::text||'-12-31'),'renewed',null)
 ELSE jsonb_build_object('status','YES','amount',(1000000+i*1000)::text,'currency','EUR','conditions',null,'validUntil',null) END,
 encode(sha256(convert_to('synthetic-'||section||i,'UTF8')),'hex'),'synthetic-integration-fixture'
 FROM generate_series(1,__ROWS__) i CROSS JOIN unnest(ARRAY['SALARY','CONTRACT','CLAUSE']) section;
INSERT INTO "AdminEconomicHead" ("playerId",section,"revisionId",revision)
 SELECT "playerId",section,id,revision FROM "AdminEconomicRevision";
INSERT INTO "PlayerEconomicState" (id,"playerId",field,provider,"providerPlayerId",context,"snapshotVersion",presence,amount,currency,confidence,"matchState",status,metadata,"contentHash")
SELECT 'fixture-market-'||i,'fixture-player-'||lpad(i::text,5,'0'),'MARKET_VALUE','LIVE_FOOTBALL',
 'fixture-provider-'||i,'REAL_WORLD','synthetic-integration-fixture','VALUE',
 1000000+i*1000,'EUR','HIGH','MATCHED','VALID','{"synthetic":true}'::jsonb,encode(sha256(convert_to('synthetic-market-'||i,'UTF8')),'hex')
 FROM generate_series(1,__ROWS__) i;
INSERT INTO "PlayerEconomicObservation" (id,"stateId","playerId",field,"observedAt","requestId")
SELECT 'fixture-observation-'||i,'fixture-market-'||i,'fixture-player-'||lpad(i::text,5,'0'),
 'MARKET_VALUE',now(),'fixture-market-request-'||i FROM generate_series(1,__ROWS__) i;
INSERT INTO "PlayerEconomicCurrent" ("playerId",field,"observationId",revision,"selectedAt","selectionReason","policyVersion")
SELECT 'fixture-player-'||lpad(i::text,5,'0'),'MARKET_VALUE','fixture-observation-'||i,1,now(),
 'SYNTHETIC_INTEGRATION_FIXTURE','synthetic-integration-fixture' FROM generate_series(1,__ROWS__) i;
COMMIT;
