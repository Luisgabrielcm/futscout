import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {bodyType1199} from '../../../lib/bodyTypes1199'
import bodies from '../../../lib/bodyTypes1199.json'
import {gameLeagueAlternative, catalogLeagueAlternative} from '../../../lib/gameLeagueAlternatives'
import logos from '../../../lib/gameLeagueAlternatives.json'
import {nativeProfile} from '../../../lib/nativeFc27Profile.server'
import Quick from '../../../app/components/PlayerQuickProfile'
import type {Player} from '../../../types/player'
test('all body rows bind uniquely to the validated native identity; code7 is corroborated and unmapped codes abstain',()=>{
 assert.equal(bodies.players.length,19252);assert.equal(new Set(bodies.players.map(x=>x[0])).size,19252)
 for(const row of bodies.players){const p=nativeProfile(String(row[0]));assert(p);assert.equal(bodyType1199(p,'en')?.code,Number(row[2]));assert.equal(bodyType1199({...p,dateOfBirth:'1900-01-01'},'en'),null)}
 assert.equal(bodyType1199(nativeProfile('241852'),'pt')?.code,7)
 assert.equal(bodyType1199(nativeProfile('231747'),'pt')?.label,'Personalizado')
 assert.equal(bodyType1199(nativeProfile('239015'),'pt')?.provenance,'EXTERNAL_PROVISIONAL')
})
test('Game shows interpreted body with provenance in PT/EN; Real preserves its existing fields',()=>{
 const p={name:'Jude Bellingham',transferContext:'GAME',nativeGameProfile:nativeProfile('252371')} as Player
 for(const locale of ['pt','en'] as const){const game=renderToStaticMarkup(createElement(Quick,{locale,player:p}));assert(game.includes(locale==='pt'?'Tipo físico':'Body type'));assert(!game.includes('dicionário')&&!game.includes('dictionary'));const real=renderToStaticMarkup(createElement(Quick,{locale,player:{...p,transferContext:'REAL'}}));assert(!real.includes(locale==='pt'?'Tipo físico':'Body type'));assert(!real.includes('1199'))}
})
test('league alternatives use exact IDs and never replace existing or different competition references',()=>{
 assert.equal(logos.length,11)
 assert.equal(catalogLeagueAlternative("1d38344f-6be3-4e93-81c1-074ea2d90738")?.country,"Bolivia");assert.equal(catalogLeagueAlternative("1d38344f-6be3-4e93-81c1-074ea2d90738",true),undefined);assert.equal(catalogLeagueAlternative("3f3a4324-450b-4bc6-9732-b1692e1ca9b8"),undefined);assert.equal(catalogLeagueAlternative(null),undefined)
 for(const row of logos){assert.equal(gameLeagueAlternative(row.leagueId)?.src,row.src);assert.equal(gameLeagueAlternative(row.leagueId,true),undefined);const bytes=fs.readFileSync('public'+row.src);assert.equal(bytes.subarray(1,4).toString(),'PNG')}
 assert.equal(gameLeagueAlternative('1003'),undefined);assert.equal(gameLeagueAlternative('76'),undefined);assert.equal(gameLeagueAlternative('Liga MX'),undefined);assert.equal(gameLeagueAlternative(null),undefined)
})
test('protected native profile input stays byte identical',()=>{
 assert.equal(createHash('sha256').update(fs.readFileSync('private/native-profile/1199.json')).digest('hex'),'3e554708ba217c8d7c06a695e3f0795f75baf2b2a6eda66ba78a266c98836015')
})

 test('custom bodies are approved per identity, never by propagating a shared code',()=>{
 for(const id of ['237386','232284','231478','231447','241096','241084','228702'])assert.equal(bodyType1199(nativeProfile(id),'en')?.label,'Unique');
 for(const id of ['243686','232278','261390'])assert.equal(bodyType1199(nativeProfile(id),'en')?.provenance,'EXTERNAL_PROVISIONAL');
 })

 test('new custom mappings are individually corroborated and preserve held shared-code identities',()=>{
 const added=["202126","231443","212198","230621","200389","203376","212831","239053","209331","192985","211110","194765","212218","20801","240130","237692","188545","231281","200145","193080","242444","210514","213345","229237","215914","206113","234396","210257","209499","206517","235790","201024","192448","231677","235243","208722","232656","183898","200104","209658","220814","226110","192505","216267","242434","220793","167495","232363","221479","235805","228618","230666","181291","225100","222492","200458","188567","229880","199434","234906","176580","188350","237043","253004","220440","227928","257075","252794","193301","177413","227927","193348","167948","188377","238067","212188","213956","184941","193105","221363","208830","198219","256781","239138","234875","230613","235526","233047","228614","235172","232381","183394","257190","234457","228682","232626"];
 for(const id of added) assert.equal(bodyType1199(nativeProfile(id),'en')?.label,'Unique');
 for(const id of ['237383','239778','243686','261390'])assert.equal(bodyType1199(nativeProfile(id),'en')?.provenance,'EXTERNAL_PROVISIONAL');
 })

 test('five final body approvals preserve original identity and abstain on six unresolved cases',()=>{
 for(const id of ['204963','198176','238616','201153','240833']){const p=nativeProfile(id);assert.equal(bodyType1199(p,'en')?.label,'Unique');assert.equal(bodyType1199({...p!,dateOfBirth:'1900-01-01'},'en'),null);}
 for(const id of ['237383','243686','239778','232278','239015','261390'])assert.equal(bodyType1199(nativeProfile(id),'en')?.provenance,'EXTERNAL_PROVISIONAL');
 })

test('Doucoure native code369 is corroborated per identity without propagating historical codes',()=>{const p=nativeProfile('208135');assert.equal(bodyType1199(p,'en')?.label,'Unique');assert.equal(bodyType1199(p,'pt')?.code,369);assert.equal(bodyType1199({...p!,dateOfBirth:'1993-01-02'},'en'),null);for(const id of ['239015','261390'])assert.equal(bodyType1199(nativeProfile(id),'en')?.provenance,'EXTERNAL_PROVISIONAL');})
