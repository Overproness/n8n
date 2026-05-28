<script setup lang="ts">
import { computed, ref } from 'vue';
import { N8nIconButton, N8nTooltip } from '@n8n/design-system';
import { useI18n } from '@n8n/i18n';
import { nodeViewEventBus } from '@/app/event-bus';
import { isN8nNodeJson, extractWorkflowData } from '@/features/ai/copilot/copilot.utils';
import { useToast } from '@/app/composables/useToast';

const { content } = defineProps<{ content: string }>();

const i18n = useI18n();
const toast = useToast();
const justInserted = ref(false);

const isWorkflowJson = computed(() => isN8nNodeJson(content));

function handleInsert() {
	const data = extractWorkflowData(content);
	if (!data) {
		toast.showError(
			new Error(i18n.baseText('chatHub.insertWorkflow.error')),
			i18n.baseText('chatHub.insertWorkflow.errorTitle'),
		);
		return;
	}
	nodeViewEventBus.emit('importWorkflowData', { data });
	toast.showMessage({
		title: i18n.baseText('chatHub.insertWorkflow.success'),
		type: 'success',
	});
	justInserted.value = true;
	setTimeout(() => {
		justInserted.value = false;
	}, 2000);
}
</script>

<template>
	<N8nTooltip v-if="isWorkflowJson" placement="bottom" :show-after="300">
		<N8nIconButton
			variant="ghost"
			:icon="justInserted ? 'check' : 'download'"
			size="medium"
			:class="$style.button"
			tabindex="0"
			:aria-label="i18n.baseText('chatHub.insertWorkflow.tooltip')"
			@click="handleInsert"
		/>
		<template #content>{{ i18n.baseText('chatHub.insertWorkflow.tooltip') }}</template>
	</N8nTooltip>
</template>

<style lang="scss" module>
.button {
	& g,
	& path {
		color: var(--color--text--tint-1);
		stroke-width: 2.5;
	}
}
</style>
