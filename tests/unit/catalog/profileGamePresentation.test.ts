import assert from "node:assert/strict"
import { test } from "node:test"
import { englishFcIqFocus, englishFcIqRole } from "../../../lib/i18n/fcIq"
import { FC_IQ_CODES } from "../../../lib/fcIq"
import { selectSimilarGamePlayers } from "../../../lib/similarGamePlayers"

test("FC IQ presentation translates known roles and focuses without changing the evidence", () => {
  assert.equal(englishFcIqRole("Ala", "LD"), "Wingback")
  assert.equal(englishFcIqRole("Ala", "MD"), "Winger")
  assert.equal(englishFcIqRole("Corta pra dentro", "PD"), "Inside Forward")
  assert.equal(englishFcIqRole("Atacante sombra", "MEI"), "Shadow Striker")
  assert.equal(englishFcIqFocus("Deslocamento"), "Roaming")
  assert.ok(Object.values(FC_IQ_CODES).some(role => role.name === "Corta pra dentro"))
  assert.equal(englishFcIqFocus("Unknown"), "Unknown")
})

test("comparables expand through registered and adjacent positions with a strict OVR bound", () => {
  const candidate = (id: string, position: string, officialOverall: number, secondaryPositions: string[] = []) =>
    ({ id, position, officialOverall, secondaryPositions })
  const salah = candidate("salah", "MD", 91, ["PD"])
  const pool = [salah, candidate("cb", "ZAG", 91), candidate("keeper", "GOL", 91, ["MD"]),
    candidate("below", "MD", 83), candidate("wider", "MD", 84),
    candidate("adjacent", "PE", 85), candidate("registered", "PD", 86), candidate("same", "MD", 89),
    candidate("overlap", "PE", 89, ["MD"]), candidate("distant", "LD", 91, ["MD"])]
  const expected = ["same", "overlap", "registered", "adjacent", "wider"]
  assert.deepEqual(selectSimilarGamePlayers(salah, pool).map(row => row.id), expected)
  assert.deepEqual(selectSimilarGamePlayers(salah, pool.reverse()).map(row => row.id), expected)
  assert.equal(selectSimilarGamePlayers(salah, Array.from({ length: 10 }, (_, i) => candidate(String(i), "MD", 91))).length, 8)
})
