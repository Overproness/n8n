<script setup lang="ts">
import { ref } from 'vue';
import {
	N8nButton,
	N8nHeading,
	N8nIcon,
	N8nIconButton,
	N8nInput,
	N8nInputLabel,
	N8nText,
} from '@n8n/design-system';
import type { AiProvider } from '../copilot.store';
import { useAiCopilotStore } from '../copilot.store';

const copilotStore = useAiCopilotStore();

const isSettingsMode = ref(copilotStore.isConfigured && copilotStore.showSettings);

const localKeys = ref<Array<{ provider: AiProvider; label: string; apiKey: string }>>(
	copilotStore.providers.map((p) => ({
		provider: p.provider,
		label: p.label,
		apiKey: p.apiKey,
	})),
);

function onSave() {
	copilotStore.saveApiKeys(
		localKeys.value.map((k) => ({ provider: k.provider, apiKey: k.apiKey })),
	);
	if (isSettingsMode.value) {
		copilotStore.closeSettings();
	}
}

const hasAnyKey = ref(localKeys.value.some((k) => k.apiKey.trim().length > 0));

function checkKeys() {
	hasAnyKey.value = localKeys.value.some((k) => k.apiKey.trim().length > 0);
}
</script>

<template>
	<div :class="$style.wrapper">
		<!-- Panel header -->
		<div :class="$style.panelHeader">
			<div :class="$style.panelHeaderLeft">
				<N8nIconButton
					v-if="isSettingsMode"
					icon="arrow-left"
					variant="tertiary"
					size="medium"
					title="Back to chat"
					@click="copilotStore.closeSettings()"
				/>
				<N8nIcon v-else icon="magic" :size="18" />
				<N8nText tag="span" bold size="medium">{{
					isSettingsMode ? 'Settings' : 'AI Copilot'
				}}</N8nText>
			</div>
			<N8nIconButton
				icon="times"
				variant="tertiary"
				size="medium"
				title="Close"
				@click="copilotStore.close()"
			/>
		</div>

		<!-- Centered config content -->
		<div :class="$style.body">
			<div :class="$style.card">
				<div :class="$style.cardHeader">
					<N8nHeading size="large" :bold="true">Configure AI Models</N8nHeading>
					<N8nText tag="p" size="small" color="text-light">
						Enter at least one API key to start using the AI Copilot.
					</N8nText>
				</div>

				<div :class="$style.fields">
					<div v-for="entry in localKeys" :key="entry.provider" :class="$style.field">
						<N8nInputLabel :label="entry.label" :bold="true" size="small" />
						<N8nInput
							:model-value="entry.apiKey"
							type="password"
							size="medium"
							:placeholder="`Enter ${entry.label} API key`"
							autocomplete="off"
							@update:model-value="
								entry.apiKey = String($event);
								checkKeys();
							"
						/>
					</div>
				</div>

				<N8nButton
					:disabled="!hasAnyKey"
					:label="isSettingsMode ? 'Save' : 'Save & Continue'"
					size="large"
					data-test-id="copilot-save-keys"
					@click="onSave"
				/>
			</div>
		</div>
	</div>
</template>

<style lang="scss" module>
.wrapper {
	display: flex;
	flex-direction: column;
	height: 100%;
	overflow: hidden;
	color: var(--color--text--shade-1);
}

.panelHeader {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 12px 16px;
	min-height: 48px;
	flex-shrink: 0;
	border-bottom: 1px solid var(--color--foreground);
	color: var(--color--text--shade-1);
}

.panelHeaderLeft {
	display: flex;
	align-items: center;
	gap: 8px;
}

.body {
	flex: 1;
	display: flex;
	align-items: center;
	justify-content: center;
	overflow-y: auto;
	padding: 32px 24px;
}

.card {
	display: flex;
	flex-direction: column;
	gap: 24px;
	width: 100%;
	max-width: 340px;
}

.cardHeader {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	text-align: center;
	margin-bottom: 4px;
	color: var(--color--text--shade-1);

	p {
		color: var(--color--text--tint-1);
	}
}

.fields {
	display: flex;
	flex-direction: column;
	gap: 20px;
}

.field {
	display: flex;
	flex-direction: column;
	gap: 6px;
	color: var(--color--text--shade-1);
}
</style>
