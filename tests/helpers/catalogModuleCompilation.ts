import { Script } from "node:vm"
import ts from "typescript"

// Cache compilation only. Exports, mocks and VM contexts are fresh on every load.
export function createCatalogModuleCompiler() {
  const compiled = new Map<string, { source: string; script: Script }>()
  return (fileName: string, source: string): Script => {
    const previous = compiled.get(fileName)
    if (previous?.source === source) return previous.script
    const { outputText } = ts.transpileModule(source, {
      fileName,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    })
    const script = new Script(outputText, { filename: fileName })
    compiled.set(fileName, { source, script })
    return script
  }
}
