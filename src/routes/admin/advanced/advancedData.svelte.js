import { DataTakeoutService, SettingsService } from '#lib/api/index.js';
import { queryKeys } from '#lib/queryKeys.js';
import { fetchResource, useResourceMutation } from '#lib/resourceQuery.svelte.js';
import { useQueryClient } from '@tanstack/svelte-query';

/** Route-local data hook for the advanced settings page: booking step, organization backup and restore. */
export function useAdvancedData() {
	// Backup download and restore both touch the cache (see the methods below).
	const queryClient = useQueryClient();

	// Saving the booking step refreshes the setting and the activity log, as the save is logged there too.
	const updateBookingStep = useResourceMutation([queryKeys.settings.all, queryKeys.activities.all], (body) =>
		SettingsService.updateSettings(body),
	);

	return {
		updateBookingStep,
		// Organization backup: always fetched fresh and never cached — it holds PII
		// and must reflect the current state. The API logs the export, and the log
		// is on the same page, so it refetches; not awaited, so the download never
		// waits for or fails with the log.
		exportTenantTakeout: async () => {
			const doc = await fetchResource(() => DataTakeoutService.exportTenantTakeout());
			queryClient.invalidateQueries({ queryKey: queryKeys.activities.all });
			return doc;
		},
		// Restore a backup. A dry run only reports what would change. A real
		// import can touch every resource, so it invalidates the whole cache
		// rather than one key and resolves only after the refetch has settled.
		importTakeout: async (doc, dryRun) => {
			const result = await fetchResource(() => DataTakeoutService.importTakeout(doc, dryRun));
			if (!dryRun) await queryClient.invalidateQueries();
			return result;
		},
	};
}
