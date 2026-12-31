import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { SessionApi } from '../src/lib/server/api/session_api.ts';
import { create_postgres_session_api } from '../src/lib/server/postgres/postgres_session_api.ts';
import {
	assert_issues,
	create_test_api,
	value_of,
	type TestApi,
} from './test_api.ts';

let t: TestApi;
let sessions: SessionApi;
before(async () => {
	t = await create_test_api();
	sessions = create_postgres_session_api(t.database.pool);
});
after(() => t.database.drop());

test('a session identifies the participant until they sign out', async () => {
	const { token, expires_at } = value_of(
		await sessions.create_session({ participant: t.author }),
	);
	assert.ok(expires_at > new Date());
	assert.equal((await sessions.get_session_participant(token))?.id, t.author);

	await sessions.delete_session(token);
	assert.equal(await sessions.get_session_participant(token), undefined);
});

test('signing out of one session keeps the others', async () => {
	const [one, two] = await Promise.all(
		[1, 2].map(async () =>
			value_of(await sessions.create_session({ participant: t.author })),
		),
	);
	await sessions.delete_session(one!.token);
	assert.ok(await sessions.get_session_participant(two!.token));
});

test('an expired session does not count', async () => {
	const { token } = value_of(
		await sessions.create_session({ participant: t.author }),
	);
	await t.database.pool.query(
		`update auth.session set expires_at = now() - interval '1 second'`,
	);
	assert.equal(await sessions.get_session_participant(token), undefined);
});

test('the token is not stored', async () => {
	const { token } = value_of(
		await sessions.create_session({ participant: t.author }),
	);
	const { rows } = await t.database.pool.query<{ session: Buffer }>(
		'select session from auth.session',
	);
	assert.ok(rows.length > 0);
	for (const { session } of rows) {
		assert.ok(!session.equals(Buffer.from(token)));
		assert.ok(!session.equals(Buffer.from(token, 'base64url')));
	}
});

test('only an existing participant can sign in', async () => {
	for (const participant of [randomUUID(), 'not-an-id']) {
		assert_issues(
			await sessions.create_session({ participant }),
			'participant',
		);
	}
	assert.equal(await sessions.get_session_participant('made-up'), undefined);
});
