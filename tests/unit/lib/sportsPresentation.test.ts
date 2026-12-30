import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stadiumMapsUrl} from '../../../lib/stadiumMaps'
import {matchOutcome,fixtureStatus} from '../../../lib/matchPresentation'
import {readFixtureSnapshot,type FixtureRow} from '../../../lib/clubCompetitionSnapshot'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

test('Maps requires authenticated Real venue identity and encodes the complete location',()=>{
  const venue={verified:true,name:'Stade A & B',city:'Saint-Étienne',country:'France'}
  const url=new URL(stadiumMapsUrl(venue)!)
  assert.equal(url.origin,'https://www.google.com');assert.equal(url.searchParams.get('query'),'Stade A & B, Saint-Étienne, France')
  assert.equal(url.searchParams.get('api'),'1')
  assert.equal(stadiumMapsUrl({...venue,verified:false}),null)
  assert.equal(stadiumMapsUrl({...venue,city:null}),null)
  assert.equal(stadiumMapsUrl(null),null)
})
test('verified Place ID precedes coordinates, which precede a full name/city/country',()=>{
  const venue={verified:true,name:'Shared stadium',coordinates:{latitude:45.1,longitude:9.2}}
  const place=new URL(stadiumMapsUrl({...venue,placeId:'ChIJ_verified_123'})!)
  assert.equal(place.searchParams.get('query_place_id'),'ChIJ_verified_123')
  assert.equal(new URL(stadiumMapsUrl(venue)!).searchParams.get('query'),'45.1,9.2')
  assert.equal(stadiumMapsUrl({...venue,coordinates:{latitude:91,longitude:0}}),null)
})
const match:FixtureRow={id:1,date:'2026-12-01T12:00:00Z',homeId:1,awayId:2,home:'A',away:'B',homeGoals:2,awayGoals:1,status:'FT',round:null,isHome:true,opponent:'B'}
test('outcomes use the viewed identity, not home/away assumptions',()=>{
  assert.equal(matchOutcome(match,1),'win');assert.equal(matchOutcome(match,2),'loss')
  assert.equal(matchOutcome({...match,awayGoals:2},1),'draw')
  assert.equal(matchOutcome(match,3),null)
  for(const status of ['PST','ABD','CANC','NS'])assert.equal(matchOutcome({...match,status},1),null)
})
test('penalties never guess a draw or winner; extra time and explicit shootouts remain distinct',()=>{
  assert.equal(matchOutcome({...match,status:'PEN'},1),null)
  assert.equal(matchOutcome({...match,status:'PEN',penaltyHome:3,penaltyAway:4},1),'loss')
  assert.equal(matchOutcome({...match,status:'AET'},1),'win')
  assert.equal(fixtureStatus('PST','pt'),'Adiada');assert.equal(fixtureStatus('PEN','en'),'Penalties')
})
test('fixture reader preserves verified shootout scores without requiring absent penalty data',()=>{
  const raw={fixture:{id:1,date:match.date,status:{short:'PEN'}},league:{id:10,season:2026},teams:{home:{id:1,name:'A'},away:{id:2,name:'B'}},goals:{home:1,away:1},score:{penalty:{home:4,away:3}}}
  assert.equal(readFixtureSnapshot([raw],10,2026,1)?.[0].penaltyHome,4)
  assert.equal(readFixtureSnapshot([{...raw,score:{}}],10,2026,1)?.[0].penaltyHome,undefined)
})
for(const locale of ['pt','en'] as const)test(`${locale}: stadium link is external, labelled and absent when identity is unknown`,()=>{
  const {default:Stadium}=loadCatalogModule<typeof import('../../../app/components/StadiumLink')>('app/components/StadiumLink.tsx',{})
  const html=renderToStaticMarkup(createElement(Stadium,{locale,name:'Verified venue',href:stadiumMapsUrl({verified:true,name:'Verified venue',city:'City',country:'Country'})}))
  assert.match(html,/target="_blank"/);assert.match(html,/noopener noreferrer/)
  assert.match(html,locale==='pt'?/Ver no Google Maps/:/View on Google Maps/)
  assert.equal(renderToStaticMarkup(createElement(Stadium,{locale,name:'Unknown venue'})),'Unknown venue')
})
