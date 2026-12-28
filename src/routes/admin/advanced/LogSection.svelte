<script>
	import { apiError, PaginatedTable, UserName } from '#lib';
	import { DateUtils } from '#lib/dateUtils.js';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { useLogData } from './logData.svelte.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { useUserNames } from '#lib/userNames.svelte.js';
	import { input, labelInline, link, sectionHeading } from '#lib/ui.js';

	const columns = [
		{ key: 'timestamp', label: m.labelTime() },
		{ key: 'action', label: m.labelAction() },
		{ key: 'entity', label: m.labelEntity() },
		{ key: 'userId', label: m.labelUser() },
	];

	// Action names as recorded by the API's ActivityRecorder (its method names).
	// Unknown values fall through untranslated.
	const actionLabels = new Map([
		['Add', m.activityActionAdd],
		['Update', m.activityActionUpdate],
		['Delete', m.activityActionDelete],
		['ChangeRole', m.activityActionChangeRole],
		['Import', m.activityActionImport],
		['Export', m.activityActionExport],
	]);

	// Entities (the API's type names) that have an admin detail page (a booking's is
	// its appointment panel on the plan calendar).
	const entityRoutes = new Map([
		['User', 'contacts'],
		['Service', 'services'],
		['Location', 'locations'],
		['Booking', 'plan'],
	]);

	// `?from=YYYY-MM-DD` (local date) drives the query; a missing or
	// impossible date (e.g. 2026-02-31) falls back to today.
	let fromMidnight = $derived(
		DateUtils.parseLocalDate(page.url.searchParams.get('from')) ??
			DateUtils.parseLocalDate(DateUtils.toLocalDate(new Date())),
	);
	let fromDate = $derived(DateUtils.toLocalDate(fromMidnight));

	// Local midnight of the picked date, sent to the API as UTC.
	const log = useLogData(() => fromMidnight.toISOString());
	const userNames = useUserNames(() => log.items.map((a) => a.userId));

	let error = $derived(log.error ? apiError(log.error) : null);

	// A deleted booking has no appointment to open, so none of its rows link.
	let deletedBookingIds = $derived(
		new Set(log.items.filter((a) => a.entity === 'Booking' && a.action === 'Delete').map((a) => a.entityId)),
	);

	function handleDateChange(event) {
		const value = event.currentTarget.value;
		if (!DateUtils.parseLocalDate(value)) return;
		goto(resolve(`admin/advanced?from=${value}`), { replace: true, reset: false });
	}
</script>

<section aria-labelledby="log-heading">
	<h2 id="log-heading" class="{sectionHeading} mb-4">{m.titleLog()}</h2>
	{#snippet cellContent(column, row)}
		{#if column.key === 'timestamp'}
			<time datetime={row.timestamp}>{DateUtils.formatDateTime(row.timestamp, getLocale())}</time>
		{:else if column.key === 'action'}
			{actionLabels.get(row.action)?.() ?? row.action}
		{:else if column.key === 'entity'}
			{@const deleted = row.entity === 'Booking' && deletedBookingIds.has(row.entityId)}
			{@const route = !deleted && entityRoutes.get(row.entity)}
			{@const text = `${row.entity}(${row.entityId})`}
			{#if route}
				<a href={resolve(`admin/${route}/${row.entityId}`)} class={link}>{text}</a>
			{:else}
				{text}
			{/if}
		{:else if column.key === 'userId'}
			<UserName id={row.userId} name={userNames.name(row.userId) || row.userId} />
		{:else}
			{row[column.key]}
		{/if}
	{/snippet}
	<div class="mb-4 flex items-center justify-end gap-2">
		<label class={labelInline} for="log-from">{m.labelFrom()}</label>
		<div>
			<input class={input} id="log-from" name="from" type="date" value={fromDate} onchange={handleDateChange} />
		</div>
	</div>
	<PaginatedTable
		{columns}
		rows={log.items}
		isLoading={log.isLoading}
		{error}
		hasPreviousPage={log.hasPreviousPage}
		hasNextPage={log.hasNextPage}
		onnextpage={log.nextPage}
		onpreviouspage={log.previousPage}
		{cellContent}
		caption={m.titleLog()}
	/>
</section>
