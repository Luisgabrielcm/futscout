import test from 'node:test'
import assert from 'node:assert/strict'
import evidence from '../../../lib/nativeClubAbsence1199.json'
import {nativeClubAbsence1199} from '../../../lib/nativeClubAbsence1199'
import {nativeProfile} from '../../../lib/nativeFc27Profile.server'
import type {JointTransferViews} from '../../../lib/jointTransferContexts'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {mapDatabasePlayer} from '../../../mappers/mapDatabasePlayer'
import {catalogPlayer} from '../../fixtures/catalogPlayer'
 test('all192 no-club contexts are identity-bound, do not create a shirt, and exclude ordinary clubs',()=>{
 assert.equal(evidence.players.length,192);assert.equal(new Set(evidence.players.map(r=>r[0])).size,192);
 for(const [id,dob] of evidence.players){const p=nativeProfile(id);assert(p);assert.equal(p.dateOfBirth,dob);assert(nativeClubAbsence1199(p));assert.equal(p.gameClubShirtNumber,null);assert(!nativeClubAbsence1199({...p,dateOfBirth:'1900-01-01'}))}
 assert(!nativeClubAbsence1199(nativeProfile('252371')));assert(!nativeClubAbsence1199(null));
 })
 test('a displayed club, projection or different snapshot overrides the baseline absence',()=>{
 const p=nativeProfile('225645');assert(!nativeClubAbsence1199(p,'243'));
 const game={displayContext:'GAME',playingClub:null,nationalTeams:[],evidence:{snapshot:{version:'1199'}}} as unknown as NonNullable<JointTransferViews['game']>;
 assert(nativeClubAbsence1199(p,null,game));
 assert(!nativeClubAbsence1199(p,null,{...game,displayContext:'FUTSCOUT_PROJECTED'}));
 assert(!nativeClubAbsence1199(p,null,{...game,evidence:{...game.evidence!,snapshot:{version:'1200',contentHash:evidence.snapshotHash,effectiveAt:null}}}));
 })
 test('PT/EN show not-applicable only for the club and retain the national number',()=>{
 const Teams=loadCatalogModule<typeof import('../../../app/components/PlayerGameTeams')>('app/components/PlayerGameTeams.tsx',{}).default;
 const p=mapDatabasePlayer(catalogPlayer({externalId:'225645'}));p.club=null;p.gameRosterMembership='NG_FA';
 for(const locale of ['pt','en'] as const){const html=renderToStaticMarkup(createElement(Teams,{locale,player:p}));const split=html.indexOf(locale==='pt'?'<h3>Seleção</h3>':'<h3>National team</h3>');assert(split>0);assert(html.slice(0,split).includes(locale==='pt'?'Não se aplica · sem clube no elenco 1199':'Not applicable · no club in roster 1199'));assert(!html.slice(0,split).includes('<dd>10</dd>'));assert(html.slice(split).includes('<dd>10</dd>'));}
 })

 test('the known legacy snapshot only corroborates absence for the exact national membership',()=>{
 const p=nativeProfile('225645');const game={displayContext:'GAME',clubState:'FREE_AGENT',playingClub:null,nationalTeams:[{eaTeamId:'1377',name:'Uruguay'}],evidence:{snapshot:{version:evidence.legacyContext.version,contentHash:evidence.legacyContext.contentHash,effectiveAt:null}}} as unknown as NonNullable<JointTransferViews['game']>;
 assert(nativeClubAbsence1199(p,null,game));
 assert(!nativeClubAbsence1199(p,null,{...game,nationalTeams:[{eaTeamId:'111592',name:'NG - FA'}]}));
 assert(!nativeClubAbsence1199(p,null,{...game,evidence:{...game.evidence!,snapshot:{...game.evidence!.snapshot!,version:'1200'}}}));
 assert(!nativeClubAbsence1199(p,null,{...game,evidence:{...game.evidence!,snapshot:{...game.evidence!.snapshot!,contentHash:'0'.repeat(64)}}}));
 })
