import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import contracts from '../lib/verifiedRealClubContracts.json'
import clubs from '../lib/reviewedRealClubs.json'
import release from '../lib/realEconomicHtmlGapRelease.json'
import previous from '../lib/realEconomicGapRelease.json'
import {gameGapCells,type PublishedGameGapEntry} from '../lib/realEconomicGaps'
import * as gaps from '../lib/realEconomicGaps'
import {publicHtmlText} from '../lib/publicGameEconomicEvidence'
import {researchHash} from '../lib/researchEconomic'
import {loadCatalogModule} from './helpers/loadCatalogModule'

type Proof={playerId:string;eaId:string;slug:string;canonical:string;url:string;htmlSha256:string;headerSha256:string;capturedAt:string;fieldHtml:string;fieldHtmlSha256:string;rawGameValue:string;period:string|null;precision:string|null;currency:string|null;identityMethod:string}
type Provenance={provider:string;sourceRevision:Record<string,unknown>;publicHtml:{pt:Proof;en:Proof};displayPeriod:string|null}
const entries=release.entries as unknown as PublishedGameGapEntry[]
const sha=(s:string)=>createHash('sha256').update(s).digest('hex')
test('each added field has exact PT/EN public HTML evidence and an authenticated original revision',()=>{
 assert.equal(release.baseProductionSha,'6b01660008e15e406318889eb4d625dec5fb5da4');assert(entries.length>0)
 const playerIds=new Set(previous.entries.map(e=>e.playerId)),eaIds=new Set(previous.entries.map(e=>e.eaId))
 for(const entry of entries){assert(!playerIds.has(entry.playerId));assert(!eaIds.has(entry.eaId));playerIds.add(entry.playerId);eaIds.add(entry.eaId)
  for(const [field,ref] of Object.entries(entry.fields)){
   assert(ref);assert.equal(ref.sourceContext,'GAME');assert.equal(ref.verifiedReal,false)
   const p=ref.provenance as unknown as Provenance,source=p.sourceRevision
   assert.equal(p.provider,'PUBLIC_GAME_HTML_REFERENCE');assert.equal(source.playerId,entry.playerId);assert.equal(source.eaId,entry.eaId)
   assert.equal(source.field,({salary:'SALARY',contract:'CONTRACT',clause:'CLAUSE'} as Record<string,string>)[field])
   const core=Object.fromEntries(['playerId','eaId','clubId','field','revision','action','payload','classification','sourceUrl','sourcePublishedOn','capturedOn','priorId'].map(k=>[k,source[k]]))
   assert.equal(researchHash(core),source.contentHash);assert.equal(new URL(String(source.sourceUrl)).protocol,'https:')
   for(const locale of ['pt','en'] as const){const proof=p.publicHtml[locale]
    assert.equal(proof.playerId,entry.playerId);assert.equal(proof.eaId,entry.eaId)
    assert.equal(proof.canonical,`https://futscout.vercel.app/${locale}/jogadores/${proof.slug}`)
    assert.equal(proof.url,proof.canonical);assert.match(proof.htmlSha256,/^[a-f0-9]{64}$/);assert.match(proof.headerSha256,/^[a-f0-9]{64}$/)
    assert.equal(sha(proof.fieldHtml),proof.fieldHtmlSha256)
    const content=proof.fieldHtml.match(/<dd\b[^>]*>([\s\S]*?)<\/dd>$/)?.[1];assert.notEqual(content,undefined)
    assert.equal(publicHtmlText(content!),ref.values[locale]);assert.equal(proof.rawGameValue,ref.values[locale]);assert.notEqual(ref.values[locale],'—')
    assert(Date.parse(String(source.createdAt))<=Date.parse(proof.capturedAt))
    if(field==='salary'){assert.equal(proof.period,'WEEK');assert.equal(p.displayPeriod,'WEEK');assert(/semanal|weekly/i.test(proof.fieldHtml)||/\/(?:semana|week)\s*<\/dd>/.test(proof.fieldHtml));assert.notEqual((source.payload as Record<string,unknown>).periodUnknown,true)}
   }
  }
 }
})
test('the production server reader preserves every previous reference and enforces exact identity',()=>{
 const reader=loadCatalogModule<{readRealEconomicGapReference:(playerId:string,eaId:string,locale:'pt'|'en')=>ReturnType<typeof gameGapCells>}>('services/realEconomicGapReferences.server.ts',{'server-only':{},'../lib/verifiedRealClubContracts.json':contracts,'../lib/reviewedRealClubs.json':clubs,'../lib/realEconomicGapRelease.json':previous,'../lib/realEconomicHtmlGapRelease.json':release,'../lib/realEconomicGaps':gaps})
 for(const entry of previous.entries as unknown as PublishedGameGapEntry[])for(const locale of ['pt','en']as const)assert.deepEqual(JSON.parse(JSON.stringify(reader.readRealEconomicGapReference(entry.playerId,entry.eaId,locale))),gameGapCells(entry,entry.playerId,entry.eaId,locale))
 const first=entries[0];assert.deepEqual(JSON.parse(JSON.stringify(reader.readRealEconomicGapReference(first.playerId,'999999999','pt'))),{salary:null,contract:null,clause:null})
 assert.throws(()=>loadCatalogModule('services/realEconomicGapReferences.server.ts',{'server-only':{},'../lib/verifiedRealClubContracts.json':contracts,'../lib/reviewedRealClubs.json':clubs,'../lib/realEconomicGapRelease.json':previous,'../lib/realEconomicHtmlGapRelease.json':{entries:[previous.entries[0]]},'../lib/realEconomicGaps':gaps}),/DUPLICATE_IDENTITY/)
})
