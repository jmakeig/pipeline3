import assert from 'node:assert/strict';
import { chromium, webkit, type Page } from 'playwright';
import type { SavedEvent } from '../src/lib/server/api/pipeline_api.ts';
import { create_test_api, type TestApi } from './test_api.ts';
import { start_test_server } from './test_server.ts';

export interface Setting {
	device: 'phone' | 'desktop';
	has_javascript: boolean;
}

export interface TestApp {
	t: TestApi;
	/** Opens a page in a new browser window, signed in as Casey */
	open(setting: Setting, path: string, locale?: string): Promise<Page>;
	/** Saves the event in the form and returns it */
	save(page: Page, setting: Setting): Promise<SavedEvent>;
	stop(): Promise<void>;
}

/** Starts the app with sample data, and browsers to use it with. The name is that of the test file. */
export async function start_test_app(name: string): Promise<TestApp> {
	const t = await create_test_api({ sample_data: true });
	const [server, phone, desktop] = await Promise.all([
		start_test_server(name, t.database.url),
		webkit.launch(),
		chromium.launch(),
	]);
	const browsers = { phone, desktop };
	return {
		t,
		async open({ device, has_javascript }, path, locale = 'en-US') {
			const context = await browsers[device].newContext({
				baseURL: server.origin,
				javaScriptEnabled: has_javascript,
				locale,
				timezoneId: 'America/New_York',
				viewport:
					device === 'phone'
						? { width: 402, height: 874 }
						: { width: 1280, height: 800 },
				isMobile: device === 'phone',
				hasTouch: device === 'phone',
			});
			const page = await context.newPage();
			page.setDefaultTimeout(15_000);
			await page.goto(`/sign-in?${new URLSearchParams({ return_to: path })}`);
			if (has_javascript) await page.waitForLoadState('networkidle');
			await page.getByRole('button', { name: 'Casey' }).click();
			await page.getByRole('button', { name: 'Sign out' }).waitFor();
			if (has_javascript) await page.waitForLoadState('networkidle');
			return page;
		},
		async save(page, { has_javascript }) {
			if (!has_javascript) {
				// The server can't know it without JavaScript, so the form asks once.
				await page
					.getByLabel('Your time zone')
					.selectOption('America/New_York');
			}
			await page.getByRole('button', { name: 'Save event' }).click();
			await page.getByText('Event added.').waitFor();
			const id = new URL(page.url()).searchParams.get('added');
			const event = await t.api.get_event(id!);
			assert.ok(event);
			return event;
		},
		async stop() {
			await Promise.all([phone.close(), desktop.close()]);
			await server.stop();
			await t.database.drop();
		},
	};
}

export async function check_fits(page: Page): Promise<void> {
	assert.equal(
		await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth,
		),
		false,
		'The page scrolls sideways',
	);
}
