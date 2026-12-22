import { PassThrough } from "node:stream"
import type { ReactNode } from "react"
import { renderToPipeableStream } from "react-dom/server"

/** Wait for async server content instead of asserting against the Suspense fallback. */
export function renderSettledMarkup(element: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    const output = new PassThrough()
    let html = ""
    output.setEncoding("utf8")
    output.on("data", (chunk: string) => { html += chunk })
    output.once("end", () => resolve(html))
    output.once("error", reject)
    const stream = renderToPipeableStream(element, {
      onAllReady() { stream.pipe(output) },
      onShellError: reject,
      onError: reject,
    })
  })
}
