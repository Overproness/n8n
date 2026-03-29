<script setup lang="ts">
import { useAiCopilotStore } from '../copilot.store';
import CopilotConfig from './CopilotConfig.vue';
import CopilotChat from './CopilotChat.vue';

const copilotStore = useAiCopilotStore();
</script>

<template>
	<div :class="$style.panel" data-test-id="copilot-panel">
		<CopilotConfig v-if="!copilotStore.isConfigured || copilotStore.showSettings" />
		<CopilotChat v-else />
	</div>
</template>

<style lang="scss" module>
.panel {
	display: flex;
	flex-direction: column;
	width: 420px;
	min-width: 420px;
	max-width: 640px;
	height: 100%;
	background: var(--color--background--light-3);
	border-left: 1px solid var(--color--foreground);
	flex-grow: 0;
	flex-shrink: 0;
	overflow: hidden;
	color: var(--color--text--shade-1);
}
</style>
