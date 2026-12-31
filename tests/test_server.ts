import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export interface TestServer {
	origin: string;
	stop(): Promise<void>;
}

/**
 * Starts the app in development mode, with its own database. The name must be different for each test
 * file, so that they can run at the same time, along with `npm run dev`.
 */
export async function start_test_server(
	name: string,
	database_url: string,
): Promise<TestServer> {
	// This runs on its own, so that stopping it also closes the app's database connections.
	const server = spawn(
		process.execPath,
		['node_modules/vite/bin/vite.js', 'dev', '--host=127.0.0.1', '--port=0'],
		{
			cwd: join(import.meta.dirname, '..'),
			env: {
				...process.env,
				DATABASE_URL: database_url,
				VITE_CACHE_DIR: `node_modules/.vite_test/${name}`,
				NO_COLOR: '1',
			},
			stdio: ['ignore', 'pipe', 'inherit'],
		},
	);
	let origin: string | undefined;
	for await (const line of createInterface({ input: server.stdout })) {
		origin = /http:\/\/127\.0\.0\.1:\d+/.exec(line)?.[0];
		if (origin) break;
	}
	assert.ok(origin, 'The development server did not start');
	return {
		origin,
		async stop() {
			server.kill();
			await once(server, 'exit');
		},
	};
}
