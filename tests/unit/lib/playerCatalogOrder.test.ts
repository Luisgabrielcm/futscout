import assert from "node:assert/strict"
import { test } from "node:test"
import { getPlayerOrderBy } from "../../../lib/playerCatalogOrder"
import { PLAYER_SORTS, type PlayerSort } from "../../../lib/playerCatalogParams"

const expectedPrimary = {
  "relevance": { officialOverall: "desc" },
  "overall-desc": { officialOverall: "desc" },
  "overall-asc": { officialOverall: "asc" },
  "potential-desc": {},
  "potential-asc": {},
  "age-asc": { dateOfBirth: { sort: "desc", nulls: "last" } },
  "age-desc": { dateOfBirth: { sort: "asc", nulls: "last" } },
  "pace-desc": { attributes: { pace: "desc" } },
  "passing-desc": { attributes: { passing: "desc" } },
  "dribbling-desc": { attributes: { dribbling: "desc" } },
  "value-asc": {},
  "value-desc": {},
  "position-asc": { position: "asc" },
  "position-desc": { position: "desc" },
  "nationality-asc": { nationality: "asc" }, "nationality-desc": { nationality: "desc" },
  "club-asc": { club: { name: "asc" } }, "club-desc": { club: { name: "desc" } },
  "league-asc": { club: { league: { name: "asc" } } }, "league-desc": { club: { league: { name: "desc" } } },
  "name-asc": { name: "asc" },
  "name-desc": { name: "desc" },
  'wage-asc': {}, 'wage-desc': {}, 'contract-asc': {}, 'contract-desc': {}, 'clause-asc': {}, 'clause-desc': {},
} satisfies Record<PlayerSort, object>

for (const sort of PLAYER_SORTS) {
  test(sort + " preserves existing ordering and ends with unique ID", () => {
    if (/^(wage|contract|clause)-/.test(sort)) {
      assert.throws(() => getPlayerOrderBy(sort), /REQUIRES_CONTEXT_PROJECTION/)
      return
    }
    if (sort.startsWith("potential-")) {
      assert.throws(() => getPlayerOrderBy(sort), /REQUIRES_DERIVED_SQL_ORDER/)
      return
    }
    if (sort.startsWith("value-")) {
      assert.throws(() => getPlayerOrderBy(sort), /REQUIRES_CURRENT_SQL_ORDER/)
      return
    }
    const order = getPlayerOrderBy(sort)
    const oldOrder = [expectedPrimary[sort]]
    if (!sort.startsWith("name-")) {
      if (!sort.startsWith("overall-") && sort !== "relevance") oldOrder.push({ officialOverall: "desc" })
      oldOrder.push({ name: "asc" })
    }
    assert.deepEqual(order, [...oldOrder, { id: "asc" }])
  })
}
