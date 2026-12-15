import {prepareFrozenRootGuard, rollbackPreservingPrimary, type RootBaselineRequest} from '../services/clubRootBaseline';
import './operationalEnv';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Client, type PoolClient } from 'pg';
import { validateClubSeasonPlan, type ClubSeasonPlan } from '../lib/clubRealSeason';
import { competitionHash } from '../lib/clubCompetitionIntegrity';
import { publishClubRealSeason, revertClubRealSeason, clubSeasonManifest } from '../services/clubRealSeasonPublication';
/** Offline operator only. Journal must be on durable storage; no scheduling is enabled here. */
export async function runClubRealSeasonCommand(args: string[]) {
    const mode = args.shift(), flags = new Map<string, string>();
    while (args.length) {
        const key = args.shift()!, value = args.shift();
        if (!value || flags.has(key) || !['--plan', '--expected', '--revision', '--cluster-id', '--database-oid', '--journal', '--schema', '--root-baseline'].includes(key))
            throw Error('EXPLICIT_OPERATION_ARGUMENTS_REQUIRED');
        flags.set(key, value);
    }
    if (!['--publish', '--reconcile', '--revert'].includes(mode ?? '') || ['--plan', '--expected', '--revision', '--cluster-id', '--database-oid', '--journal'].some(k => !flags.has(k)) || !/^\d+$/.test(flags.get('--revision')!) || !/^\d+$/.test(flags.get('--cluster-id')!) || !/^\d+$/.test(flags.get('--database-oid')!) || !process.env.DIRECT_URL)
        throw Error('EXPLICIT_OPERATION_PREFLIGHT_REQUIRED');
    const plan: ClubSeasonPlan = JSON.parse(await fs.readFile(flags.get('--plan')!, 'utf8'));
    validateClubSeasonPlan(plan);
    const id = 'crsp-' + plan.contentHash, revision = Number(flags.get('--revision')), expected = flags.get('--expected') === 'NONE' ? null : flags.get('--expected')!, journal = path.resolve(flags.get('--journal')!), stem = (mode === '--revert' ? 'revert-' : '') + id + (mode === '--revert' ? '-' + revision : '');
    await fs.mkdir(journal, { recursive: true });
    const intent = path.join(journal, stem + '.intent.json'), receiptFile = path.join(journal, stem + '.receipt.json'), db = new Client({ connectionString: process.env.DIRECT_URL, connectionTimeoutMillis: 10000, query_timeout: 20000 });
    let connected = false; let primaryError: unknown;
    db.on('error', () => { /* pending queries reject; reconciliation decides whether a commit occurred */ });
    try {
        if (mode !== '--reconcile') {
            const entries = await fs.readdir(journal);
            if (entries.some(f => f.endsWith('.intent.json') && !entries.includes(f.replace('.intent.json', '.receipt.json'))))
                throw Error('PENDING_INTENT_REQUIRES_RECONCILIATION');
        }
        await db.connect();
        connected = true;
        await db.query('BEGIN READ ONLY');
        const physical = (await db.query('SELECT (pg_control_system()).system_identifier::text cluster,(SELECT oid::text FROM pg_database WHERE datname=current_database()) oid')).rows[0];
        if (physical.cluster !== flags.get('--cluster-id') || physical.oid !== flags.get('--database-oid'))
            throw Error('DATABASE_IDENTITY_MISMATCH');
        const schema = flags.get('--schema') ?? 'public';
        if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema) || (schema !== 'public' && physical.cluster === '7677620954387669023'))
            throw Error('ADMIN_SCHEMA_OVERRIDE_NOT_ALLOWED');
        if (!(await db.query('SELECT 1 FROM pg_namespace WHERE nspname=$1', [schema])).rowCount)
            throw Error('ADMIN_SCHEMA_NOT_FOUND');
        await db.query('SET LOCAL search_path TO "' + schema + '",pg_catalog');
        const head = (await db.query('SELECT "publicationId",revision FROM "ClubRealSeasonCurrent" WHERE "clubId"=$1 AND season=$2', [plan.club.id, plan.season])).rows[0] ?? null, recorded = (await db.query('SELECT manifest FROM "ClubRealSeasonPublication" WHERE id=$1 AND "clubId"=$2 AND season=$3', [id, plan.club.id, plan.season])).rows[0];
        await db.query('ROLLBACK');
        await db.query('SET search_path TO "' + schema + '",pg_catalog');
        if (mode === '--reconcile') {
            const committed = !!recorded && competitionHash(recorded.manifest) === competitionHash(clubSeasonManifest(plan)) && head?.publicationId === id;
            const result = { status: committed ? 'COMMIT_RECONCILED' : 'OPERATOR_REVIEW_REQUIRED', id, head, recorded: !!recorded };
            if (committed) {
                try {
                    await fs.writeFile(receiptFile, JSON.stringify(result, null, 2), { flag: 'wx' });
                }
                catch (e) {
                    if ((e as NodeJS.ErrnoException).code !== 'EEXIST')
                        throw e;
                }
            }
            return result;
        }
        if (mode === '--publish' && head?.publicationId === id && recorded && competitionHash(recorded.manifest) === competitionHash(clubSeasonManifest(plan)))
            return { status: 'ALREADY_CURRENT', id, revision: head.revision };
        if ((head?.publicationId ?? null) !== expected || (head?.revision ?? 0) !== revision)
            throw Error('REAL_SEASON_REVISION_CHANGED');
        const baselineRequest: RootBaselineRequest | undefined = flags.has('--root-baseline') ? JSON.parse(await fs.readFile(flags.get('--root-baseline')!, 'utf8')) : undefined;
        if (baselineRequest && (baselineRequest.databaseClusterId !== physical.cluster || baselineRequest.databaseOid !== physical.oid)) throw Error('REAL_ROOT_BASELINE_DATABASE_CHANGED');
        if (!baselineRequest) throw Error('REAL_ROOT_BASELINE_REQUIRED');
        const guard = await prepareFrozenRootGuard(db as unknown as PoolClient, baselineRequest);
        await fs.writeFile(intent, JSON.stringify({ id, mode, clubId: plan.club.id, season: plan.season, contentHash: plan.contentHash, expected, revision, rootBaseline: guard, at: new Date().toISOString() }), { flag: 'wx' });
        const result = mode === '--publish' ? await publishClubRealSeason(db as unknown as PoolClient, plan, expected, revision, guard) : { status: 'REVERTED', ...await revertClubRealSeason(db as unknown as PoolClient, plan.club.id, plan.season, expected ?? '', revision, guard) };
        await fs.writeFile(receiptFile, JSON.stringify(result, null, 2), { flag: 'wx' });
        return result;
    }
    catch (error) { primaryError = error; throw error; }
    finally {
        if (connected) {
            if (primaryError) await rollbackPreservingPrimary(db as unknown as PoolClient, primaryError);
            else await rollbackPreservingPrimary(db as unknown as PoolClient, Error('OPERATION_FINISHED'));
            if (primaryError) await db.end().catch(() => { });
            else await db.end();
        }
    }
}
if (process.argv[1]?.endsWith('publishClubRealSeason.ts'))
    runClubRealSeasonCommand(process.argv.slice(2)).then(r => console.log(JSON.stringify({ status: r.status ?? 'REVERTED' }))).catch(error => { const code = error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : 'RECONCILE_BEFORE_ANY_RETRY'; console.error(JSON.stringify({ status: 'STOPPED_NO_AUTOMATIC_RETRY', code })); process.exitCode = 1; });
