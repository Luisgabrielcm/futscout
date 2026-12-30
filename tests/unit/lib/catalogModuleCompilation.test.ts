import assert from "node:assert/strict"
import test from "node:test"
import { createCatalogModuleCompiler } from "../../helpers/catalogModuleCompilation"

test("catalogue compilation is reused only for the same file and exact source", () => {
  const compile = createCatalogModuleCompiler()
  const first = compile("sample.ts", "export const value: number = 1")
  assert.equal(compile("sample.ts", "export const value: number = 1"), first)
  assert.notEqual(compile("other.ts", "export const value: number = 1"), first)
  const changed = compile("sample.ts", "export const value: number = 2")
  assert.notEqual(changed, first)
  const exports = {}
  changed.runInNewContext({ exports }, { timeout: 5000 })
  assert.equal((exports as { value?: number }).value, 2)
})

test("cached scripts preserve fresh exports, dependency bindings and VM globals", () => {
  const compile = createCatalogModuleCompiler()
  const script = compile("isolated.ts", `import { value } from "dependency"; export const result = { value }; globalThis.counter = (globalThis.counter ?? 0) + 1; export const count = globalThis.counter`)
  const run = (value: string) => {
    const exports = {} as { result: { value: string }; count: number }
    script.runInNewContext({ exports, require: (id: string) => {
      assert.equal(id, "dependency")
      return { value }
    } }, { timeout: 5000 })
    return exports
  }
  const first = run("first"), second = run("second")
  assert.equal(first.result.value, "first")
  assert.equal(second.result.value, "second")
  assert.notEqual(first.result, second.result)
  assert.equal(first.count, 1)
  assert.equal(second.count, 1)
  assert.throws(() => script.runInNewContext({ exports: {}, require: () => { throw Error("UNMOCKED") } }, { timeout: 5000 }), /UNMOCKED/)
})

test("cached compilation retains the existing five-second execution guard", () => {
  const script = createCatalogModuleCompiler()("loop.ts", "while (true) {}")
  assert.throws(() => script.runInNewContext({}, { timeout: 5000 }), { code: "ERR_SCRIPT_EXECUTION_TIMEOUT" })
})
