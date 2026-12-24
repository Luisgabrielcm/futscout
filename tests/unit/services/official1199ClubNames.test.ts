import test from "node:test"
import assert from "node:assert/strict"
import { official1199ClubNameMatches, official1199Hash } from "../../../services/official1199ClubNames"
import type { JointTransferPayload, BoundClub } from "../../../lib/jointTransferContexts"
const observed: BoundClub = { id: "cmtabt2aj00689gucz5xsb4ow", eaId: "308", name: "Universitatea Craiova", slug: "univ-craiova", league: {id:"cmt9gcakd03tm1sucmbno6tuo",name:"SUPERLIGA",slug:"superliga"} }
const actual = { id: observed.id, externalId: observed.eaId, name: "Univ. Craiova", slug: observed.slug, league: { id: observed.league!.id } }
const payload = { gameClubSnapshot: { snapshot: { id: "ea-fc27-pc64-main-1199:"+official1199Hash, origin:"GAME_SQUAD_FILE",gameVersion:"FC27",platform:"PC64",rosterVersion:"1199",contentHash:official1199Hash },membership:{club:observed},nativeClubTeamIds:["308"] } } as unknown as JointTransferPayload
test("exact 1199 importer alias accepts the independently pinned ID and both exact names",()=>{
 assert.equal(official1199ClubNameMatches(payload,observed,actual,"GAME","OFFICIAL_SQUADS_1199"),true)
})
test("unexpected name on the same ID and a genuinely different club remain rejected",()=>{
 assert.equal(official1199ClubNameMatches(payload,{...observed,name:"Unexpected club"},actual,"GAME","OFFICIAL_SQUADS_1199"),false)
 assert.equal(official1199ClubNameMatches(payload,observed,{...actual,externalId:"999"},"GAME","OFFICIAL_SQUADS_1199"),false)
})
test("exception cannot change context, source hash, importer, slug or league",()=>{
 assert.equal(official1199ClubNameMatches(payload,observed,actual,"REAL","OFFICIAL_SQUADS_1199"),false)
 assert.equal(official1199ClubNameMatches(payload,observed,actual,"GAME"),false)
 assert.equal(official1199ClubNameMatches(payload,observed,{...actual,slug:"other"},"GAME","OFFICIAL_SQUADS_1199"),false)
 assert.equal(official1199ClubNameMatches(payload,observed,{...actual,league:{id:"other"}},"GAME","OFFICIAL_SQUADS_1199"),false)
 const wrong=structuredClone(payload);wrong.gameClubSnapshot!.snapshot.contentHash="0".repeat(64)
 assert.equal(official1199ClubNameMatches(wrong,observed,actual,"GAME","OFFICIAL_SQUADS_1199"),false)
})
