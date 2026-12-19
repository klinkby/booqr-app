<script>
	import { PaginatedTable } from '#lib';
	import { auth } from '#lib/auth.svelte.js';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { useContactsData } from './contactsData.svelte.js';
	import ContactsFilterForm from './ContactsFilterForm.svelte';
	import { roleLabel } from './roleLabel.js';
	import { m } from '#lib/paraglide/messages.js';
	import { formatPhone, telHref } from '#lib/phone.js';
	import { buttonSecondary, iconButtonSecondary, link, menuItem } from '#lib/ui.js';

	const columns = [
		{ key: 'name', label: m.labelName() },
		{ key: 'phone', label: m.labelPhone() },
		{ key: 'role', label: m.labelRole(), hideOnMobile: true },
	];

	let showFilters = $state(false);
	let nameFilter = $state('');
	let debouncedNameFilter = $state('');
	let selectedRole = $state('');

	$effect(() => {
		const name = nameFilter;
		const timeoutId = setTimeout(() => {
			debouncedNameFilter = name;
		}, 500);
		return () => clearTimeout(timeoutId);
	});

	const contacts = useContactsData(() => ({
		name: debouncedNameFilter,
		roles: selectedRole ? [selectedRole] : [],
	}));

	// Employees book on a contact's behalf by starting the customer wizard with
	// `?customer=`; the confirm step sends it as the booking's `customerId`.
	function bookHref(row) {
		return `${resolve('/')}?customer=${encodeURIComponent(row.id)}`;
	}

	// The name cell describes the row's "Book" link, so screen readers announce
	// which contact it books for (WCAG 2.4.4) without extra UI copy.
	function nameId(row) {
		return `contact-name-${row.id}`;
	}

	function handleEdit(row) {
		goto(resolve(`admin/contacts/${row.id}`));
	}

	function handleDelete(row) {
		return contacts.deleteContact(row.id);
	}

	// Never offer to delete the signed-in user's own account.
	function canDelete(row) {
		return String(row.id) !== String(auth.userId);
	}

	function contactName(row) {
		return row.name || row.email;
	}

	function handleCreate() {
		goto(resolve('admin/contacts/new'));
	}

	function toggleFilters() {
		showFilters = !showFilters;
	}

	// "/" opens the filter (or refocuses its Find field), like many sites' search. Ignored while
	// typing in a field, with modifier keys, or while a modal dialog is open.
	function handleShortcut(event) {
		if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
		const target = event.target;
		if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) {
			return;
		}
		if (document.querySelector('dialog[open]')) return;
		event.preventDefault();
		if (showFilters) document.getElementById('filter-name')?.focus();
		else showFilters = true;
	}

	function setRole(role) {
		selectedRole = role;
	}
</script>

<svelte:window onkeydown={handleShortcut} />

<div>
	{#snippet cellContent(column, row)}
		{#if column.key === 'name'}
			<!-- The name links to the contact's upcoming appointments; the id is kept for the Book item's aria-describedby. -->
			<a href={resolve(`admin/contacts/${row.id}/bookings`)} id={nameId(row)} class={link}>{contactName(row)}</a>
		{:else if column.key === 'phone'}
			{#if row.phone}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- tel: URI, not app navigation -->
				<a href={telHref(row.phone)} class={link}>{formatPhone(row.phone)}</a>
			{/if}
		{:else if column.key === 'role'}
			{roleLabel(row.role)}
		{:else}
			{row[column.key]}
		{/if}
	{/snippet}
	{#snippet rowActions(row)}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- bookHref() is built from resolve(); a query string is appended after -->
		<a href={bookHref(row)} role="menuitem" class={menuItem} aria-describedby={nameId(row)}>{m.bookNewAppointment()}</a>
	{/snippet}
	<div class="mb-4 flex justify-between items-center">
		<button class={buttonSecondary} onclick={handleCreate} type="button">{m.createContact()}</button>
		<div class="relative">
			<button
				aria-controls="contacts-filter-panel"
				aria-expanded={showFilters}
				aria-keyshortcuts="/"
				aria-label={m.toggleContactFilters()}
				class={iconButtonSecondary}
				onclick={toggleFilters}
				title={`${m.toggleContactFilters()} (/)`}
				type="button"
			>
				<svg class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
					<path
						d="M3.75 5.25h16.5l-6.15 7.38v5.62l-4.2 2.1v-7.72L3.75 5.25Z"
						stroke-width="1.5"
						stroke-linecap="round"
						stroke-linejoin="round"
					></path>
				</svg>
			</button>
			{#if showFilters}
				<div
					class="absolute right-0 top-full z-10 mt-2 w-72 rounded-xl bg-white p-4 shadow-lg ring-1 ring-gray-900/5"
					id="contacts-filter-panel"
				>
					<ContactsFilterForm
						bind:name={nameFilter}
						role={selectedRole}
						onrolechange={setRole}
						onsubmit={() => {
							debouncedNameFilter = nameFilter;
							showFilters = false;
						}}
					/>
				</div>
			{/if}
		</div>
	</div>
	<PaginatedTable
		{columns}
		rows={contacts.items}
		isLoading={contacts.isLoading}
		hasPreviousPage={contacts.hasPreviousPage}
		hasNextPage={contacts.hasNextPage}
		onnextpage={contacts.nextPage}
		onpreviouspage={contacts.previousPage}
		onedit={handleEdit}
		ondelete={auth.isAdmin ? handleDelete : undefined}
		rowName={contactName}
		{canDelete}
		{cellContent}
		{rowActions}
		caption={m.titleContacts()}
	/>
</div>
