import { createHash, timingSafeEqual } from "node:crypto"
import { official1199Job } from "../../../../services/official1199Job.server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 45

function authorized(request: Request) {
  const secret = process.env.FUTSCOUT_1199_JOB_KEY
  if (process.env.FUTSCOUT_1199_JOB_ENABLED !== "1" || !secret || secret.length < 64 ||
      new URL(request.url).protocol !== "https:" || new URL(request.url).hostname !== process.env.VERCEL_URL) return false
  const digest = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest("Bearer " + secret))
}
const headers = { "Cache-Control": "private, no-store" }
export async function GET(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 404 })
  try {
    const number = Number(new URL(request.url).searchParams.get("batch"))
    if (!Number.isInteger(number) || number < 1 || number > 159) return new Response(null, { status: 400 })
    return Response.json(await official1199Job(number, "STATUS"), { headers })
  } catch (error) {
    const code = error instanceof Error && /^JOB_[A-Z_]+$/.test(error.message) ? error.message : "JOB_STATUS_FAILED"
    return Response.json({ code }, { status: 409, headers })
  }
}
export async function POST(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 404 })
  try {
    const text = await request.text()
    if (text.length > 64000) return new Response(null, { status: 413 })
    const body = JSON.parse(text)
    if (!Number.isInteger(body.batch) || body.batch < 1 || body.batch > 159 ||
        !["EXECUTE", "ROLLBACK"].includes(body.mode) || !Array.isArray(body.actors)) return new Response(null, { status: 400 })
    return Response.json(await official1199Job(body.batch, body.mode, body.actors), { headers })
  } catch (error) {
    const code = error instanceof Error && /^[A-Z][A-Z0-9_]+$/.test(error.message) ? error.message : "JOB_RESULT_REQUIRES_RECONCILIATION"
    return Response.json({ code }, { status: 409, headers })
  }
}
