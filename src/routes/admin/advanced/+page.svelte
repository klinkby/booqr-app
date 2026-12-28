<script>
	import BackupSection from './BackupSection.svelte';
	import LogSection from './LogSection.svelte';
</script>

<!-- Backup first: the log can be 100 rows long. -->
<div class="space-y-6">
	<BackupSection />
	<LogSection />
</div>
