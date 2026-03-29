<script lang="ts" setup>
import { N8nButton } from '@n8n/design-system';

defineProps<{
	active?: boolean;
}>();
</script>

<template>
	<N8nButton
		:label="active ? 'Hide Copilot' : 'AI Copilot'"
		size="large"
		icon="robot"
		:variant="active ? 'primary' : 'subtle'"
		data-test-id="ai-copilot-button"
	/>
</template>
