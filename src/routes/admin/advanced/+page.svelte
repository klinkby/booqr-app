<script>
	import BackupSection from './BackupSection.svelte';
	import BookingSection from './BookingSection.svelte';
	import LogSection from './LogSection.svelte';
</script>

<!-- The right pane (Booking, then Backup) is the column beside the log; stacked on small screens it goes on top, as the log can be 100 rows long. -->
<div class="flex flex-col-reverse gap-6 lg:flex-row lg:gap-16">
	<div class="min-w-0 flex-1"><LogSection /></div>
	<div class="flex flex-col gap-6 lg:w-80 lg:shrink-0">
		<BookingSection />
		<BackupSection />
	</div>
</div>
