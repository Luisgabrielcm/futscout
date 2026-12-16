import test from'node:test'
import assert from'node:assert/strict'
import {createElement}from'react'
import{renderToStaticMarkup}from'react-dom/server'
import data from'../../../lib/nativeRunStyles1199.json'
import{nativeRunStyle1199}from'../../../lib/nativeRunStyles1199'
import{nativeProfile}from'../../../lib/nativeFc27Profile.server'
import Quick from'../../../app/components/PlayerQuickProfile'
import type{Player}from'../../../types/player'

test('native membership is unique, identity-bound and restricted to released priority identities',()=>{
 assert.equal(data.players.length,128);assert.equal(data.players.filter(r=>r[2]!==null).length,125);assert.equal(new Set(data.players.map(r=>r[0])).size,128)
 for(const row of data.players){const p=nativeProfile(String(row[0]));assert(p);assert.equal(row[1],p.dateOfBirth.slice(0,10));assert(nativeRunStyle1199(p,'en'));assert.equal(nativeRunStyle1199({...p,dateOfBirth:'1900-01-01'},'en'),null)}
 assert.equal(nativeRunStyle1199(nativeProfile('176676'),'en'),null)
})
test('specific native list assignments are preserved rather than inferred from names or bodies',()=>{
 assert.equal(nativeRunStyle1199(nativeProfile('241486'),'en')?.style?.nativeName,'T-Rex')
 assert.equal(nativeRunStyle1199(nativeProfile('205452'),'en')?.style?.key,'PlayersWithDartingStrikerRunStyle')
 assert.equal(nativeRunStyle1199(nativeProfile('200145'),'en')?.style?.nativeName,'The General')
 assert.equal(nativeRunStyle1199(nativeProfile('228618'),'pt')?.style?.label,'Costas arqueadas')
})
test('cadence does not invent a named style for Mbappe, Haaland or Theo Hernandez',()=>{
 for(const id of ['239085','231747']){const r=nativeRunStyle1199(nativeProfile(id),'en');assert.equal(r?.style,null);assert.equal(r?.cadence?.scale,.9)}
 const theo=nativeRunStyle1199(nativeProfile('232656'),'en');assert.equal(theo?.style,null);assert.equal(theo?.cadence?.scale,1.1)
})
test('unlisted and absent profiles remain unknown, never Default or confirmed absence',()=>{
 assert.equal(nativeRunStyle1199(null,'pt'),null);assert.equal(nativeRunStyle1199(nativeProfile('192119'),'en'),null)
 for(const id of ['192119','252371']){const p=nativeProfile(id);if(data.players.some(r=>r[0]===id))continue;const html=renderToStaticMarkup(createElement(Quick,{locale:'en',player:{name:id,transferContext:'GAME',nativeGameProfile:p}as Player}));assert(html.includes('Unconfirmed'));assert(!html.includes('Default'))}
})
test('PT and EN expose list membership with its limitation, without adding it to Real',()=>{
 for(const locale of ['pt','en']as const){const p={name:'Ferland Mendy',transferContext:'GAME',nativeGameProfile:nativeProfile('228618')}as Player;const html=renderToStaticMarkup(createElement(Quick,{locale,player:p}));assert(html.includes(locale==='pt'?'Corrida · lista nativa':'Run style · native list'));assert(html.includes(locale==='pt'?'Costas arqueadas':'Arched Back'));assert(html.includes(locale==='pt'?'seleção final e precedência do motor não confirmadas':'final engine selection and precedence are unconfirmed'));const real=renderToStaticMarkup(createElement(Quick,{locale,player:{...p,transferContext:'REAL'}}));assert(!real.includes('Arched Back'));assert(!real.includes('lista nativa'));assert(!real.includes('native list'))}
})
test('cadence is presented as native configuration scale and uses locale formatting',()=>{
 for(const locale of ['pt','en']as const){const html=renderToStaticMarkup(createElement(Quick,{locale,player:{name:'Kylian',transferContext:'GAME',nativeGameProfile:nativeProfile('231747')}as Player}));assert(html.includes(locale==='pt'?'0,9×':'0.9×'));assert(html.includes(locale==='pt'?'Não confirmado':'Unconfirmed'))}
})
test('provenance retains original XML hash, 23 list keys and unknown effective selection',()=>{
 assert.equal(Object.keys(data.styles).length,23);assert.equal(data.source.sha256,'7e190b163a979b42cc20911e2b0625fd51761fe6c07ebd37e1733c088398879a');assert.equal(data.source.gameSquadVersion,null);assert.equal(data.source.effectiveSelectionConfirmed,false);for(const r of data.players){if(r[2])assert(r[2]in data.styles)}
})
