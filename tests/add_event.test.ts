import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { chromium, webkit, type Browser, type Page } from 'playwright';
import { create_test_api, type TestApi } from './test_api.ts';
import { start_test_server, type TestServer } from './test_server.ts';

let t: TestApi;
let server: TestServer;
let browsers: Record<'phone' | 'desktop', Browser>;

before(async () => {
	t = await create_test_api({ sample_data: true });
	const [started, phone, desktop] = await Promise.all([
		start_test_server('add_event', t.database.url),
		webkit.launch(),
		chromium.launch(),
	]);
	server = started;
	browsers = { phone, desktop };
});
after(async () => {
	await Promise.all([browsers?.phone.close(), browsers?.desktop.close()]);
	await server?.stop();
	await t.database.drop();
});

interface Setting {
	device: 'phone' | 'desktop';
	has_javascript: boolean;
}

/** An existing workload that no other test changes, and how to look for it, with a typo */
interface Existing {
	workload: string;
	typed: string;
}

const settings: (Setting & Existing)[] = [
	{
		device: 'phone',
		has_javascript: true,
		workload: 'Fraud Detection',
		typed: 'fraud detecton',
	},
	{
		device: 'phone',
		has_javascript: false,
		workload: 'Reporting Refresh',
		typed: 'reprting refresh',
	},
	{
		device: 'desktop',
		has_javascript: true,
		workload: 'Customer 360',
		typed: 'custmer 360',
	},
];

/** Opens the page for adding an event, signed in as Casey */
async function open(
	{ device, has_javascript }: Setting,
	path = '/events/new',
	locale = 'en-US',
): Promise<Page> {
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
	await page.getByRole('heading', { name: /^Add event/ }).waitFor();
	if (has_javascript) await page.waitForLoadState('networkidle');
	return page;
}

/** Searches, and chooses a result from the type-ahead or, without JavaScript, the next page */
async function find(
	page: Page,
	{ has_javascript }: Setting,
	text: string,
	result: RegExp,
): Promise<void> {
	await page.getByRole('combobox').fill(text);
	if (has_javascript) {
		await page.getByRole('option', { name: result }).first().click();
	} else {
		await page.getByRole('button', { name: 'Search' }).click();
		await page.getByRole('link', { name: result }).first().click();
	}
}

/** Saves the event and returns it */
async function save(page: Page, { has_javascript }: Setting) {
	if (!has_javascript) {
		// The server can't know it without JavaScript, so the form asks once.
		await page.getByLabel('Your time zone').selectOption('America/New_York');
	}
	await page.getByRole('button', { name: 'Save event' }).click();
	await page.waitForURL(/\/events\/[0-9a-f-]{36}/);
	await page.getByText('Event added.').waitFor();
	const event = await t.api.get_event(new URL(page.url()).pathname.slice(8));
	assert.ok(event);
	return event;
}

async function check_fits(page: Page): Promise<void> {
	assert.equal(
		await page.evaluate(
			() => document.documentElement.scrollWidth > window.innerWidth,
		),
		false,
		'The page scrolls sideways',
	);
}

