import { renameSync, writeFileSync } from "node:fs"
import { prepareCatalogueReadFiles } from "../lib/catalogueReadProjection.server"
import { selectedEaCatalog } from "../lib/selectedEaCatalog.server"

const selection = selectedEaCatalog()
if (selection) {
  for (const { file, contents } of prepareCatalogueReadFiles(selection)) {
    const temporary = `${file}.${process.pid}.tmp`
    writeFileSync(temporary, contents)
    renameSync(temporary, file)
  }
}
