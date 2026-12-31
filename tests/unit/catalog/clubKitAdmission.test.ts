import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {deflateSync} from 'node:zlib'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'
import {validateClubHistorySupplement,clubHistorySupplementReader,type ClubHistorySupplement,type AdmittedDiagram} from '../../../lib/clubHistoryAdmission'

const crc=(b:Buffer)=>{let n=0xffffffff;for(const x of b){n^=x;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)}return(n^0xffffffff)>>>0}
function png(w:number,h:number){const chunk=(kind:string,data:Buffer)=>{const name=Buffer.from(kind),size=Buffer.alloc(4),sum=Buffer.alloc(4);size.writeUInt32BE(data.length);sum.writeUInt32BE(crc(Buffer.concat([name,data])));return Buffer.concat([size,name,data,sum])};const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.alloc((w*4+1)*h))),chunk('IEND',Buffer.alloc(0))])}
function seal(a:Omit<ClubHistorySupplement,'digest'>){return {...a,digest:competitionHash(a)}}
function fixture(){
 const geometry=[[0,0,31,59],[31,0,38,59],[69,0,31,59],[0,59,100,36],[0,95,100,40]]
 const diagram:AdmittedDiagram={edition:'2026–27',country:'England',source:1,licence:'CC BY-SA 4.0',parts:geometry.map(([x,y,width,height],i)=>{const b=png(width,height);return{x,y,width,height,color:'#ABCDEF',dataUri:'data:image/png;base64,'+b.toString('base64'),blobHash:createHash('sha256').update(b).digest('hex'),attribution:i}}),
  attributions:geometry.map((_,i)=>({file:'File:Kit_synthetic_'+i+'.png',author:'Synthetic artist',licence:'CC BY-SA 4.0',licenceUrl:'https://creativecommons.org/licenses/by-sa/4.0/',url:'https://commons.wikimedia.org/wiki/File:Kit_synthetic_'+i+'.png',metadataHash:'b'.repeat(64),metadataUrl:'https://commons.wikimedia.org/w/api.php?action=query'}))}
 return seal({version:1,kind:'ADMITTED_CLUB_HISTORY_SUPPLEMENT',publicEaIds:['9001'],
  policies:[{url:'https://en.wikipedia.org/wiki/Synthetic_club',kind:'ENCYCLOPEDIA',uses:['IDENTITY'],reuse:'CC_BY_SA_FACTS',credit:'Synthetic contributors',licenceUrl:'https://creativecommons.org/licenses/by-sa/4.0/'},{url:'https://commons.wikimedia.org/wiki/2026_Synthetic_kits',kind:'COMMONS',uses:['DIAGRAM'],reuse:'LICENSED_DIAGRAM_COMPONENT',credit:'Synthetic artists'}],
  sources:[{url:'https://en.wikipedia.org/wiki/Synthetic_club',sha256:'a'.repeat(64),fetchedAt:'2026-12-31T00:00:00Z',policy:0},{url:'https://commons.wikimedia.org/wiki/2026_Synthetic_kits',sha256:'c'.repeat(64),fetchedAt:'2026-12-31T00:00:00Z',policy:1}],
  clubs:[{eaClubId:'9001',name:'Synthetic Club',country:'England',providerTeamId:null,catalogue:{id:'one',slug:'one',apiFootballId:null,leagueId:'game'},identitySources:[0],titles:[],diagram}]})
}
function reseal(a:ClubHistorySupplement){const{digest:_,...body}=a;void _;return seal(body)}
test('only complete, licensed diagrams reach the public DTO, without research metadata',()=>{
 const a=fixture(),read=clubHistorySupplementReader(a,a.publicEaIds,a.digest),facts=read({...a.clubs[0].catalogue,externalId:'9001'},null)!.facts
 assert.equal(facts.diagram?.parts.length,5);assert.equal(facts.diagram?.edition,'2026–27')
 assert.doesNotMatch(JSON.stringify(facts),/metadataHash|metadataUrl|blobHash|sha256|identitySources|attributions/)
})
test('changed colours, geometry, PNG bytes, country and missing rights fail individually',()=>{
 const mutations=[(k:AdmittedDiagram)=>{k.parts[0].color='unknown'},(k:AdmittedDiagram)=>{k.parts[1].x=32},(k:AdmittedDiagram)=>{k.parts[0].blobHash='f'.repeat(64)},(k:AdmittedDiagram)=>{k.attributions=[]},(k:AdmittedDiagram)=>{k.country='Brazil'},(k:AdmittedDiagram)=>{k.licence='CC0'}]
 for(const mutate of mutations){const a=fixture();mutate(a.clubs[0].diagram!);const b=reseal(a);assert.throws(()=>validateClubHistorySupplement(b,b.publicEaIds,b.digest),/HISTORY_DIAGRAM_/)}
})
test('a photographic source policy or unreviewed image host never becomes an authorised diagram',()=>{
 const a=fixture();a.clubs[0].diagram!.attributions[0].url='https://example.com/photo.png';const b=reseal(a)
 assert.throws(()=>validateClubHistorySupplement(b,b.publicEaIds,b.digest),/RIGHTS_UNPROVED/)
 const c=fixture();c.policies[1].kind='NEWS';c.policies[1].reuse='ACKNOWLEDGED_FACTS';const d=reseal(c)
 assert.throws(()=>validateClubHistorySupplement(d,d.publicEaIds,d.digest),/PHOTOGRAPH_NOT_AUTHORISED/)
})
