import assert from 'node:assert/strict'
import test from 'node:test'
import {globalSearchTarget,planGlobalSearch,resolvePlayerSearch,matchesPlayerSearch,searchEntityMatches,resolveEntityMatches,searchRelevance} from '../../../lib/globalSearch'
import {nationalitySearchEntries,nationalitySearchAliases,nationalityFilterAliases} from '../../../lib/nationalitySearch'
import labels from '../../../lib/fc27NationalityLabels.json'
import {parsePlayerCatalogParams,playerCatalogQuery} from '../../../lib/playerCatalogParams'
import {searchNameSql,exactSearchSql} from '../../../lib/searchSql'
import {Prisma} from '../../../app/generated/prisma/client'
const entities={clubs:[{id:'b',name:'FC Bayern München',aliases:['Bayern Munich']},{id:'m',name:'Manchester United'},{id:'n',name:'Newcastle United'},{id:'r',name:'Real Madrid'}],leagues:[{slug:'premier-league',name:'Premier League'}]}
const excluded=new Set(['International','Created Players Country','Free Agents Country','International Women','CONMEBOL','AFC'])
test('exact native league identity takes precedence over historical duplicates and partial labels',()=>{
 const leagues=[{slug:'premier-league',name:'Premier League',discoverable:true},{slug:'historical-duplicate',name:'Premier League',discoverable:false},{slug:'russian',name:'Russian Premier League',discoverable:false}]
 assert.equal(resolvePlayerSearch({search:'Jogadores argentinos da Premier League'},{clubs:[],leagues}).league,'premier-league')
 assert.equal(resolveEntityMatches(leagues,'Premier').length,3)
 assert.equal(resolveEntityMatches(leagues,'Russian Premier League')[0].slug,'russian')
 const clubs=[{id:'senior',name:'Manchester United',discoverable:true},{id:'youth',name:'Manchester United U21',discoverable:false}]
 assert.deepEqual(resolveEntityMatches(clubs,'Manchester United').map(row=>row.id),['senior'])
 assert.equal(resolveEntityMatches(clubs,'United').length,2)
})
test('Son is a player query, not a character-prefix club query; explicit club requests still work',()=>{
 const clubs=[{id:'s',name:'Sønderjyske'},{id:'g',name:'SG Sonnenhof Großaspach'}],source={clubs,leagues:[]}
 assert.equal(globalSearchTarget('Son',source).area,'jogadores')
 assert.equal(resolvePlayerSearch({search:'Son'},source).search,'Son')
 assert.equal(resolvePlayerSearch({search:'Son'},source).clubSearch,undefined)
 assert.equal(resolvePlayerSearch({search:'Jogadores do Son'},source).clubSearch,'son')
 assert.equal(searchEntityMatches(clubs,'Son').length,2)
})
test('position abbreviations do not consume parts of a player full name',()=>{
 for(const query of ['José Sá','Jose Sa','jogador José Sá','Jose Sa under € 10M']){
  const result=resolvePlayerSearch({search:query})
  assert.equal(result.position,undefined)
  assert.ok(result.search)
 }
 assert.equal(matchesPlayerSearch({name:'José Sá',position:'GOL'},'Jose Sa'),true)
 assert.equal(planGlobalSearch('SA').filters.position,'SA')
 assert.equal(planGlobalSearch('ST French').filters.position,'ATA')
 assert.equal(planGlobalSearch('GK alemães').filters.position,'GOL')
})
test('a complete surname outranks mere name prefixes',()=>{
 assert.ok(searchRelevance('Heung Min Son','Son')>searchRelevance('Sonny Smith','Son'))
 assert.ok(searchRelevance('José Sá','Sa')>searchRelevance('Saka','Sa'))
 assert.ok(searchRelevance('Kylian Mbappé','Mbappe')>searchRelevance('Mbappenio','Mbappe'))
 assert.ok(searchRelevance('José Sá','José Sá')>searchRelevance('José Sá Junior','José Sá'))
})
test('discretionary hyphenation never creates a new surname token',()=>{
 assert.equal(searchRelevance('Dagur Dan Þór\u00adhalls\u00adson','Son'),0)
 assert.equal(searchRelevance('Jason Daði Svanþórs\u00adson','Son'),0)
 assert.equal(searchRelevance('Heung Min Son','Son'),3)
 assert.equal(searchRelevance('Þór\u00adhalls\u00adson','Þórhallsson'),4)
})
test('all native countries have a read-only lexical entry; synthetic countries do not',()=>{
 const expected=Object.values(labels).filter(value=>!excluded.has(value))
 assert.equal(expected.length,212)
 assert.deepEqual([...nationalitySearchEntries.map(row=>row.country)].sort(),[...expected].sort())
})
for(const row of nationalitySearchEntries){test(row.country+': country, PT/EN demonyms and all inflections resolve to its identity',()=>{
 for(const alias of row.aliases.filter(value=>value.length>=3)){
  assert.ok(nationalitySearchAliases(alias.toUpperCase()).includes(row.country),alias)
  const result=resolvePlayerSearch({search:'players '+alias})
  assert.ok(result.nationality,alias)
  assert.ok(nationalitySearchAliases(result.nationality!).includes(row.country),alias)
 }
})}
for(const word of ['francês','frances','franceses','francesa','francesas','França','French','France'])test(word+' never matches Francesco',()=>{
 assert.equal(resolvePlayerSearch({search:word}).nationality,'France')
 assert.equal(matchesPlayerSearch({name:'Francesco Acerbi',nationality:'Italy'},word),false)
 assert.equal(matchesPlayerSearch({name:'Kylian Mbappé',nationality:'France'},word),true)
})
for(const [query,expected]of [
 ['Atacantes franceses',{positions:'ATA,SA,PE,PD',nationality:'France'}],
 ['Goleiros alemães',{position:'GOL',nationality:'Germany'}],
 ['Laterais brasileiros',{positions:'LD,LE',nationality:'Brazil'}],
 ['Jogadores do Real Madrid',{clubSearch:'real madrid'}],
 ['Jogadores argentinos da Premier League',{nationality:'Argentina',league:'premier-league'}],
 ['Agentes livres espanhóis',{clubState:'FREE_AGENT',nationality:'Spain'}],
 ['Jovens brasileiros',{maxAge:23,nationality:'Brazil'}],
 ['Zagueiros do Bayern',{position:'ZAG',clubSearch:'bayern'}],
 ['Volantes com potencial acima de 85',{position:'VOL',minPotential:86}],
 ['Atacantes por até € 10M',{positions:'ATA,SA,PE,PD',maxValue:10000000}],
 ['German goalkeepers',{position:'GOL',nationality:'Germany'}],
 ['forwards under € 1.5M',{positions:'ATA,SA,PE,PD',maxValue:1499999}],
 ]as const)test(query+' yields reusable structured filters',()=>{
 const result=resolvePlayerSearch({search:query},entities)
 for(const [key,value]of Object.entries(expected))assert.equal(result[key as keyof typeof result],value)
 assert.equal(result.search,undefined)
 assert.deepEqual(resolvePlayerSearch(result,entities),result)
})
test('bare club/league intent and literal player names remain distinct',()=>{
 for(const query of ['United','Bayern','Manchester','Bayern Munich'])assert.equal(globalSearchTarget(query,entities).area,'clubes')
 assert.equal(globalSearchTarget('Premier League',entities).area,'ligas')
 assert.equal(globalSearchTarget('players from Bayern',entities).area,'jogadores')
 for(const name of ['Will French','Francesco','João Félix','Son Heung-min'])assert.equal(planGlobalSearch(name).remainder,name)
 assert.equal(resolvePlayerSearch({search:'"Bayern"'},entities).search,'Bayern')
 assert.equal(resolvePlayerSearch({search:'"Bayern"'},entities).searchKind,'name')
 assert.equal(searchEntityMatches(entities.clubs,'stern').length,0)
 assert.equal(searchEntityMatches(entities.clubs,'United').length,2)
})
test('derived filters preserve context, existing sort and unrelated selections through canonical URL',()=>{
 const input={search:'atacantes franceses',membershipContext:'REAL' as const,sort:'age-asc' as const,fcIq:10,page:3,position:'GOL' as const,clubState:'FREE_AGENT' as const}
 const resolved=resolvePlayerSearch(input,entities)
 assert.equal(resolved.position,undefined)
 assert.equal(resolved.positions,'ATA,SA,PE,PD')
 assert.equal(resolved.membershipContext,'REAL');assert.equal(resolved.sort,'age-asc');assert.equal(resolved.fcIq,10);assert.equal(resolved.clubState,'FREE_AGENT')
 const parsed=parsePlayerCatalogParams(resolved),roundtrip=parsePlayerCatalogParams(Object.fromEntries(new URLSearchParams(playerCatalogQuery(parsed))))
 assert.deepEqual(roundtrip,parsed)
})
test('secondary positions count; citizenship never comes from defended national side or club',()=>{
 assert.equal(matchesPlayerSearch({name:'X',nationality:'France',position:'MC',secondaryPositions:['ATA']},'atacantes franceses'),true)
 assert.equal(matchesPlayerSearch({name:'X',nationality:'Italy',secondaryNationalities:['France']},'frances'),true)
 assert.equal(matchesPlayerSearch({name:'France',nationality:'Italy'},'frances'),false)
 assert.ok(nationalitySearchAliases('Congo').includes('Congo DR'))
 assert.ok(!nationalitySearchAliases('Congo DR').includes('Congo'))
 assert.ok(!nationalityFilterAliases('Congo').includes('Congo DR'))
 assert.ok(nationalityFilterAliases(resolvePlayerSearch({search:'Congo'}).nationality!).includes('Congo DR'))
})
test('SQL binds names and uses word prefixes, never raw identifiers or LIKE wildcards',()=>{
 const field=Prisma.sql`p.name`
 const query=searchNameSql(field,"João %_' OR 1=1 --")
 assert.ok(!query.text.includes('OR 1=1'))
 assert.ok(query.values.includes('% joao%'));assert.ok(query.text.includes(' AND '))
 assert.equal(searchNameSql(field,'%_').text,'FALSE')
 assert.ok(exactSearchSql(field,'Kylian Mbappé').values.includes('kylian mbappe'))
 assert.equal(resolvePlayerSearch({search:'%_'}).search,'%_')
})
