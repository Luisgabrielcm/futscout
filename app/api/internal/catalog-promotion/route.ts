import { Pool } from 'pg'
import type { EaMaleImportTarget } from '@/services/eaMaleImportBatches'
import { catalogueGateway, gatewayScope, parseGatewayActors } from '@/services/catalogueGateway'
import { catalogueGatewayStore } from '@/services/catalogueGatewayStore'

export const runtime = 'nodejs'

let handler: ReturnType<typeof catalogueGateway> | undefined

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV !== 'production' || process.env.FUTSCOUT_CATALOGUE_GATEWAY_ENABLED !== '1')
    return new Response(null, {status:404})
  if (!handler) {
    const connectionString = process.env.DATABASE_URL
    const config = process.env.FUTSCOUT_CATALOGUE_PUBLIC_KEYS
    const alias = process.env.FUTSCOUT_CATALOGUE_ALIAS
    if (!connectionString || !config || !alias) return new Response(null, {status:503})
    try {
      const actors = parseGatewayActors(config)
      const scope = gatewayScope(alias)
      const pool = new Pool({connectionString,max:1,connectionTimeoutMillis:5_000,idleTimeoutMillis:10_000})
      const project = process.env.FUTSCOUT_CATALOGUE_WRITER_PROJECT
      const bind = process.env.FUTSCOUT_CATALOGUE_WRITER_TARGET
      const target = bind ? JSON.parse(bind) as EaMaleImportTarget : undefined
      if ((project || bind) && (!project || !/^prj_[A-Za-z0-9]+$/.test(project) || target?.kind !== 'production'))
        return new Response(null,{status:503})
      handler = catalogueGateway({actors,scope,dispatch:catalogueGatewayStore(pool, project && target ? {project,target} : undefined)})
    } catch { return new Response(null, {status:503}) }
  }
  return handler(request)
}