// Each test has its own browser window and changes different data, so several can run at once.
describe('adding an event', { concurrency: 4 }, () => {
	for (const setting of settings) {
		const name = `${setting.device}, ${setting.has_javascript ? 'with' : 'without'} JavaScript`;
		const suffix = `${setting.device} ${setting.has_javascript}`;

		test(`an existing workload (${name})`, async () => {
			const page = await open(setting);
			await check_fits(page);
			await find(
				page,
				setting,
				setting.typed,
				new RegExp(`^${setting.workload}`),
			);
			await page.getByLabel('What happened?').fill(`Demo ${suffix}`);
			await page.getByLabel('Stage').selectOption('Refine');
			await page.getByText('More about the workload').click();
			await page.getByLabel('Size ($)').fill('175k');
			await check_fits(page);
			await page.getByLabel('Add me as a collaborator').check();
			const event = await save(page, setting);
			assert.equal(event.comment, `Demo ${suffix}`);
			assert.equal(event.time_zone, 'America/New_York');
			const workload = await t.get_workload(event.workload!.id);
			assert.equal(workload.name, setting.workload);
			assert.equal(workload.stage, 2);
			assert.equal(workload.size, 175_000);
			assert.ok(workload.collaborators.includes(t.author));
			await page.context().close();
		});

		test(`a new workload for an existing customer (${name})`, async () => {
			const page = await open(setting);
			await find(page, setting, 'globex', /^Globex Customer/);
			await page.getByLabel('Name').fill(`Lakehouse ${suffix}`);
			await page.getByRole('button', { name: 'Continue' }).click();
			await page.getByLabel('What happened?').fill('A new idea');
			const event = await save(page, setting);
			assert.equal(event.workload?.name, `Lakehouse ${suffix}`);
			assert.equal(event.customer.name, 'Globex');
			assert.deepEqual(event.workload?.owners, ['Casey']);
			await page.context().close();
		});

		test(`a new customer with an unnamed workload (${name})`, async () => {
			const page = await open(setting);
			await find(page, setting, `Hooli ${suffix}`, /^New customer/);
			assert.equal(
				await page.getByLabel('Customer’s name').inputValue(),
				`Hooli ${suffix}`,
			);
			await page.getByLabel('What happened?').fill('First call');
			const event = await save(page, setting);
			assert.equal(event.customer.name, `Hooli ${suffix}`);
			assert.equal(event.workload?.name, null);
			await page.context().close();
		});

		test(`only the customer, on an earlier day (${name})`, async () => {
			const page = await open(setting);
			await find(page, setting, 'initech', /^Initech Customer/);
			await page.getByRole('link', { name: /^No specific workload/ }).click();
			await page.getByLabel('What happened?').fill('Quarterly review');
			await page.getByLabel('Region').selectOption('EMEA');
			await page.getByLabel('When did it happen?').fill('2026-12-01');
			const event = await save(page, setting);
			assert.equal(event.workload, null);
			assert.ok(event.valid_time.toISOString().startsWith('2026-12-01'));
			const { region } = await t.get_customer(event.customer.id);
			assert.equal(region, 'emea');
			await page.context().close();
		});

		test(`a failed save keeps what was entered (${name})`, async () => {
			const page = await open(setting, '/events/new?new_customer=Acme+Corp');
			// Acme Corp already exists.
			await page
				.getByText('Is it one of these existing customers?')
				.waitFor({ timeout: 5_000 });
			await page.getByLabel('What happened?').fill('A long comment');
			await page.getByLabel('Stage').selectOption('Evaluate');
			await page.getByText('More about the workload').click();
			await page.getByLabel('Size ($)').fill('2M');
			await page.getByText('Competitors:').click();
			await page.getByLabel('Snowflake').first().check();
			if (!setting.has_javascript) {
				await page
					.getByLabel('Your time zone')
					.selectOption('America/New_York');
			}
			await page.getByRole('button', { name: 'Save event' }).click();
			await page.getByText('This wasn’t saved.').waitFor();
			assert.equal(
				await page.getByLabel('Customer’s name').getAttribute('aria-invalid'),
				'true',
			);
			assert.equal(
				await page.getByLabel('What happened?').inputValue(),
				'A long comment',
			);
			assert.equal(await page.getByLabel('Stage').inputValue(), '3');
			assert.equal(
				await page.locator('[id="workload_changes.size"]').inputValue(),
				'2M',
			);

			await page.getByLabel('Customer’s name').fill(`Acme Two ${suffix}`);
			const event = await save(page, setting);
			const workload = await t.get_workload(event.workload!.id);
			assert.equal(event.customer.name, `Acme Two ${suffix}`);
			assert.equal(workload.stage, 3);
			assert.equal(workload.size, 2_000_000);
			assert.deepEqual(workload.competitors, ['snowflake']);
			await page.context().close();
		});
	}

	test('the type-ahead works with only a keyboard', async () => {
		const page = await open({ device: 'desktop', has_javascript: true });
		const field = page.getByRole('combobox');
		await field.pressSequentially('customer 360');
		await page.getByRole('option', { name: /^Customer 360/ }).waitFor();
		await page.keyboard.press('Escape');
		assert.equal(await field.getAttribute('aria-expanded'), 'false');
		await page.keyboard.press('ArrowDown');
		const active = await field.getAttribute('aria-activedescendant');
		assert.match(
			(await page.locator(`[id="${active}"]`).textContent())!,
			/Customer 360/,
		);
		await page.keyboard.press('Enter');
		// The comment is ready to type, without selecting it first.
		await page.locator('#comment:focus').waitFor();
		await page.keyboard.type('Only keys');
		await page.keyboard.press('Tab');
		await page.keyboard.type('Neg');
		await page.getByRole('button', { name: 'Save event' }).focus();
		await page.keyboard.press('Enter');
		await page.getByText('Event added.').waitFor();
		await page.getByText('Only keys').waitFor();
		await page.context().close();
	});

	test('pressing Enter without choosing a suggestion shows a page of results', async () => {
		const page = await open({ device: 'desktop', has_javascript: true });
		await page.getByRole('combobox').fill('warehouse');
		await page.keyboard.press('Enter');
		await page
			.getByRole('heading', { name: 'Matches for “warehouse”' })
			.waitFor();
		await page.context().close();
	});

	test('similar names show up while typing', async () => {
		const page = await open(
			{ device: 'phone', has_javascript: true },
			'/events/new?customer=acme-corp&new_workload=',
		);
		await page.getByLabel('Workload’s name').fill('Fraud detecting');
		await page.getByRole('link', { name: /^Fraud Detection/ }).waitFor();
		await page.context().close();
	});

	test('a lost connection keeps what was entered', async () => {
		const page = await open(
			{ device: 'phone', has_javascript: true },
			'/events/new?customer=globex&about=customer',
		);
		await page.getByLabel('What happened?').fill('Typed on a train');
		await page.context().setOffline(true);
		await page.getByRole('button', { name: 'Save event' }).click();
		await page.getByText('Pipeline can’t be reached').waitFor();
		assert.equal(
			await page.getByLabel('What happened?').inputValue(),
			'Typed on a train',
		);
		await page.context().setOffline(false);
		const event = await save(page, { device: 'phone', has_javascript: true });
		assert.equal(event.comment, 'Typed on a train');
		await page.context().close();
	});

	test('being signed out keeps what was entered', async () => {
		const setting: Setting = { device: 'desktop', has_javascript: true };
		const page = await open(
			setting,
			'/events/new?customer=globex&about=customer',
		);
		await page.getByLabel('What happened?').fill('Typed for a long time');
		await page.context().clearCookies();
		await page.getByRole('button', { name: 'Save event' }).click();
		const [tab] = await Promise.all([
			page.context().waitForEvent('page'),
			page.getByRole('link', { name: 'Sign in in a new tab' }).click(),
		]);
		await tab.getByRole('button', { name: 'Casey' }).click();
		await tab.getByRole('heading', { name: 'Hello, Casey' }).waitFor();
		const event = await save(page, setting);
		assert.equal(event.comment, 'Typed for a long time');
		await page.context().close();
	});

	test('dates and amounts follow the locale of the browser', async () => {
		const { customer, workload, change } = await t.start_workload('Localized');
		await change({ size: 1_234_567.5 }, { at: new Date('2026-03-04T12:00Z') });
		for (const has_javascript of [true, false]) {
			const size = has_javascript ? 2_500_000 : 3_500_000;
			const setting: Setting = { device: 'phone', has_javascript };
			const page = await open(
				setting,
				`/events/new?customer=${customer}&workload=${workload}`,
				'de-DE',
			);
			// This is midnight in UTC, which is used until the server knows the time zone.
			await page
				.getByText(has_javascript ? 'started 31.12.2024' : 'started 01.01.2025')
				.waitFor();
			await page.getByText('More about the workload').click();
			const field = page.getByLabel('Size ($)');
			assert.equal(
				await field.inputValue(),
				has_javascript ? '1.234.567,5' : '2.500.000',
			);
			await field.fill(has_javascript ? '2,5M' : '3.500.000');
			await page.getByLabel('What happened?').fill('Größer');
			await page.getByLabel('When did it happen?').fill('2026-03-05');
			await save(page, setting);
			await page.getByText('05.03.2026').waitFor();
			assert.equal((await t.get_workload(workload)).size, size);
			await page.context().close();
		}
	});

	test('taking yourself off as the owner of something new', async () => {
		const setting: Setting = { device: 'desktop', has_javascript: true };
		const page = await open(
			setting,
			'/events/new?customer=globex&new_workload=Handed+Over',
		);
		await page.getByLabel('What happened?').fill('For Priya');
		await page.getByText('More about the workload').click();
		await page.getByText('Owners: Casey').first().click();
		await page.getByLabel('Casey').first().uncheck();
		await page.getByLabel('Priya Shah').first().check();
		const event = await save(page, setting);
		assert.deepEqual(event.workload?.owners, ['Priya Shah']);
		await page.context().close();
	});
});
