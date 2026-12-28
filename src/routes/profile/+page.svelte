<script>
	import { auth, ContactFields, Form, Icon, apiError, ErrorMessage } from '#lib';
	import { DateUtils } from '#lib/dateUtils.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { useProfileData } from './profileData.svelte.js';
	import { m } from '#lib/paraglide/messages.js';
	import { alert, cardSection, input, label, link, sectionHeading, success } from '#lib/ui.js';
	import { duplicateBookingPath, rescheduleBookingPath } from '#lib/bookingWizard.js';
	import { downloadTakeout } from '#lib/takeout.js';

	// Each booking links to its details on the staff plan calendar.
	const appointmentHref = (event) => resolve(`/admin/plan/${event.id}`);

	// Lazy-load the calendar (and its heavy `@event-calendar/core` dependency) so it
	// splits into its own chunk instead of the shared bundle. Import the component's
	// own module directly — not the `#lib` barrel — or the bundler can't split it out.
	let ListCalendar = $state(null);
	onMount(async () => {
		ListCalendar = (await import('#lib/components/ListCalendar.svelte')).default;
	});

	const profile = useProfileData();

	let name = $state('');
	let phone = $state('');
	let email = $state('');
	let error = $state(null);
	let loading = $state(false);
	let initialized = $state(false);
	let successMessage = $state(null);
	let bookingError = $state(null);
	let bookingMessage = $state(null);
	let cancelling = $state(false);
	let copyingFeed = $state(false);
	let feedError = $state(null);
	let feedMessage = $state(null);
	let exporting = $state(false);
	let exportError = $state(null);

	// Auth guard: redirect unauthenticated users
	$effect(() => {
		if (!auth.isLoggedIn) {
			goto(resolve('login?returnUrl=/profile'));
		}
	});

	// Populate form fields once when cached (or freshly fetched) data arrives.
	// Guard prevents re-initialising if the mutation triggers a background refetch.
	$effect(() => {
		if (profile.user && !initialized) {
			name = profile.user.name || '';
			phone = profile.user.phone || '';
			email = profile.user.email;
			initialized = true;
		}
	});

	async function handleSubmit() {
		error = null;
		successMessage = null;
		loading = true;
		try {
			await profile.saveProfile({ name, phone });
			successMessage = m.profileUpdated();
		} catch (err) {
			error = apiError(err);
		} finally {
			loading = false;
		}
	}

	function handleBookNew() {
		goto(resolve('/'));
	}

	function handleMoveEvent(event) {
		goto(resolve(rescheduleBookingPath({ id: event.id, ...event.extendedProps })));
	}

	function handleDuplicateEvent(event) {
		goto(resolve(duplicateBookingPath(event.extendedProps)));
	}

	async function handleCancelEvent(event) {
		// ListCalendar fires this without awaiting and closes its menu immediately,
		// so guard against a second cancel landing before the first settles.
		if (cancelling) return;
		cancelling = true;
		bookingError = null;
		bookingMessage = null;
		try {
			await profile.cancelBooking(event.id);
			bookingMessage = m.bookingCancelled();
		} catch (err) {
			bookingError = apiError(err);
		} finally {
			cancelling = false;
		}
	}

	// Copy the signed calendar feed link to the clipboard. Where supported, the
	// clipboard write starts synchronously with a promised payload so Safari
	// keeps the click's user activation while the link is still being fetched.
	async function handleCopyFeedLink() {
		if (copyingFeed) return;
		copyingFeed = true;
		feedError = null;
		feedMessage = null;
		const linkPromise = profile.getCalendarFeedLink();
		try {
			if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
				const blob = linkPromise.then((link) => new Blob([link.url], { type: 'text/plain' }));
				await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
			} else {
				await navigator.clipboard.writeText((await linkPromise).url);
			}
			const { expires } = await linkPromise;
			feedMessage = m.calendarFeedLinkCopied({ date: DateUtils.formatMediumDate(expires, getLocale()) });
		} catch (err) {
			// Report the API failure rather than the clipboard's generic rejection.
			feedError = apiError(
				await linkPromise.then(
					() => err,
					(apiErr) => apiErr,
				),
			);
		} finally {
			copyingFeed = false;
		}
	}

	// GDPR takeout: the user's own data document.
	async function handleExport() {
		if (exporting) return;
		exporting = true;
		exportError = null;
		try {
			downloadTakeout(await profile.exportMyTakeout());
		} catch (err) {
			exportError = apiError(err);
		} finally {
			exporting = false;
		}
	}
</script>

