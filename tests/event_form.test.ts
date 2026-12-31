import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	parse_event_form,
	type EventTarget,
	type FormValues,
} from '../src/lib/server/forms/event_form.ts';

const existing: EventTarget = {
	customer: 'customer-id',
	workload: 'workload-id',
	is_about_workload: true,
};
const new_customer: EventTarget = {
	customer: null,
	workload: null,
	is_about_workload: true,
};

const parse = (values: FormValues, target = existing, locale = 'en-US') =>
	parse_event_form(values, target, { author: 'author-id', locale });

/** The changes that were found, without those that are undefined */
function get_changes(values: FormValues): object {
	const { workload_changes, customer_changes } = parse(values).input;
	return JSON.parse(
		JSON.stringify({ ...customer_changes, ...workload_changes }),
	);
}

test('untouched fields are not changes', () => {
	assert.deepEqual(
		get_changes({
			'workload_changes.stage': [''],
			'original:workload_changes.size': ['400,000'],
			'workload_changes.size': ['400,000'],
			'original:workload_changes.close_date': [''],
			'workload_changes.close_date': [''],
			'original:workload_changes.name': ['Fraud'],
			'workload_changes.name': ['Fraud'],
			'original:workload_changes.owners': ['a', 'b'],
			'workload_changes.owners': ['b', 'a'],
		}),
		{},
	);
});

test('emptied fields are cleared, and changed ones are set', () => {
	assert.deepEqual(
		get_changes({
			'workload_changes.stage': ['3'],
			'customer_changes.segment': ['-'],
			'original:workload_changes.size': ['400,000'],
			'workload_changes.size': [''],
			'original:workload_changes.close_date': ['2026-01-01'],
			'workload_changes.close_date': ['2026-02-01'],
			'original:workload_changes.owners': ['a', 'b'],
			'workload_changes.owners': ['b', 'c'],
			'original:workload_changes.competitors': ['x'],
		}),
		{
			segment: null,
			stage: 3,
			size: null,
			close_date: '2026-02-01',
			owners: { add: ['c'], remove: ['a'] },
			competitors: { add: [], remove: ['x'] },
		},
	);
});

test('clearing a workload’s name ignores its label', () => {
	assert.deepEqual(
		get_changes({
			'original:workload_changes.name': ['Fraud'],
			'workload_changes.name': [''],
			'original:workload_changes.label': ['fraud'],
			'workload_changes.label': [''],
		}),
		{ name: null },
	);
});

test('reports an amount that can’t be read', () => {
	const { issues } = parse({ 'workload_changes.size': ['a lot'] });
	assert.deepEqual(
		issues.map(({ field }) => field),
		['workload_changes.size'],
	);
});

test('a new customer’s event is about its workload or only the customer', () => {
	const values: FormValues = {
		'customer.name': [' Hooli '],
		'customer.label': [''],
		'workload.name': [''],
		'workload_changes.stage': ['1'],
	};
	const about_workload = parse(
		{ ...values, about: ['workload'] },
		new_customer,
	);
	assert.deepEqual(about_workload.input.customer, {
		new: { name: 'Hooli', label: undefined },
	});
	assert.deepEqual(about_workload.input.workload, {
		new: { name: null, label: undefined },
	});
	assert.equal(about_workload.input.workload_changes?.stage, 1);

	const about_customer = parse(
		{ ...values, about: ['customer'] },
		new_customer,
	);
	assert.equal(about_customer.input.workload, null);
	assert.equal(about_customer.input.workload_changes, undefined);
});

test('the author never comes from the form', () => {
	assert.equal(parse({ author: ['someone-else'] }).input.author, 'author-id');
});

test('amounts are read in the locale they were shown in', () => {
	const get_size = (text: string, locale: string) =>
		parse(
			{
				'original:workload_changes.size': ['400.000'],
				'workload_changes.size': [text],
			},
			existing,
			locale,
		);
	assert.equal(
		get_size('450.000', 'de-DE').input.workload_changes?.size,
		450_000,
	);
	// The same amount as before
	assert.equal(
		get_size('400000', 'de-DE').input.workload_changes?.size,
		undefined,
	);
	assert.match(
		get_size('450,000', 'de-DE').issues[0]!.message,
		/250\.000 or 1,5M/,
	);
});
