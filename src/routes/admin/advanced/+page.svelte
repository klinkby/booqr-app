<script>
	import BackupSection from './BackupSection.svelte';
	import LogSection from './LogSection.svelte';
</script>

<!-- Backup is the right pane as on /profile; stacked on small screens it goes on top, as the log can be 100 rows long. -->
<div class="flex flex-col-reverse gap-6 lg:flex-row lg:gap-16">
	<div class="min-w-0 flex-1"><LogSection /></div>
	<div class="lg:w-80 lg:shrink-0"><BackupSection /></div>
</div>
