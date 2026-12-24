import fs from "node:fs"
import path from "node:path"
import assert from "node:assert/strict"

const [inputFile, output, previousFile] = process.argv.slice(2)
assert(inputFile && output, "Uso: node scripts/auditFc27Licensing.mjs <insumos.json> <destino> [auditoria-anterior.json]")
const load = file => JSON.parse(fs.readFileSync(file, "utf8"))
const { snapshot, tables, evidence, catalogue } = load(inputFile)
const previous = previousFile ? load(previousFile) : null
assert(snapshot.edition === "FC27" && /^\d+$/.test(snapshot.build))
assert(/^[a-f0-9]{64}$/.test(snapshot.pc64Sha256), "SNAPSHOT_HASH")
fs.mkdirSync(output, { recursive: true })

const ea = "https://www.ea.com/pt-br/games/ea-sports-fc/news/fc-27-authenticity"
const modes = "https://www.ea.com/games/ea-sports-fc/fc-27/news/which-fc27-mode-is-right-for-you"
const career = "https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-career-mode-deep-dive"
const realBrazil = "https://antihype.com.br/c/games/jogadores-brasileirao-ea-fc-27-modo-carreira/"
const brazil = "https://contilnetnoticias.com.br/lite/esports/ea-fc-27-como-jogar-times-brasileiros-no-modo-carreira/"
const islException = "https://www.ndtvprofit.com/sports/isl-in-ea-sports-fc-27-new-four-year-deal-signed-east-bengal-to-miss-official-licensing-12066355/amp/1"
const lazioLicense = "https://prod.sslazio.it/it/news/comunicati/la-s-s-lazio-torna-in-ea-sports-fc-tm"
const lazioRatings = "https://www.ea.com/games/ea-sports-fc/ratings/teams-ratings/ss-lazio/115841"
const operationalGroups = new Set([111,382,383,2000,2028,2092,2240,2255,2260,2261,2262,2263])
const operationalTeams = new Set([132727,132728,132729,132730,132888])
const genericNames = new Map([
  [131681,"Milano FC"], [131682,"Lombardia FC"], [115841,"Latium"],
  [115845,"Bergamo Calcio"], [132681,"United Tigers SC"],
])
const genericsBrazil = new Set([383,567,568,569,598,1035,1041,1043,1053,1629,111975,112472])
const realBrazilIds = new Set([517,1598])
const publicBrazil = new Set([...genericsBrazil,...realBrazilIds])
const explicitRealElencos = new Set([341,350,2221])
const explicitUniforms = new Set([13,14,60,61,39,341,350,351,2221])
const leagueDocs = new Set([1,4,10,13,14,16,19,20,31,39,41,50,53,56,60,61,65,66,68,80,83,189,308,330,341,350,351,353,1003,1014,2012,2076,2149,2215,2216,2218,2221,2222])
const realLogoByListing = new Set([13,14,19,39,53,60,61,341,1003,1014,2215,2216,2218,2221,2222])
const identityOverrides = new Map([
  [14,"efl-championship"], [20,"bundesliga-2"], [60,"efl-league-one"],
  [1003,"libertadores"], [1014,"sudamericana"],
])
const normalize = value => String(value??"").normalize("NFKD").replace(/\p{Mark}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()
const group = (rows, key) => Map.groupBy(rows,key)
const byTeam = group(tables.teamLeagues,row=>row.teamId)
const kits = group(tables.kits,row=>row.teamId)
const byLeague = new Map(tables.leagues.map(row=>[row.id,row]))
const byClubEA = new Map(catalogue.clubs.filter(row=>/^\d+$/.test(row.externalId??"")).map(row=>[+row.externalId,row]))
const catalogueLeagues = new Map(catalogue.leagues.map(row=>[row.id,row]))
const rowsByLeagueId = group(tables.teamLeagues,row=>row.leagueId)
const liveGame = new Set(evidence.activeGameClubIds)
const recovered = new Set([...evidence.gameCrests,...evidence.gameShared.filter(row=>row.kind==="club").map(row=>row.entityId)])
const fixtureTeams = new Set(tables.matches.flatMap(row=>[row.home,row.away]))
const fixtureComp = new Set(tables.matches.map(row=>row.id))
const knownComp = new Map(tables.competition.map(row=>[row.id,row]))
const domestic = row => row && !operationalGroups.has(row.id) && !row.international && ![76,2226,1003,1014].includes(row.id)
assert.equal(new Set(tables.teams.map(x=>x.id)).size,tables.teams.length)
assert.equal(new Set(tables.leagues.map(x=>x.id)).size,tables.leagues.length)

const teams = tables.teams.map(team => {
 const groupIds=(byTeam.get(team.id)??[]).map(row=>row.leagueId)
 const primary=byLeague.get(groupIds[0])
 const men=primary?.gender!==1 && team.gender!==1
 const type=primary?.international ? "SELEÇÃO" : team.id===111596 || groupIds.includes(2255)&&!operationalTeams.has(team.id) ? "EQUIPE ESPECIAL" :
   operationalTeams.has(team.id)||!primary||operationalGroups.has(primary.id) ? "IMPLEMENTAÇÃO INTERNA" : "CLUBE"
 const legacy=(evidence.legacyById[team.id]??[]).filter(row=>row.visible)
 const review=evidence.crestReview[team.id]
 const confirmedLegacy=evidence.confirmedLegacyQueue?.[team.id]
 const exactLegacy=confirmedLegacy?.build===snapshot.build&&confirmedLegacy.teamId===team.id&&
   /^[a-f0-9]{64}$/.test(confirmedLegacy.ddsSha256)&&/^[a-f0-9]{64}$/.test(confirmedLegacy.pngSha256)
 const theClub=byClubEA.get(team.id)
 const publicVisual=theClub?evidence.cataloguePublic[theClub.id]:undefined
 const current=evidence.ratingsCrests[team.id]
 const ratedIds=new Set(evidence.ratings[team.id]??[])
 const ids=tables.rosters[team.id]??[]
 const ratingsMatches=ids.filter(id=>ratedIds.has(id)).length
 const observed=new Set(tables.careerRosters[team.id]??[])
 const careerMatches=ids.filter(id=>observed.has(id)).length
 const generic=genericNames.has(team.id)&&normalize(genericNames.get(team.id))===normalize(team.name)
 const lazioIdentity=team.id===115841&&normalize(team.name)==="lazio"&&normalize(current)==="ss lazio"
 const named=current&&(normalize(current)===normalize(team.name)||lazioIdentity)
 const knownBrazil=publicBrazil.has(team.id)
 const countries=groupIds.map(id=>byLeague.get(id)?.name??String(id)).join(" | ")
 const documentedClub=knownBrazil || (type==="CLUBE"&&leagueDocs.has(primary?.id))
 const confirmed=type==="CLUBE"&&(documentedClub||domestic(primary)||[76,2226,1003,1014].includes(primary?.id)||Boolean(named))
 const evidenceLinks=[modes]
 if(documentedClub)evidenceLinks.push(ea)
 if(knownBrazil)evidenceLinks.push(genericsBrazil.has(team.id)?brazil:realBrazil)
 if(team.id===132681)evidenceLinks.push(islException)
 if(lazioIdentity)evidenceLinks.push(lazioLicense,lazioRatings)
 if(primary?.id===341)evidenceLinks.push(career)
 const clubType=type!=="CLUBE" ? "FORA DA FILA DE CLUBES" : !confirmed ? "USO NESTA EDIÇÃO NÃO CONFIRMADO" :
   generic ? "IDENTIDADE GENÉRICA DO JOGO" : genericsBrazil.has(team.id) ? "IDENTIDADE VISUAL COM ELENCO FICTÍCIO" :
   realBrazilIds.has(team.id)||explicitRealElencos.has(primary.id) ? "IDENTIDADE E ELENCO DOCUMENTADOS" :
   lazioIdentity ? "RETORNO DA LICENÇA OFICIAL DOCUMENTADO" : "LICENÇA POR ELEMENTO"
 const crest=exactLegacy ? confirmedLegacy.kind :
   generic ? (legacy.length ? "GENÉRICO EA — CANDIDATO LEGACY" : "REPRESENTAÇÃO GENÉRICA EA — ARTE NÃO VALIDADA") :
   knownBrazil||lazioIdentity ? "OFICIAL DO CLUBE — DOCUMENTADO" :
   review?.artType==="NATIVE_CLUB_CREST" ? "CREST LEGACY COERENTE — LICENÇA INDIVIDUAL NÃO ATESTADA" :
   named ? "CREST ASSOCIADO NO EA RATINGS — SEM ATESTE DE EDIÇÃO DA TEXTURA" :
   legacy.length ? "CANDIDATO LEGACY — REVISÃO VISUAL PENDENTE" : "NÃO DETERMINADO"
 const localKits=(kits.get(team.id)??[]).filter(k=>!k.embargo)
 const kitTypes=new Set(localKits.map(k=>k.generic))
 const uniforms=knownBrazil||explicitUniforms.has(primary?.id)&&!generic ? "AUTÊNTICOS DOCUMENTADOS" :
   kitTypes.has(0)&&kitTypes.has(1) ? "REGISTROS NATIVOS MISTOS" : kitTypes.has(1) ? "MARCADOS GENÉRICOS NA TABELA" :
   kitTypes.has(0) ? "MARCADOS NÃO GENÉRICOS — LICENÇA NÃO ATESTADA" : "NÃO DETERMINADO"
 const roster=!ids.length ? "SEM VÍNCULO DE JOGADOR NO SQUADS" :
   genericsBrazil.has(team.id)||team.id===132681 ? "FICTÍCIO DOCUMENTADO" :
   realBrazilIds.has(team.id)||explicitRealElencos.has(primary?.id) ? "REAL DOCUMENTADO" :
   ratingsMatches===ids.length ? "REAL — TODOS OS IDs CORROBORADOS NO EA RATINGS" :
   ratingsMatches>0 ? "REAL CORROBORADO EM PARTE — RESTANTE NÃO CLASSIFICADO" : "NOMINAL NATIVO — NATUREZA NÃO CONFIRMADA"
 const cm=primary?.id===341 ? "MANAGER E PLAYER CAREER CONFIRMADOS PELA EA" :
   knownBrazil ? realBrazilIds.has(team.id) ? "ATLETAS NO MERCADO; INÍCIO COMO CLUBE NÃO OBSERVADO NA FONTE" : "SEM PROVA DE SELEÇÃO INICIAL; VÍNCULO NO SAVE NÃO PROVA JOGABILIDADE" :
   careerMatches>0 ? "VÍNCULO DO ELENCO OBSERVADO EM SAVE; SELEÇÃO INICIAL NÃO ATESTADA" : "NÃO CONFIRMADO POR CLUBE"
 const other=knownBrazil ? (team.id===1598 ? "JOGO RÁPIDO — RESTO DO MUNDO" : "JOGO RÁPIDO/TORNEIOS CONMEBOL") :
   type==="CLUBE"&&confirmed ? "JOGO RÁPIDO — COBERTURA DE GRUPO EA; SEM TESTE INDIVIDUAL" : "NÃO ATESTADO POR EQUIPE"
 let queue="FORA DA FILA OBRIGATÓRIA"
 if(confirmed&&type==="CLUBE"){
   if(!men)queue="PRESENÇA AUDITADA — FUTEBOL FEMININO FORA DA FILA ATUAL"
   else if(generic)queue=recovered.has(theClub?.id) ? "ARTE ORIGINAL EA CADASTRADA" : "RESOLVER REPRESENTAÇÃO GENÉRICA EA"
   else if(publicVisual?.game==="AUTHORIZED_REFERENCE")queue="REFERÊNCIA JÁ AUTORIZADA NO FUTSCOUT"
   else if(lazioIdentity&&normalize(theClub?.name)==="latium")queue="RECONCILIAR NOME FC27 ANTES DE VINCULAR O ESCUDO EA"
   else queue="RESOLVER ESCUDO NO CONTEXTO GAME"
 }
 return { idEA:team.id, assetId:team.assetId, nomeEA:team.name,tipo:type,sexo:men?"M":"F",idsGrupos:groupIds.join(" | "),grupos:countries,
  presenca:confirmed?"CONFIRMADA NA EDIÇÃO":type==="IMPLEMENTAÇÃO INTERNA"?"REGISTRO INTERNO":"NATIVO; USO INDIVIDUAL NÃO ATESTADO",
  classificacao:clubType, carreira:cm,outrosModos:other+(ratingsMatches?" | ITENS FUT NO EA RATINGS PARA OS IDs CORROBORADOS":""),
  nome:generic?"GENÉRICO EA":named||knownBrazil?"OFICIAL CORROBORADO":"NOME NATIVO; LICENÇA NÃO ATESTADA",
  escudo:crest,logoCampeonato:realLogoByListing.has(primary?.id)?"MARCA DOCUMENTADA — TEXTURA A VALIDAR":"NÃO ATESTADO OU GRUPO SEM CAMPEONATO",
  uniformes:uniforms,elenco:roster,vinculosNativos:ids.length,idsRatings:ratingsMatches,idsSaveCareer:careerMatches,
  emFixtures:fixtureTeams.has(team.id),recursosLegacy:legacy.length,arteLocalValidada:exactLegacy?"SIM — IDENTIDADE E BYTES":"",sha256PngLocal:exactLegacy?confirmedLegacy.pngSha256:"",
  idsCatalogo:theClub?.id??"",nomeFutScout:theClub?.name??"",slugFutScout:theClub?.slug??"",ligaFutScout:theClub?catalogueLeagues.get(theClub.leagueId)?.name??"":"",
  jogadoresGameProjetados:liveGame.has(team.id),publicacaoFutScout:publicVisual?.game??"SEM REFERÊNCIA CADASTRADA",fila:queue, fontes:[...new Set(evidenceLinks)].join(" | ") }
})

const menuCompetitions=[
 {name:"UEFA Champions League",slug:"uefa-champions-league",gender:"M",cm:"CAREER REPRESENTADO EM MATERIAL OFICIAL",logo:"IDENTIDADE AUTÊNTICA EA"},
 {name:"UEFA Europa League",slug:"uefa-europa-league",gender:"M",logo:"IDENTIDADE AUTÊNTICA EA"},
 {name:"UEFA Europa Conference League",slug:"uefa-europa-conference-league",gender:"M",logo:"IDENTIDADE AUTÊNTICA EA"},
 {name:"UEFA Super Cup",slug:"uefa-super-cup",gender:"M",logo:"IDENTIDADE AUTÊNTICA EA"},
 {name:"UEFA Women’s Champions League",slug:"uefa-womens-champions-league",gender:"F",logo:"IDENTIDADE AUTÊNTICA EA"},
 {name:"CONMEBOL Recopa",slug:"recopa-sudamericana",gender:"M",logo:"VISUAL DO LOGO A VERIFICAR"},
 {name:"Carabao Cup",slug:"carabao-cup",gender:"M",logo:"VISUAL DO LOGO A VERIFICAR"},
]
const leagueFor = row => {
 const exact = catalogue.leagues.find(x=>String(x.externalId)===String(row.id))
 if(exact)return {found:exact,reason:"ID EA EXATO"}
 if(identityOverrides.has(row.id)){
  const id=identityOverrides.get(row.id)
  const found=catalogue.leagues.find(x=>x.slug===id)
  const links=rowsByLeagueId.get(row.id)??[]
  const matched=links.filter(x=>byClubEA.get(x.teamId)?.leagueId===found?.id).length
  return {found,reason:"EDIÇÃO/PAÍS E SLUG EXATO; "+matched+"/"+links.length+" CLUBES NO GRUPO ATUAL FUTSCOUT"}
 }
 if(!domestic(row))return {}
 const members=(rowsByLeagueId.get(row.id)??[]).map(x=>byClubEA.get(x.teamId)).filter(Boolean)
 const buckets=[...group(members,x=>x.leagueId)].sort((a,b)=>b[1].length-a[1].length)
 const [id,matched]=buckets[0]??[]
 if(matched?.length>=3 && matched.length/members.length>=.8 && members.length/(rowsByLeagueId.get(row.id)?.length??1)>=.8)
  return {found:catalogueLeagues.get(id),reason:"ASSOCIAÇÃO POR GRUPO DE CLUBES EA ("+matched.length+"/"+(rowsByLeagueId.get(row.id)?.length??0)+")"}
 return {}
}
const competitions=tables.leagues.map(row=>{
 const count=(rowsByLeagueId.get(row.id)??[]).length
 const seen=domestic(row)&&count>0 || [1003,1014].includes(row.id) && leagueDocs.has(row.id)
 const {found,reason}=leagueFor(row)
 const visual=found?evidence.cataloguePublic[found.id]?.game:null
 const shirt=knownComp.get(row.id)
 const q=!seen?"FORA DA FILA DE CAMPEONATOS":row.gender===1?"PRESENÇA AUDITADA — FUTEBOL FEMININO FORA DA FILA ATUAL":
  !found?"RECONCILIAR IDENTIDADE NO FUTSCOUT":visual==="AUTHORIZED_REFERENCE"?"REFERÊNCIA JÁ AUTORIZADA NO FUTSCOUT":"RESOLVER LOGO NO CONTEXTO GAME"
 return {idEA:row.id,nomeEA:row.name,sexo:row.gender===1?"F":"M",tipo:seen?"CAMPEONATO":row.international?"GRUPO DE SELEÇÕES":"GRUPO/ESTRUTURA INTERNA",
  presenca:seen?"CONFIRMADA NA EDIÇÃO":"GRUPO NATIVO — CAMPEONATO JOGÁVEL NÃO ATESTADO",clubesNativos:count,
  carreira:row.id===341?"MANAGER E PLAYER CAREER CONFIRMADOS":fixtureComp.has(row.id)?"FIXTURES NATIVAS; MENU CAREER NÃO ATESTADO":"MODO NÃO ATESTADO",
  outrosModos:seen?"CATÁLOGO DE JOGO/TORNEIOS — CHECAGEM INDIVIDUAL PENDENTE":"NÃO ATESTADO",logo:realLogoByListing.has(row.id)?"MARCA DOCUMENTADA — TEXTURA NATIVA NÃO VALIDADA":"VISUAL NÃO ATESTADO",
  apresentacaoNativa:shirt?.presentation??"",flagInternoReal:shirt?.nativeRealFlag??"",idFutScout:found?.id??"",ligaFutScout:found?.name??"",associacao:reason??"",
  publicacaoFutScout:visual??"SEM REFERÊNCIA CADASTRADA",fila:q,fontes:leagueDocs.has(row.id)?ea:modes}
})
competitions.push(...menuCompetitions.map(row=>{
 const found=catalogue.leagues.find(x=>x.slug===row.slug)
 return {idEA:null,nomeEA:row.name,sexo:row.gender,tipo:"TORNEIO OFICIAL",presenca:"CONFIRMADA PELA EA",
  clubesNativos:"",carreira:row.cm??"MODO CAREER INDIVIDUAL NÃO ATESTADO",outrosModos:"DISPONÍVEL COMO COMPETIÇÃO SEGUNDO EA; MENU EXATO NÃO ATESTADO",
  logo:row.logo,apresentacaoNativa:"",flagInternoReal:"",idFutScout:found?.id??"",ligaFutScout:found?.name??"",associacao:found?"SLUG EXATO DO TORNEIO":"ID NATIVO DO TORNEIO NÃO VERIFICADO",
  publicacaoFutScout:found?evidence.cataloguePublic[found.id]?.game??"SEM REFERÊNCIA CADASTRADA":"SEM VÍNCULO CADASTRAL CONFIRMADO",
  fila:row.gender==="F"?"PRESENÇA AUDITADA — FUTEBOL FEMININO FORA DA FILA ATUAL":
    found&&evidence.cataloguePublic[found.id]?.game==="AUTHORIZED_REFERENCE"?"REFERÊNCIA JÁ AUTORIZADA NO FUTSCOUT":
    found?"RESOLVER LOGO NO CONTEXTO GAME":"RECONCILIAR IDENTIDADE NO FUTSCOUT", fontes:ea+(row.cm?" | "+career:"") }
}))
const byLinkedClub=new Map(teams.filter(x=>x.idsCatalogo).map(x=>[x.idsCatalogo,x]))
const byLinkedLeague=new Map(competitions.filter(x=>x.idFutScout&&x.presenca.startsWith("CONFIRMADA")).map(x=>[x.idFutScout,x]))
const catalogueRows=[
 ...catalogue.clubs.map(row=>{
   const native=byLinkedClub.get(row.id)
   const resource=evidence.legacyById[row.externalId]?.length??0
   return {tipo:"Clube",id:row.id,nome:row.name,slug:row.slug,idEA:row.externalId??"",
    presenca:native?.presenca??(resource?"LEGACY SEM USO EM FC27 ATESTADO":"SEM EVIDÊNCIA DE PRESENÇA NO FC27"),
    escopo:native?.classificacao??"VIDA REAL / HISTÓRICO PRESERVADO",fila:native?.fila??"FORA DA FILA OBRIGATÓRIA",legacy:resource}
 }),
 ...catalogue.leagues.map(row=>{
   const native=byLinkedLeague.get(row.id)
   return {tipo:"Campeonato",id:row.id,nome:row.name,slug:row.slug,idEA:native?.idEA??row.externalId??"",
    presenca:native?.presenca??(row.slug==="brasileirao-serie-a"?"SEM CAMPEONATO JOGÁVEL; CLUBES PRESENTES EM OUTROS GRUPOS":"SEM EVIDÊNCIA DE PRESENÇA NESSE CONTEXTO"),
    escopo:native?.tipo??"VIDA REAL / HISTÓRICO PRESERVADO",fila:native?.fila??"FORA DA FILA OBRIGATÓRIA",legacy:""}
 })
]
const classicRows=tables.competition.map(row=>({
 idEA:row.id,flagInternoReal:row.nativeRealFlag,sexo:row.gender===1?"F":"M",codigoApresentacao:row.presentation,codigoWipe:row.wipe,badgePeito:row.chestBadge,
 presenca:competitions.some(x=>x.idEA===row.id&&x.presenca.startsWith("CONFIRMADA"))?"CRUZADA COM CAMPEONATO CONFIRMADO":"METADADO NATIVO; USO ATUAL NÃO ATESTADO"
}))
const legacyOnly=Object.keys(evidence.legacyById).filter(id=>!tables.teams.some(x=>x.id===+id))
 .map(id=>({idEA:+id,recursos:evidence.legacyById[id].length,presenca:"RECURSO INDEXADO; USO ATUAL NÃO ATESTADO"}))
const pendingTeams=teams.filter(x=>x.fila.startsWith("RESOLVER")||x.fila.startsWith("RECONCILIAR"))
const pendingCompetitions=competitions.filter(x=>x.fila.startsWith("RESOLVER")||x.fila.startsWith("RECONCILIAR"))
const count=(rows,key)=>Object.fromEntries([...group(rows,key)].map(([k,v])=>[k,v.length]))
const br=teams.filter(x=>publicBrazil.has(x.idEA))
const confirmed=teams.filter(x=>x.tipo==="CLUBE"&&x.presenca.startsWith("CONFIRMADA"))
const cp=competitions.filter(x=>x.presenca.startsWith("CONFIRMADA"))
const summary={snapshot,nativeTeams:teams.length,confirmedClubs:count(confirmed,x=>x.sexo),otherTeams:count(teams.filter(x=>!confirmed.includes(x)),x=>x.tipo),
 confirmedCompetitions:count(cp,x=>x.sexo),nativeCompetitionRecords:classicRows.length,legacyOnlyIds:legacyOnly.length,
 catalogueRows:count(catalogueRows,x=>x.tipo),crossCatalogue:count(catalogueRows.filter(x=>x.presenca.startsWith("CONFIRMADA")),x=>x.tipo),
 pendingCrests:pendingTeams.length,pendingCrestsKinds:count(pendingTeams,x=>x.fila),pendingLogoFileIdentities:count(pendingCompetitions,x=>x.fila),
 pendingCrestsWithReviewedLocalArt:pendingTeams.filter(x=>x.arteLocalValidada).length,
 pendingCrestsBrazil:pendingTeams.filter(x=>publicBrazil.has(x.idEA)).length,brazil:count(br,x=>x.elenco),
 conmebol:count(teams.filter(x=>x.idsGrupos==="1003"||x.idsGrupos==="1014"),x=>x.idsGrupos),
 gameCrestsApproved:confirmed.filter(x=>x.sexo==="M"&&x.fila==="REFERÊNCIA JÁ AUTORIZADA NO FUTSCOUT").length,
 gamesMissingOriginalProvenance:confirmed.filter(x=>x.sexo==="M"&&x.publicacaoFutScout==="AUTHORIZED_REFERENCE"&&!recovered.has(x.idsCatalogo)).length}
const result={summary,teams,competitions,catalogueRows,classicRows,legacyOnly}
const csv=(name,rows)=>{
 if(!rows.length)return
 const keys=Object.keys(rows[0])
 const q=value=>'"'+String(value??"").replaceAll('"','""')+'"'
 fs.writeFileSync(path.join(output,name), "\uFEFF"+[keys.join(";"),...rows.map(row=>keys.map(key=>q(row[key])).join(";"))].join("\r\n")+"\r\n")
}
fs.writeFileSync(path.join(output,"presenca-licenciamento.json"),JSON.stringify(result,null,2)+"\n")
csv("clubes-e-equipes-FC27.csv",teams)
csv("campeonatos-FC27.csv",competitions)
csv("cruzamento-FutScout.csv",catalogueRows)
csv("metadados-nativos-de-competicao.csv",classicRows)
csv("recursos-Legacy-sem-equipe-no-Squads.csv",legacyOnly)
csv("fila-escudos-Game.csv",pendingTeams)
csv("fila-logos-Game.csv",pendingCompetitions)
csv("Brasil-FC27.csv",br)
csv("CONMEBOL-FC27.csv",teams.filter(x=>x.idsGrupos==="1003"||x.idsGrupos==="1014"))
if(previous){
 const keyFor=(row,type)=>type==="times"?String(row.idEA):String(row.idEA??row.nomeEA)
 const changes=[]
 for(const [kind,a,b] of [["times",previous.teams,teams],["campeonatos",previous.competitions,competitions]]){
  const old=new Map(a.map(row=>[keyFor(row,kind),row]))
  const now=new Map(b.map(row=>[keyFor(row,kind),row]))
  for(const id of new Set([...old.keys(),...now.keys()])){
   const before=old.get(id),after=now.get(id)
   for(const field of ["presenca","nomeEA","idsGrupos","grupos","carreira","outrosModos","escudo","logo","uniformes","elenco","recursosLegacy","associacao","publicacaoFutScout","fila"]){
    if((before?.[field]??null)===(after?.[field]??null))continue
    changes.push({tipo:kind,id,campo:field,antes:before?.[field]??"",depois:after?.[field]??""})
   }
  }
 }
 csv("mudancas-desde-build-anterior.csv",changes)
 fs.writeFileSync(path.join(output,"mudancas-desde-build-anterior.json"),JSON.stringify({before:previous.summary.snapshot.build,after:snapshot.build,changes})+"\n")
}
console.log(JSON.stringify(summary,null,2))
