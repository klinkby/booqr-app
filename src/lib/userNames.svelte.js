import { UserService } from '#lib/api/index.js';
import { queryKeys } from '#lib/queryKeys.js';
import { useResourceQuery } from '#lib/resourceQuery.svelte.js';
import { SvelteMap } from 'svelte/reactivity';

/**
 * Resolves user ids to display names for list views (plan appointments, the
 * activity log). Names accumulate for the life of the caller, so only ids not
 * seen before are fetched — in one batched /api/users?Id=…&Id=… request (callers
 * list at most 100 rows, matching the API's 100-id cap). Known names keep their
 * label while new rows load instead of flashing blank. The missing ids are
 * sorted so the same set always hits the same cache entry. Ids are keyed as
 * strings so numeric and string ids for the same user match.
 *
 * Must be called once during component/hook setup.
 *
 * @param {() => Array<number | string | null | undefined>} getIds thunk
 *   returning the ids currently on screen (duplicates and empty ids allowed).
 * @returns {{ name: (id: number | string) => string }} name lookup; '' until
 *   resolved (or for an unnamed or unknown user).
 */
export function useUserNames(getIds) {
	const names = new SvelteMap();
	const missingIds = $derived(
		getIds()
			.filter((id, i, ids) => id && ids.indexOf(id) === i && !names.has(String(id)))
			.sort((a, b) => a - b),
	);
	const users = useResourceQuery(() => ({
		queryKey: queryKeys.users.byIds(missingIds),
		enabled: missingIds.length > 0,
		fetcher: () => UserService.getUsers(undefined, undefined, missingIds, 0, 100),
	}));
	$effect(() => {
		for (const u of users.items) names.set(String(u.id), u.name ?? '');
	});

	return {
		name: (id) => names.get(String(id)) ?? '',
	};
}
