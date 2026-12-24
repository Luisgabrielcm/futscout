import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepareClubSeason } from '../../../lib/clubRealSeason';
import { competitionHash } from '../../../lib/clubCompetitionIntegrity';
import { runClubRealSeasonCommand } from '../../../scripts/publishClubRealSeason';
test('pending durable intent rejects before attempting a database connection or swallowing the error', async () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'futscout-club-command-')), journal = path.join(dir, 'journal'), file = path.join(dir, 'plan.json'); fs.mkdirSync(journal); fs.writeFileSync(path.join(journal, 'unknown.intent.json'), '{}'); const metadata = { errors: [], results: 1, paging: { current: 1, total: 1 }, response: [{ league: { id: 143, name: 'Copa del Rey', type: 'Cup' }, country: { name: 'Spain' }, seasons: [{ year: 2026 }] }] }, plan = prepareClubSeason({ club: { id: 'unit', slug: 'unit', externalId: '1', apiFootballId: 541, leagueId: 'unit' }, season: 2026, primaryPublicationId: 'cp-' + 'a'.repeat(64), observations: [{ providerLeagueId: 143, season: 2026, metadata, fixtures: [], fetchedAt: '2026-12-15T15:01:00Z', sourceHash: competitionHash([]) }] }).plan; fs.writeFileSync(file, JSON.stringify(plan)); const original = process.env.DIRECT_URL; process.env.DIRECT_URL = 'postgresql://127.0.0.1:1/unreachable'; let timer: ReturnType<typeof setTimeout> | undefined; try {
    await assert.rejects(() => Promise.race([runClubRealSeasonCommand(['--publish', '--plan', file, '--expected', 'NONE', '--revision', '0', '--cluster-id', '1', '--database-oid', '1', '--journal', journal]), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('UNSETTLED_PRECONNECTION_FAILURE')), 1500); })]), /PENDING_INTENT_REQUIRES_RECONCILIATION/);
}
finally {
    if (timer)
        clearTimeout(timer);
    if (original === undefined)
        delete process.env.DIRECT_URL;
    else
        process.env.DIRECT_URL = original;
} });
test('invalid operator arguments cannot start a publication', async () => { await assert.rejects(() => runClubRealSeasonCommand(['--publish', '--plan', 'missing']), /EXPLICIT_OPERATION_PREFLIGHT_REQUIRED/); });
