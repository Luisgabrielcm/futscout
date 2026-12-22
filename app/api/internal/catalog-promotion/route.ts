import { Pool } from 'pg'
import type { EaMaleImportTarget } from '@/services/eaMaleImportBatches'
import { catalogueGateway, gatewayScope, parseGatewayActors } from '@/services/catalogueGateway'
import { catalogueGatewayStore } from '@/services/catalogueGatewayStore'

export const runtime = 'nodejs'

let handler: ReturnType<typeof catalogueGateway> | undefined

export async function POST(request: Request) {
  const preview = process.env.VERCEL_ENV === 'preview' && process.env.CLUB_PREVIEW_GATEWAY_ENABLED === '1'
  if (!preview && (process.env.VERCEL_ENV !== 'production' || process.env.FUTSCOUT_CATALOGUE_GATEWAY_ENABLED !== '1'))
    return new Response(null, {status:404})
  if (!handler) {
    const connectionString = process.env.DATABASE_URL
    const config = preview ? process.env.CLUB_PREVIEW_PUBLIC_KEYS : process.env.FUTSCOUT_CATALOGUE_PUBLIC_KEYS
    const alias = preview ? process.env.VERCEL_URL : process.env.FUTSCOUT_CATALOGUE_ALIAS
    const fingerprint = preview ? process.env.CLUB_PREVIEW_DATABASE_FINGERPRINT : undefined
    if (preview && (!/^[a-f0-9]{64}$/.test(fingerprint ?? '') || !/^[a-f0-9]{64}$/.test(process.env.CLUB_PREVIEW_SELECTION ?? '') || !process.env.VERCEL_DEPLOYMENT_ID))
      return new Response(null,{status:503})
    if (!connectionString || !config || !alias) return new Response(null, {status:503})
    try {
      const actors = parseGatewayActors(config)
      const scope = gatewayScope(alias)
      const pool = new Pool({connectionString,max:1,connectionTimeoutMillis:5_000,idleTimeoutMillis:10_000})
      const project = preview ? undefined : process.env.FUTSCOUT_CATALOGUE_WRITER_PROJECT
      const bind = preview ? undefined : process.env.FUTSCOUT_CATALOGUE_WRITER_TARGET
      const target = bind ? JSON.parse(bind) as EaMaleImportTarget : undefined
      if ((project || bind) && (!project || !/^prj_[A-Za-z0-9]+$/.test(project) || target?.kind !== 'production'))
        return new Response(null,{status:503})
      handler = catalogueGateway({actors,scope,dispatch:catalogueGatewayStore(pool, project && target ? {project,target} : undefined,fingerprint)})
    } catch { return new Response(null, {status:503}) }
  }
  return handler(request)
}
