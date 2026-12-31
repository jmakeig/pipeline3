import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { Page } from 'playwright';
import { on, type TestApi } from './test_api.ts';
import {
	check_fits,
	start_test_app,
	type Setting,
	type TestApp,
} from './test_app.ts';

let app: TestApp;
let t: TestApi;
before(async () => {
	app = await start_test_app('pages');
	t = app.t;
});
after(() => app.stop());

const path_of = (page: Page) => new URL(page.url()).pathname;
/** The comments in the history, starting with the latest */
const get_comments = (page: Page) =>
	page.locator('ol > li .comment').allTextContents();

const settings: Setting[] = [
	{ device: 'phone', has_javascript: true },
	{ device: 'phone', has_javascript: false },
	{ device: 'desktop', has_javascript: true },
];

// Each test has its own browser window and changes different data, so several can run at once.
describe('pages', { concurrency: 4 }, () => {
	for (const setting of settings) {
		const name = `${setting.device}, ${setting.has_javascript ? 'with' : 'without'} JavaScript`;

		test(`an event changes the values and history (${name})`, async () => {
			const { customer, workload } = await t.start_workload(
				`Changing ${name.replace(/\W+/g, ' ')}`,
			);
			const page = await app.open(
				setting,
				`/customers/${customer}/${workload}`,
			);
			await check_fits(page);
			assert.deepEqual(await get_comments(page), ['A comment', 'Created']);
			await page
				.getByRole('main')
				.getByRole('link', { name: 'Add event', exact: true })
				.click();
			await page.getByLabel('What happened?').fill('They’re interested');
			await page.getByLabel('Stage').selectOption('Qualify');
			await page.getByText('More about the workload').click();
			await page.getByLabel('Workload’s name').fill('Data Mesh');
			await app.save(page, setting);

			await page
				.getByRole('heading', { name: 'Data Mesh', level: 1 })
				.waitFor();
			assert.match(path_of(page), /^\/customers\/changing-.*\/data-mesh$/);
			assert.match(await page.locator('dl').innerText(), /Qualify\s+since/);
			assert.deepEqual(await get_comments(page), [
				'They’re interested',
				'A comment',
				'Created',
			]);
			assert.match(
				await page.locator('ol > li').first().innerText(),
				/Name: Data Mesh[^]*Stage: Qualify/,
			);
			await check_fits(page);
			await page.context().close();
		});

		test(`the home page lists what to work on next (${name})`, async () => {
			const page = await app.open(setting, '/');
			await check_fits(page);
			const item = page.getByRole('row', { name: /Customer 360/ });
			assert.match(await item.innerText(), /Closes in \d days/);
			assert.equal(
				await page.getByRole('columnheader', { name: 'Close date' }).count(),
				setting.device === 'phone' ? 0 : 1,
			);
			assert.equal(await page.getByText('Reporting Refresh').count(), 0);
			await page.getByRole('link', { name: 'Show inactive and live' }).click();
			const live = page.getByRole('row', { name: /Reporting Refresh/ });
			assert.equal(await live.locator('.main').innerText(), 'Go live');
			await page.getByRole('link', { name: 'Hide inactive and live' }).click();
			await page.getByText('Reporting Refresh').waitFor({ state: 'detached' });
			await item.getByRole('link', { name: 'Globex' }).click();
			await page.getByRole('heading', { name: 'Globex', level: 1 }).waitFor();
			await page.context().close();
		});

		test(`searching and filtering (${name})`, async () => {
			const page = await app.open(setting, '/participants/casey');
			await page.getByRole('combobox', { name: 'Search' }).fill('wharehouse');
			await page.keyboard.press('Enter');
			await page
				.getByRole('heading', { name: 'Results for “wharehouse”' })
				.waitFor();
			await check_fits(page);
			const results = page.locator('.results li:has(.card)');
			assert.equal(await results.count(), 2);
			assert.match(await results.last().innerText(), /Initech|Acme Corp/);
			assert.equal(await page.getByText('Stalled (inactive)').count(), 1);

			if (setting.device === 'phone') await page.getByText('Filters').click();
			await page.getByRole('checkbox', { name: /^Stalled/ }).check();
			if (!setting.has_javascript) {
				await page.getByRole('button', { name: 'Show results' }).click();
				await page.getByText('Filters (1)').click();
			}
			await page.getByText('1 result', { exact: true }).waitFor();
			await page.waitForURL('**/search?q=wharehouse&stage=90');
			await check_fits(page);

			await page.getByLabel('From').first().fill('1M');
			await page.getByRole('button', { name: 'Show results' }).click();
			await page.getByText('Nothing found.').waitFor();
			assert.match(page.url(), /size_min=1000000/);
			if (setting.device === 'phone') {
				// These closed, to make space for the results.
				await page.getByText('Filters (2)').click();
			}
			assert.equal(
				await page.getByLabel('From').first().inputValue(),
				'1,000,000',
			);
			await page.getByRole('link', { name: 'Clear filters' }).click();
			await page.getByText('2 results', { exact: true }).waitFor();
			await page.context().close();
		});

		test(`the lists of customers and workloads (${name})`, async () => {
			const page = await app.open(setting, '/');
			const nav = page.getByRole('navigation', { name: 'Main' });
			await nav.getByRole('link', { name: 'Customers' }).click();
			await page
				.getByRole('heading', { name: 'Customers', level: 1 })
				.waitFor();
			assert.equal(
				await nav
					.getByRole('link', { name: 'Customers' })
					.getAttribute('aria-current'),
				'page',
			);
			await check_fits(page);
			const acme = page.getByRole('row', { name: /^Acme Corp/ });
			assert.match(await acme.innerText(), /Enterprise[^]*2$/);
			// Customers don't have these.
			assert.equal(await page.getByText('Close date').count(), 0);
			await acme.getByRole('link').click();
			await page
				.getByRole('heading', { name: 'Acme Corp', level: 1 })
				.waitFor();

			await nav.getByRole('link', { name: 'Workloads' }).click();
			await page
				.getByRole('heading', { name: 'Workloads', level: 1 })
				.waitFor();
			await check_fits(page);
			if (setting.device === 'phone') await page.getByText('Filters').click();
			await page.getByRole('checkbox', { name: /^Stalled/ }).check();
			if (!setting.has_javascript) {
				await page.getByRole('button', { name: 'Show results' }).click();
			}
			await page.waitForURL('**/workloads?stage=90');
			await page.getByText('1 workload', { exact: true }).waitFor();
			await page
				.getByRole('row', { name: /^Initech/ })
				.getByRole('link', { name: 'Warehouse Modernization' })
				.click();
			await page.waitForURL('**/customers/initech/warehouse-modernization');
			await page.context().close();
		});

		test(`the velocity report (${name})`, async () => {
			const page = await app.open(setting, '/');
			await page.getByRole('link', { name: 'Velocity' }).click();
			await page.getByRole('heading', { name: 'Sales velocity' }).waitFor();
			await check_fits(page);
			await page
				.getByRole('heading', { name: 'Qualify to Go live by quarter' })
				.waitFor();

			await page
				.getByRole('link', { name: 'Evaluate to Negotiate', exact: true })
				.click();
			await page
				.getByRole('heading', { name: 'Evaluate to Negotiate by segment' })
				.waitFor();
			await page
				.getByRole('navigation', { name: 'Compare by' })
				.getByRole('link', { name: 'Region' })
				.click();
			await page.waitForURL('**/velocity?step=3-4&compare_by=region');
			assert.match(
				await page.getByRole('row', { name: /^EMEA/ }).innerText(),
				/25\s+25\s+1$/,
			);
			await check_fits(page);

			// Choosing a filter keeps the rest of the report as it is.
			if (setting.device === 'phone') await page.getByText('Filters').click();
			await page.getByRole('checkbox', { name: /^EMEA/ }).check();
			if (!setting.has_javascript) {
				await page.getByRole('button', { name: 'Show results' }).click();
			}
			await page.waitForURL(
				'**/velocity?step=3-4&compare_by=region&region=emea',
			);
			await page.getByText('1 workload', { exact: true }).waitFor();

			const in_progress = page.locator('details.section');
			assert.equal(await in_progress.count(), 1);
			await in_progress.locator('summary').click();
			await in_progress
				.getByRole('link', { name: 'Globex / Customer 360' })
				.click();
			await page
				.getByRole('heading', { name: 'Customer 360', level: 1 })
				.waitFor();

			await page.goto('/reports/velocity?as_of=2999-01-01');
			await page.getByText('Can’t be in the future').waitFor();
			assert.equal(await page.getByLabel('As of').inputValue(), '2999-01-01');
			await page.context().close();
		});

		test(`placing an event before another on the same day (${name})`, async () => {
			const { customer, workload, change } = await t.start_workload(
				`Ordering ${name.replace(/\W+/g, ' ')}`,
			);
			await t.log({
				customer: { id: customer },
				workload: { id: workload },
				comment: 'Lunch',
				valid_time: on('2026-05-05'),
			});
			await change({ stage: 4 }, on('2026-05-06'));
			const page = await app.open(
				setting,
				`/customers/${customer}/${workload}`,
			);
			const lunch = page.locator('ol > li', { hasText: 'Lunch' });
			await lunch.getByText('Add an event here').click();
			await lunch
				.getByRole('link', { name: 'Something happened before this' })
				.click();
			assert.equal(
				await page.getByLabel('When did it happen?').inputValue(),
				'2026-05-05',
			);
			// Back then, there was no stage yet.
			assert.equal(
				await page.getByLabel('Stage').locator('option').first().innerText(),
				'Not set',
			);
			await page.getByLabel('What happened?').fill('Breakfast');
			await page.getByLabel('Stage').selectOption('Qualify');
			await app.save(page, setting);
			assert.deepEqual(await get_comments(page), [
				'A comment',
				'Lunch',
				'Breakfast',
				'A comment',
				'Created',
			]);
			assert.match(await page.locator('dl').innerText(), /Negotiate/);
			await page.context().close();
		});

		test(`changing what was true at a time (${name})`, async () => {
			const { customer, workload, change } = await t.start_workload(
				`Restating ${name.replace(/\W+/g, ' ')}`,
			);
			await change({ stage: 6, size: 100 }, on('2026-05-05'));
			await change({ size: 200 }, on('2026-05-06'));
			const page = await app.open(
				setting,
				`/customers/${customer}/${workload}`,
			);
			const event = page.locator('ol > li', { hasText: 'Stage: Go live' });
			await event.getByText('Add an event here').click();
			await event
				.getByRole('link', { name: 'Change what was true at this time' })
				.click();
			await page.getByText('More about the workload').click();
			// The size from back then, not the current one
			assert.equal(await page.getByLabel('Size ($)').inputValue(), '100');
			await page.getByLabel('Stage').selectOption('Refine');
			await page.getByLabel('What happened?').fill('It was only a plan');
			await app.save(page, setting);
			assert.equal((await t.get_workload(workload)).size, 200);
			// It never went live, so that doesn't count for velocity.
			const history = await t.api.get_stage_history(workload);
			assert.deepEqual(
				history?.map(({ stage }) => stage),
				[2],
			);
			await page.context().close();
		});
	}

	const setting: Setting = { device: 'desktop', has_javascript: true };

	test('lists fit at any width', async () => {
		const page = await app.open(
			{ device: 'desktop', has_javascript: true },
			'/workloads',
		);
		for (const path of ['/', '/customers', '/workloads', '/search']) {
			await page.goto(path);
			await page.waitForLoadState('networkidle');
			for (const width of [320, 767, 768, 1023, 1024, 1600]) {
				await page.setViewportSize({ width, height: 800 });
				await check_fits(page);
			}
		}
		await page.context().close();
	});

	test('a long list has several pages', async () => {
		for (let index = 10; index < 40; index++) {
			await t.log({
				customer: { new: { name: `Zebra ${index}` } },
				workload: null,
				customer_changes: { industry: 'education' },
			});
		}
		const page = await app.open(
			{ device: 'phone', has_javascript: true },
			'/customers?industry=education',
		);
		const names = page.locator('tbody th');
		await page.getByText('30 customers, showing 1 to 25').waitFor();
		assert.equal(await names.count(), 25);
		await page.getByRole('link', { name: 'Next' }).click();
		await page.getByText('30 customers, showing 26 to 30').waitFor();
		assert.match(page.url(), /\/customers\?industry=education&page=2$/);
		assert.equal(await names.first().innerText(), 'Zebra 35');
		assert.equal(await page.getByRole('link', { name: 'Next' }).count(), 0);
		await page.getByRole('link', { name: 'Previous' }).click();
		await page.getByText('30 customers, showing 1 to 25').waitFor();

		// Goes to the last page, and leaves out what doesn't apply to customers.
		await page.goto('/customers?industry=education&stage=3&page=99');
		assert.match(page.url(), /\/customers\?industry=education&page=2$/);
		await page.context().close();
	});

	test('assistive technology can follow the suggestions', async () => {
		const page = await app.open({ device: 'phone', has_javascript: true }, '/');
		const field = page.getByRole('combobox', { name: 'Search' });
		const list = page.getByRole('listbox', { includeHidden: true });
		// An empty list isn't valid, so there's none until there are suggestions.
		assert.equal(await list.count(), 0);
		assert.equal(await field.getAttribute('aria-controls'), null);

		await field.fill('globex');
		await list.waitFor();
		assert.equal(
			await field.getAttribute('aria-controls'),
			await list.getAttribute('id'),
		);
		await page.keyboard.press('ArrowDown');
		const chosen = page.getByRole('option', { selected: true });
		assert.equal(
			await field.getAttribute('aria-activedescendant'),
			await chosen.getAttribute('id'),
		);
		// Only the icon says that something is a workload, so it needs a label.
		await page.getByRole('option', { name: 'Workload Customer 360' }).waitFor();
		// The options are links themselves, because they can't have links in them.
		assert.equal(await chosen.getAttribute('href'), '/customers/globex');
		assert.equal(await list.locator('[role=option] a').count(), 0);

		await page.keyboard.press('Escape');
		assert.equal(await list.count(), 0);
		await page.context().close();
	});

	test('the search bar starts over on each page', async () => {
		const page = await app.open(
			{ device: 'desktop', has_javascript: true },
			'/',
		);
		const field = page.getByRole('combobox', { name: 'Search' });
		const options = page.getByRole('option');
		for (const text of ['globex', 'initech']) {
			await field.fill(text);
			await options.first().waitFor();
			await page.keyboard.press('Enter');
			await page.getByRole('heading', { name: `“${text}”` }).waitFor();
			assert.equal(await options.count(), 0);
		}
		await page.goBack();
		await page.getByRole('heading', { name: '“globex”' }).waitFor();
		assert.equal(await field.inputValue(), 'globex');

		// Typed, but never searched for
		await field.fill('acme');
		await page.getByRole('link', { name: 'Velocity' }).click();
		await page.getByRole('heading', { name: 'Sales velocity' }).waitFor();
		assert.equal(await field.inputValue(), '');
		assert.equal(await options.count(), 0);
		await page.context().close();
	});

	test('the search bar goes straight to a suggestion', async () => {
		const page = await app.open(setting, '/');
		const field = page.getByRole('combobox', { name: 'Search' });
		await field.pressSequentially('globx');
		await page.getByRole('option', { name: /^Globex Customer/ }).waitFor();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await page.getByRole('heading', { name: 'Globex', level: 1 }).waitFor();
		assert.equal(await field.inputValue(), '');

		await field.pressSequentially('fraud');
		await page.getByRole('option', { name: 'All results for “fraud”' }).click();
		await page.getByRole('heading', { name: 'Results for “fraud”' }).waitFor();
		assert.equal(await field.inputValue(), 'fraud');
		await page.context().close();
	});

	test('picking a day offers the events of that day', async () => {
		const { customer, workload, change } =
			await t.start_workload('Picking a day');
		await change({ stage: 1 }, on('2026-05-05'));
		const page = await app.open(
			setting,
			`/events/new?customer=${customer}&workload=${workload}`,
		);
		assert.equal(await page.getByLabel('When on that day?').count(), 0);
		await page.getByLabel('When did it happen?').fill('2026-05-05');
		await page
			.getByLabel('When on that day?')
			.selectOption({ label: 'Before “A comment”' });
		await page.getByLabel('What happened?').fill('Earlier');
		await app.save(page, setting);
		assert.deepEqual(await get_comments(page), [
			'A comment',
			'Earlier',
			'A comment',
			'Created',
		]);
		await page.context().close();
	});

	test('links between customers, workloads, and participants', async () => {
		const page = await app.open(setting, '/customers/acme-corp');
		await page.getByRole('link', { name: /^Workload Fraud Detection/ }).click();
		await page.getByRole('heading', { name: 'Fraud Detection' }).waitFor();
		await page.locator('dl').getByRole('link').first().click();
		await page
			.getByRole('heading', { level: 1, name: /Alex Kim|Sam Ortiz/ })
			.waitFor();
		await page.getByRole('link', { name: /^Workload Fraud Detection/ }).click();
		await page.getByRole('heading', { name: 'Fraud Detection' }).waitFor();
		await page.getByRole('link', { name: 'Acme Corp' }).click();
		await page.getByRole('heading', { name: 'Acme Corp', level: 1 }).waitFor();
		// The link at the top of the page also knows which customer it is.
		await page
			.getByRole('banner')
			.getByRole('link', { name: 'Add event' })
			.click();
		await page
			.getByRole('heading', { name: 'Add event for Acme Corp' })
			.waitFor();
		await page.context().close();
	});

	test('IDs, former labels, and events lead to the current address', async () => {
		const { customer, workload, change } = await t.start_workload('Before Co');
		await change({ name: 'Old', label: 'old' });
		const { workload_event_id } = await change({ label: 'new' });
		await t.log({
			customer: { id: customer },
			workload: null,
			customer_changes: { label: 'after-co' },
		});
		const page = await app.open(setting, '/');
		for (const [from, to] of [
			[`/customers/${customer}`, '/customers/after-co'],
			['/customers/before-co', '/customers/after-co'],
			['/customers/before-co/old?x=1', '/customers/after-co/new?x=1'],
			[`/customers/after-co/${workload}`, '/customers/after-co/new'],
			[
				`/events/${workload_event_id}`,
				`/customers/after-co/new#event_${workload_event_id}`,
			],
			[`/participants/${t.author}`, '/participants/casey'],
		] as const) {
			await page.goto(from);
			assert.equal(page.url(), new URL(to, page.url()).href, from);
		}
		for (const missing of [
			'/customers/nobody',
			'/customers/after-co/nothing',
			'/participants/nobody',
			`/events/${customer}`,
			`/events/new?customer=after-co&workload=new&before=${customer}`,
		]) {
			assert.equal((await page.goto(missing))?.status(), 404, missing);
		}
		await page.context().close();
	});
});
