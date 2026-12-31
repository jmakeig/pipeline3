import { is_id, is_label, to_label } from './labels.ts';
import type {
	NewEvent,
	NewParticipant,
	SetChange,
	ValidTime,
} from './pipeline_api.ts';
import type { Issue } from './result.ts';

// The rules that don't need a database, for any implementation to use

const max_amount = 999_999_999_999;

function is_blank(value: string | null | undefined): boolean {
	return !value?.trim();
}

export function is_date(value: string): boolean {
	const date = new Date(`${value}T00:00:00Z`);
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		!Number.isNaN(date.getTime()) &&
		date.toISOString().startsWith(value)
	);
}

function is_time_zone(value: string): boolean {
	try {
		new Intl.DateTimeFormat('en', { timeZone: value });
		return value !== '';
	} catch {
		return false;
	}
}

type Check = (is_valid: boolean, field: string, message: string) => void;

function collect(run: (check: Check) => void): Issue[] {
	const issues: Issue[] = [];
	run((is_valid, field, message) => {
		if (!is_valid) issues.push({ field, message });
	});
	return issues;
}

function check_new_name(
	check: Check,
	field: string,
	{ name, label }: { name?: string | null; label?: string },
): void {
	if (label !== undefined) {
		check(
			is_label(label),
			`${field}.label`,
			'Use only lowercase letters, digits, and single hyphens',
		);
	} else if (!is_blank(name)) {
		check(
			is_label(to_label(name!)),
			`${field}.label`,
			'Enter a label, because one can’t be made from this name',
		);
	}
}

function check_amount(
	check: Check,
	field: string,
	amount: number | null | undefined,
): void {
	if (typeof amount !== 'number') return;
	check(
		amount >= 0 && amount <= max_amount,
		field,
		`Enter an amount from 0 to ${max_amount.toLocaleString('en-US')}`,
	);
}

function check_set(
	check: Check,
	field: string,
	change: SetChange | undefined,
): void {
	const added = new Set(change?.add);
	check(
		!change?.remove?.some((member) => added.has(member)),
		field,
		'The same item can’t be both added and removed',
	);
}

function check_participants(
	check: Check,
	field: string,
	change: SetChange | undefined,
): void {
	check_set(check, field, change);
	check(
		[...(change?.add ?? []), ...(change?.remove ?? [])].every(is_id),
		field,
		'Choose an existing participant',
	);
}

function check_valid_time(check: Check, valid_time: ValidTime): void {
	if ('at' in valid_time) {
		check(
			!Number.isNaN(valid_time.at.getTime()),
			'valid_time',
			'Enter a valid time',
		);
	} else if ('date' in valid_time) {
		check(is_date(valid_time.date), 'valid_time', 'Enter a valid date');
	}
}

export function validate_new_event(input: NewEvent): Issue[] {
	return collect((check) => {
		const { customer, workload, customer_changes, workload_changes } = input;
		check(!is_blank(input.comment), 'comment', 'Enter a comment');
		check(is_time_zone(input.time_zone), 'time_zone', 'Unknown time zone');
		if (input.valid_time) check_valid_time(check, input.valid_time);

		if ('new' in customer) {
			check(!is_blank(customer.new.name), 'customer.name', 'Enter a name');
			check_new_name(check, 'customer', customer.new);
			check(
				workload === null || 'new' in workload,
				'workload',
				'A new customer can’t have an existing workload',
			);
		}
		if (workload && 'new' in workload) {
			check(
				workload.new.name === null || !is_blank(workload.new.name),
				'workload.name',
				'Enter a name, or leave it out',
			);
			check(
				workload.new.label === undefined || workload.new.name !== null,
				'workload.label',
				'A workload needs a name to have a label',
			);
			check_new_name(check, 'workload', workload.new);
		}

		if (customer_changes) {
			const { name, label } = customer_changes;
			const field = 'customer_changes';
			check(
				!('new' in customer) || (name === undefined && label === undefined),
				`${field}.name`,
				'A new customer already has a name',
			);
			check(
				name === undefined || !is_blank(name),
				`${field}.name`,
				'A customer must have a name',
			);
			if (label !== undefined) check_new_name(check, field, { label });
			check_amount(
				check,
				`${field}.lifetime_value`,
				customer_changes.lifetime_value,
			);
			check_set(check, `${field}.cohorts`, customer_changes.cohorts);
			check_participants(check, `${field}.owners`, customer_changes.owners);
			check_participants(
				check,
				`${field}.collaborators`,
				customer_changes.collaborators,
			);
		}

		if (workload_changes) {
			const { name, label, close_date } = workload_changes;
			const field = 'workload_changes';
			check(workload !== null, field, 'Choose a workload to change');
			check(
				!(workload && 'new' in workload) ||
					(name === undefined && label === undefined),
				`${field}.name`,
				'Name a new workload when creating it',
			);
			check(
				name === undefined || name === null || !is_blank(name),
				`${field}.name`,
				'Enter a name, or clear it',
			);
			check(
				name !== null || label === undefined,
				`${field}.label`,
				'A workload needs a name to have a label',
			);
			if (label !== undefined) check_new_name(check, field, { label });
			check(
				typeof close_date !== 'string' || is_date(close_date),
				`${field}.close_date`,
				'Enter a valid date',
			);
			check_amount(check, `${field}.size`, workload_changes.size);
			check_set(check, `${field}.competitors`, workload_changes.competitors);
			check_set(
				check,
				`${field}.source_environments`,
				workload_changes.source_environments,
			);
			check_participants(check, `${field}.owners`, workload_changes.owners);
			check_participants(
				check,
				`${field}.collaborators`,
				workload_changes.collaborators,
			);
		}
	});
}

export function validate_new_participant(input: NewParticipant): Issue[] {
	return collect((check) => {
		check(
			/^[^\s@]+@[^\s@]+$/.test(input.email.trim()),
			'email',
			'Enter a valid email address',
		);
		check(!is_blank(input.name), 'name', 'Enter a name');
		check(
			is_label(input.label ?? to_label(input.email.split('@')[0]!)),
			'label',
			'Use only lowercase letters, digits, and single hyphens',
		);
	});
}