{#snippet calendarIcon()}
	<svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
		<path
			d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
			stroke-width="1.5"
			stroke-linecap="round"
			stroke-linejoin="round"
		></path>
	</svg>
{/snippet}

{#if auth.isLoggedIn}
	<div>
		{#if profile.isLoading}
			<div role="status" aria-live="polite">
				<p class="text-sm text-gray-500">{m.loading()}</p>
			</div>
		{:else if profile.error}
			<div role="alert" aria-live="assertive" class={alert}>
				<ErrorMessage error={apiError(profile.error)} />
			</div>
		{:else}
			<!-- Calendar takes the remaining width on the left; the profile form is a
			     fixed narrower pane on the right. Stacks (calendar first) on mobile. -->
			<div class="flex flex-col gap-6 lg:flex-row lg:gap-16">
				<!-- Section 1: Bookings List Calendar -->
				<section class="min-w-0 flex-1" aria-labelledby="bookings-heading">
					<h2 id="bookings-heading" class="{sectionHeading} mb-4">{m.myBookings()}</h2>
					{#if bookingMessage}
						<div role="status" aria-live="polite" class="{success} mb-4">{bookingMessage}</div>
					{/if}
					{#if bookingError}
						<div role="alert" aria-live="assertive" class="{alert} mb-4"><ErrorMessage error={bookingError} /></div>
					{/if}
					{#if ListCalendar}
						<ListCalendar
							events={profile.bookingEvents}
							onBookNew={handleBookNew}
							onMoveEvent={handleMoveEvent}
							onCancelEvent={handleCancelEvent}
							onDuplicateEvent={handleDuplicateEvent}
							eventHref={auth.isEmployee ? appointmentHref : undefined}
						/>
					{:else}
						<p role="status" class="p-4 text-sm text-gray-500">{m.loading()}</p>
					{/if}
					<!-- Calendar feed: same inline-action pattern and card-padding inset as
					     the GDPR export line. -->
					<p class="{cardSection} flex items-center gap-1 text-sm text-gray-500">
						{@render calendarIcon()}
						<button
							type="button"
							class="{link} disabled:opacity-50"
							onclick={handleCopyFeedLink}
							disabled={copyingFeed}
							aria-busy={copyingFeed}
							aria-describedby="calendar-feed-rest"
						>
							{m.copy()}
						</button>
						<span id="calendar-feed-rest">{m.calendarFeedLinkRest()}</span>
					</p>
					{#if feedMessage}
						<div role="status" aria-live="polite" class="{success} mt-2">{feedMessage}</div>
					{/if}
					{#if feedError}
						<div role="alert" aria-live="assertive" class="{alert} mt-2"><ErrorMessage error={feedError} /></div>
					{/if}
				</section>

				<!-- Right pane (fixed, narrower): profile form, GDPR export. -->
				<div class="lg:w-80 lg:shrink-0">
					<section aria-labelledby="profile-heading">
						<h2 id="profile-heading" class="{sectionHeading} mb-4">{m.legendEditProfile()}</h2>
						<div>
							<!-- Success message -->
							{#if successMessage}
								<div role="status" aria-live="polite" class="{success} mb-4">{successMessage}</div>
							{/if}

							<Form
								card
								legend={m.legendEditProfile()}
								{error}
								{loading}
								submitLabel={m.update()}
								onsubmit={handleSubmit}
							>
								<div class="{cardSection} space-y-4">
									<ContactFields bind:name bind:phone>
										<!-- Email: read-only display -->
										<div>
											<label for="email" class={label}> {m.labelEmail()} </label>
											<input
												id="email"
												name="email"
												type="email"
												disabled
												bind:value={email}
												class={input}
												title={m.emailCannotBeChanged()}
											/>
										</div>
									</ContactFields>
								</div>
							</Form>
						</div>
					</section>

					{#if exportError}
						<div role="alert" aria-live="assertive" class="{alert} mt-4"><ErrorMessage error={exportError} /></div>
					{/if}
					<!-- Inset by the card's own padding so the line aligns with the fields
				     above. It's an action, so the link-styled word is a <button>; the
				     rest of the sentence describes it for assistive tech. -->
					<p class="{cardSection} flex items-center gap-1 text-sm text-gray-500">
						<Icon name="download" />
						<button
							type="button"
							class="{link} disabled:opacity-50"
							onclick={handleExport}
							disabled={exporting}
							aria-busy={exporting}
							aria-describedby="export-my-data-rest"
						>
							{m.download()}
						</button>
						<span id="export-my-data-rest">{m.exportMyDataRest()}</span>
					</p>
				</div>
			</div>
		{/if}
	</div>
{/if}
