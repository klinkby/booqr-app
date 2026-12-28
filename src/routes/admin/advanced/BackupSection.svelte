<script>
	import { ConfirmDialog, Icon, apiError, ErrorMessage } from '#lib';
	import { m } from '#lib/paraglide/messages.js';
	import { downloadTakeout, importSummaryRows, parseTakeoutFile } from '#lib/takeout.js';
	import { alert, card, cardSection, fileInput, label, link, sectionHeading, success } from '#lib/ui.js';
	import { useAdvancedData } from './advancedData.svelte.js';

	const advanced = useAdvancedData();

	let backupBusy = $state(false);
	let backupError = $state(null);
	let backupMessage = $state(null);
	// Restore in progress: the parsed backup document and its dry-run result.
	let restoreDoc = $state.raw(null);
	let restorePreview = $state.raw(null);
	let restoreRows = $derived(restorePreview ? importSummaryRows(restorePreview) : []);

	// Organization backup. Download and restore share one busy
	// flag and one message area so the card never shows two operations at once.
	async function runBackup(operation) {
		if (backupBusy) return;
		backupBusy = true;
		backupError = null;
		backupMessage = null;
		try {
			return await operation();
		} catch (err) {
			backupError = apiError(err);
		} finally {
			backupBusy = false;
		}
	}

	function handleBackupDownload() {
		return runBackup(async () => {
			downloadTakeout(await advanced.exportTenantTakeout());
		});
	}

	// Restore step 1: parse the chosen file and dry-run it, then open the
	// confirmation dialog with the server's preview of what would change.
	async function handleRestoreFile(event) {
		const fileInput = event.currentTarget;
		const file = fileInput.files?.[0];
		// Clear the picker so choosing the same file again fires `change` again.
		fileInput.value = '';
		if (!file) return;
		const restore = await runBackup(async () => {
			const doc = parseTakeoutFile(await file.text());
			if (!doc) {
				backupError = m.invalidBackupFile();
				return;
			}
			return { doc, preview: await advanced.importTakeout(doc, true) };
		});
		if (!restore) return;
		// Open the dialog only once no longer busy, so its buttons are enabled and can take focus.
		restoreDoc = restore.doc;
		restorePreview = restore.preview;
	}

	// Restore step 2: the admin confirmed — run the real import.
	function handleRestoreConfirm() {
		if (!restoreDoc) return;
		return runBackup(async () => {
			try {
				await advanced.importTakeout(restoreDoc, false);
				backupMessage = m.backupRestored();
			} finally {
				closeRestore();
			}
		});
	}

	// Drop the parsed document as soon as the dialog closes — it holds PII.
	function closeRestore() {
		restoreDoc = null;
		restorePreview = null;
	}

	const entityLabels = {
		users: () => m.takeoutUsers(),
		locations: () => m.navLocations(),
		services: () => m.navServices(),
		bookings: () => m.takeoutBookings(),
		calendar: () => m.takeoutCalendar(),
	};
</script>

<!-- Organization backup: download, or restore via a dry-run preview and a confirmation dialog. -->
<section aria-labelledby="backup-heading">
	<h2 id="backup-heading" class="{sectionHeading} mb-4">{m.backupHeading()}</h2>
	<div class={card}>
		<div class="{cardSection} space-y-4">
			{#if backupMessage}
				<div role="status" aria-live="polite" class={success}>{backupMessage}</div>
			{/if}
			{#if backupError}
				<div role="alert" aria-live="assertive" class={alert}><ErrorMessage error={backupError} /></div>
			{/if}
			<p class="flex items-center gap-1 text-sm text-gray-500">
				<Icon name="download" />
				<button
					type="button"
					class="{link} disabled:opacity-50"
					onclick={handleBackupDownload}
					disabled={backupBusy}
					aria-busy={backupBusy}
					aria-describedby="backup-download-rest"
				>
					{m.download()}
				</button>
				<span id="backup-download-rest">{m.backupDownloadRest()}</span>
			</p>
			<div>
				<label for="restore-backup" class={label}>{m.restoreBackupLabel()}</label>
				<input
					id="restore-backup"
					name="restore-backup"
					type="file"
					accept="application/json,.json"
					class={fileInput}
					disabled={backupBusy}
					onchange={handleRestoreFile}
				/>
			</div>
		</div>
	</div>
</section>

<ConfirmDialog
	open={!!restorePreview}
	title={m.restoreBackupTitle()}
	message={m.restoreBackupMessage()}
	confirmLabel={m.restore()}
	loading={backupBusy}
	onconfirm={handleRestoreConfirm}
	oncancel={closeRestore}
>
	<table class="w-full text-sm">
		<caption class="sr-only">{m.restoreBackupTitle()}</caption>
		<thead>
			<tr class="text-gray-500">
				<td></td>
				<th scope="col" class="py-2 text-right font-semibold">{m.importCreated()}</th>
				<th scope="col" class="py-2 text-right font-semibold">{m.importMatched()}</th>
				<th scope="col" class="py-2 text-right font-semibold">{m.importSkipped()}</th>
			</tr>
		</thead>
		<tbody class="divide-y divide-gray-900/10 text-gray-900">
			{#each restoreRows as row (row.key)}
				<tr>
					<th scope="row" class="py-2 text-left font-semibold">{entityLabels[row.key]()}</th>
					<td class="py-2 text-right tabular-nums">{row.created}</td>
					<td class="py-2 text-right tabular-nums">{row.matched}</td>
					<td class="py-2 text-right tabular-nums">{row.skipped}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if restorePreview?.warnings?.length}
		<ul class="mt-4 list-disc pl-5 text-xs text-gray-700">
			{#each restorePreview.warnings as warning, i (i)}
				<li>{warning.message}</li>
			{/each}
		</ul>
	{/if}
</ConfirmDialog>
