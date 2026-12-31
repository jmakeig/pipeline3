import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { apply_changes } from '../scripts/schema_changes.ts';
import { UnavailableError } from '../src/lib/server/api/errors.ts';
import type { PipelineApi } from '../src/lib/server/api/pipeline_api.ts';
import { create_postgres_api } from '../src/lib/server/postgres/postgres_api.ts';
import { create_test_database, type TestDatabase } from './test_database.ts';

let database: TestDatabase;
let api: PipelineApi;

before(async () => {
	database = await create_test_database();
	api = create_postgres_api(database.pool);
});
after(() => database.drop());

test('reports its own error when the database is not set up', async () => {
	await assert.rejects(api.get_status(), UnavailableError);
});

test('reports the schema version once the changes are applied', async () => {
	const client = await database.pool.connect();
	try {
		await apply_changes(client, join(import.meta.dirname, '../db/changes'));
	} finally {
		client.release();
	}
	const { schema_version } = await api.get_status();
	assert.ok(schema_version !== null && schema_version >= 1);
});
