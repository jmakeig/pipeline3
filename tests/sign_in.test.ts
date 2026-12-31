import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { after, before, test } from 'node:test';
import { create_test_api, type TestApi } from './test_api.ts';

// These send the same requests as a browser with JavaScript turned off.

let t: TestApi;
let server: ChildProcess;
let origin: string;

before(async () => {
	t = await create_test_api();
	// This runs on its own, so that stopping it also closes the app's database connections.
	server = spawn(
		process.execPath,
		['node_modules/vite/bin/vite.js', 'dev', '--host=127.0.0.1', '--port=0'],
		{
			cwd: join(import.meta.dirname, '..'),
			env: { ...process.env, DATABASE_URL: t.database.url, NO_COLOR: '1' },
			stdio: ['ignore', 'pipe', 'inherit'],
		},
	);
	for await (const line of createInterface({ input: server.stdout! })) {
		const match = /http:\/\/127\.0\.0\.1:\d+/.exec(line);
		if (match) {
			origin = match[0];
			break;
		}
	}
	assert.ok(origin, 'The development server did not start');
});
after(async () => {
	server.kill();
	await once(server, 'exit');
	await t.database.drop();
});

function get(path: string, cookie = ''): Promise<Response> {
	return fetch(origin + path, {
		redirect: 'manual',
		headers: { accept: 'text/html', cookie },
	});
}

function post(
	path: string,
	fields: Record<string, string>,
	cookie = '',
): Promise<Response> {
	return fetch(origin + path, {
		method: 'POST',
		redirect: 'manual',
		headers: { accept: 'text/html', cookie, origin },
		body: new URLSearchParams(fields),
	});
}

function get_cookie(response: Response): string {
	return response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
}

test('signs in, shows who you are, and signs out', async () => {
	const first = await get('/');
	assert.equal(first.status, 303);
	assert.equal(first.headers.get('location'), '/sign-in');

	const choices = await (await get('/sign-in')).text();
	assert.ok(choices.includes(`value="${t.author}"`));

	const signed_in = await post('/sign-in', { participant: t.author });
	assert.equal(signed_in.status, 303);
	assert.equal(signed_in.headers.get('location'), '/');
	assert.match(signed_in.headers.getSetCookie()[0]!, /HttpOnly/i);
	const cookie = get_cookie(signed_in);

	const home = await get('/', cookie);
	assert.equal(home.status, 200);
	assert.match(await home.text(), /Hello, Casey/);

	const signed_out = await post('/sign-out', {}, cookie);
	assert.equal(signed_out.headers.get('location'), '/sign-in');
	// The session itself is gone, not just the cookie.
	assert.equal((await get('/', cookie)).status, 303);
});

test('returns to the page that needed signing in', async () => {
	const redirected = await get('/customers/acme-corp?tab=events');
	const location = redirected.headers.get('location')!;
	const signed_in = await post(location, { participant: t.author });
	assert.equal(
		signed_in.headers.get('location'),
		'/customers/acme-corp?tab=events',
	);
});

test('does not send anyone to another site', async () => {
	for (const return_to of [
		'https://example.com/',
		'//example.com',
		'/\\example.com',
		'javascript:alert(1)',
	]) {
		const signed_in = await post(
			`/sign-in?${new URLSearchParams({ return_to })}`,
			{ participant: t.author },
		);
		assert.equal(signed_in.headers.get('location'), '/', return_to);
	}
});

test('shows a message if nobody was chosen', async () => {
	const response = await post('/sign-in', {});
	assert.equal(response.status, 400);
	assert.match(await response.text(), /Choose someone from the list/);
});

test('a missing page is a 404 once signed in', async () => {
	const cookie = get_cookie(await post('/sign-in', { participant: t.author }));
	const response = await get('/nowhere', cookie);
	assert.equal(response.status, 404);
	assert.match(await response.text(), /Page not found/);
});
