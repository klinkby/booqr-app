import { DataTakeoutService } from '#lib/api/index.js';
import { fetchResource } from '#lib/resourceQuery.svelte.js';
import { useQueryClient } from '@tanstack/svelte-query';

/** Route-local data hook for the advanced settings page: organization backup and restore. */
export function useAdvancedData() {
	// Restoring a backup invalidates the whole cache (see importTakeout below).
	const queryClient = useQueryClient();

	return {
		// Organization backup: always fetched fresh and never cached — it holds PII
		// and must reflect the current state.
		exportTenantTakeout: () => fetchResource(() => DataTakeoutService.exportTenantTakeout()),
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
