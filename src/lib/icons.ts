// From Tabler Icons (https://tabler.io/icons), whose license is in assets/tabler_icons_license.txt.
// Each is a list of lines in a square of 24 by 24. To add one, copy the "d" of its paths.
export const icons = {
	/** pipeline: the app itself, also in assets/favicon.svg */
	pipeline: [
		'M3 4h8',
		'M4 4v5a6 6 0 0 0 6 6h3a1 1 0 0 1 1 1v4',
		'M10 4v4a1 1 0 0 0 1 1h3a6 6 0 0 1 6 6v5',
		'M13 20h8',
		'M12 9v6',
	],
	/** building-store */
	customer: [
		'M3 21l18 0',
		'M3 7v1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1h-18l2 -4h14l2 4',
		'M5 21l0 -10.15',
		'M19 21l0 -10.15',
		'M9 21v-4a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v4',
	],
	/** truck-loading */
	workload: [
		'M2 3h1a2 2 0 0 1 2 2v10a2 2 0 0 0 2 2h15',
		'M9 9a3 3 0 0 1 3 -3h4a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-4a3 3 0 0 1 -3 -3l0 -2',
		'M7 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
		'M16 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
	],
	/** user */
	participant: [
		'M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0',
		'M5 19a4 4 0 0 1 4 -4h6a4 4 0 0 1 4 4a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2',
	],
	/** timeline-event-text: a comment at a point in time */
	event: [
		'M10 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
		'M10 20h-6',
		'M14 20h6',
		'M12 15l-2 -2h-3a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h10a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-3l-2 2',
		'M9 6h6',
		'M9 9h3',
	],
	/** timeline-event-plus */
	add_event: [
		'M10 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
		'M10 20h-6',
		'M14 20h6',
		'M12 15l-2 -2h-3a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h10a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-3l-2 2',
		'M10 8h4',
		'M12 6v4',
	],
	/** stopwatch: how long the stages take */
	velocity: [
		'M5 13a7 7 0 1 0 14 0a7 7 0 0 0 -14 0',
		'M14.5 10.5l-2.5 2.5',
		'M17 8l1 -1',
		'M14 3h-4',
	],
};

export type IconName = keyof typeof icons;
