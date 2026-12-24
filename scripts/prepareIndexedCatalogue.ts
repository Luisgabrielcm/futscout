import { Client } from 'pg'
import { prepareIndexedCatalogue } from '../services/indexedCataloguePublication'
import { readSelectedEaCatalog } from '../lib/selectedEaCatalog.server'

async function main() {
  const [file, digest, expectedCluster, expectedDatabase, ...extra] = process.argv.slice(2)
  if (!file || !/^[a-f0-9]{64}$/.test(digest ?? '') || !/^\d+$/.test(expectedCluster ?? '') ||
      !/^\d+$/.test(expectedDatabase ?? '') || extra.length || !process.env.DIRECT_URL)
    throw Error('CATALOGUE_PROJECTION_EXPLICIT_TARGET_REQUIRED')
  const client = new Client({ connectionString: process.env.DIRECT_URL, connectionTimeoutMillis: 8_000 })
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL lock_timeout = '3s'; SET LOCAL statement_timeout = '45s'")
    const { rows: [target] } = await client.query(`SELECT (pg_control_system()).system_identifier::text AS cluster,
      (SELECT oid::text FROM pg_database WHERE datname=current_database()) AS database`)
    if (target?.cluster !== expectedCluster || target.database !== expectedDatabase)
      throw Error('CATALOGUE_PROJECTION_DATABASE_IDENTITY_CHANGED')
    const projections = await prepareIndexedCatalogue(client, readSelectedEaCatalog(file, digest))
    await client.query('COMMIT')
    console.log(JSON.stringify({ selection: digest, projections }))
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    await client.end()
  }
}

main().catch(error => {
  const message = error instanceof Error ? error.message : ''
  console.error(/^CATALOGUE_PROJECTION_[A-Z_]+$/.test(message) ? message : 'CATALOGUE_PROJECTION_PREPARATION_FAILED')
  process.exitCode = 1
})
