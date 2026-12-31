interface Labeled {
	id: string;
	label: string | null;
}

/** What identifies something in a URL: its label or, if it doesn't have one, its ID */
export function get_url_name(entity: Labeled): string {
	return entity.label ?? entity.id;
}

export function get_customer_url(customer: Labeled): string {
	return `/customers/${get_url_name(customer)}`;
}

export function get_workload_url(customer: Labeled, workload: Labeled): string {
	return `${get_customer_url(customer)}/${get_url_name(workload)}`;
}

export function get_participant_url(participant: Labeled): string {
	return `/participants/${get_url_name(participant)}`;
}

/** The page with the timeline that an event is in */
export function get_event_page_url({
	customer,
	workload,
}: {
	customer: Labeled;
	workload: Labeled | null;
}): string {
	return workload
		? get_workload_url(customer, workload)
		: get_customer_url(customer);
}

export function get_search_url(text: string): string {
	return `/search?${new URLSearchParams({ q: text })}`;
}

/** The ID of an event's element in a timeline */
export function get_event_anchor(id: string): string {
	return `event_${id}`;
}

export function get_new_event_url(params: {
	customer?: string;
	workload?: string;
	new_customer?: string;
	new_workload?: string;
	about?: 'customer';
	/** The ID of an event on the same day that the new one goes before */
	before?: string;
	/** The ID of an event that the new one has the same valid time as */
	same_as?: string;
}): string {
	return `/events/new?${new URLSearchParams(params)}`;
}
