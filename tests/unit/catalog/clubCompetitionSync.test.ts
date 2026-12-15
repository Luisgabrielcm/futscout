import assert from "node:assert/strict"
import test from "node:test"
import {clubCompetitionSyncDue,CLUB_COMPETITION_SYNC} from "../../../lib/clubCompetitionSync"
test("poll hourly on matchdays, six-hourly otherwise and stop at season rollover",()=>{
 const now=new Date("2026-12-14T12:00:00Z"),fetchedAt=new Date("2026-12-14T11:30:00Z"),seasonEnd="2027-05-30"
 assert.equal(clubCompetitionSyncDue({now,fetchedAt,fixtures:[{date:"2026-12-14T20:00:00Z",status:"NS"}],seasonEnd}).due,false)
 assert.equal(clubCompetitionSyncDue({now,fetchedAt:new Date("2026-12-14T10:00:00Z"),fixtures:[{date:"2026-12-14T20:00:00Z",status:"NS"}],seasonEnd}).due,true)
 assert.equal(clubCompetitionSyncDue({now,fetchedAt,fixtures:[],seasonEnd}).intervalMs,21600000)
 assert.equal(clubCompetitionSyncDue({now:new Date("2027-06-01"),fetchedAt:null,fixtures:[],seasonEnd}).reason,"SEASON_REVIEW_REQUIRED")
 assert.equal(CLUB_COMPETITION_SYNC.maxDailyCallsPerLeague,96)
})
