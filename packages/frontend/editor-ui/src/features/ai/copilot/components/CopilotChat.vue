<script setup lang="ts">
import { ref, computed, nextTick, useTemplateRef } from 'vue';
import { N8nText, N8nIcon, N8nIconButton, N8nButton } from '@n8n/design-system';
import { useAiCopilotStore, type AiProvider, type CopilotMessage } from '../copilot.store';
import { extractWorkflowData } from '../copilot.utils';
import { nodeViewEventBus } from '@/app/event-bus';
import { useToast } from '@/app/composables/useToast';
import CopilotMessageBubble from './CopilotMessageBubble.vue';

const toast = useToast();

const copilotStore = useAiCopilotStore();

const userInput = ref('');
const scrollableRef = useTemplateRef<HTMLDivElement>('scrollable');

const SYSTEM_PROMPT =
	'You are an expert n8n workflow assistant. Your primary goal is to provide solutions using valid n8n node JSON. ' +
	'Always format node configurations as valid JSON arrays that can be directly pasted into the n8n workflow canvas. ' +
	'When providing workflow nodes, wrap them in a code block with the language identifier "json". ' +
	'Each node object should include at minimum: "name", "type", "typeVersion", "position", and "parameters". ' +
	'When providing multiple connected nodes, also include a "connections" object.';

const providerOptions = computed(() =>
	copilotStore.configuredProviders.map((p) => ({
		value: p.provider,
		label: p.label,
	})),
);

const modelOptions = computed(() =>
	(copilotStore.availableModels ?? []).map((m) => ({
		value: m,
		label: m,
	})),
);

function onChangeProvider(e: Event) {
	const target = e.target as HTMLSelectElement;
	const provider = target.value as AiProvider;
	const providerConfig = copilotStore.providers.find((p) => p.provider === provider);
	if (providerConfig) {
		copilotStore.selectModel(provider, providerConfig.models[0]);
	}
}

function onChangeModel(e: Event) {
	const target = e.target as HTMLSelectElement;
	copilotStore.selectModel(copilotStore.selectedProvider, target.value);
}

function scrollToBottom() {
	void nextTick(() => {
		if (scrollableRef.value) {
			scrollableRef.value.scrollTop = scrollableRef.value.scrollHeight;
		}
	});
}

async function callLlmApi(userText: string): Promise<string> {
	const provider = copilotStore.selectedProvider;
	const model = copilotStore.selectedModel;
	const apiKey = copilotStore.activeProvider?.apiKey;

	if (!apiKey) throw new Error('No API key configured for the selected provider.');

	const conversationHistory = copilotStore.messages
		.filter((m) => m.role === 'user' || m.role === 'assistant')
		.map((m) => ({ role: m.role, content: m.content }));

	const messagesPayload = [
		{ role: 'system' as const, content: SYSTEM_PROMPT },
		...conversationHistory,
		{ role: 'user' as const, content: userText },
	];

	if (provider === 'openai') {
		const res = await fetch('https://api.openai.com/v1/chat/completions', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: 'Bearer ' + apiKey,
			},
			body: JSON.stringify({ model, messages: messagesPayload }),
		});
		if (!res.ok) {
			const body = await res.text();
			throw new Error('OpenAI API error: ' + String(res.status) + ' - ' + body);
		}
		const data = (await res.json()) as { choices: Array<{ message: { content: string } }> };
		return data.choices[0]?.message?.content ?? '';
	}

	if (provider === 'anthropic') {
		const systemMsg = messagesPayload[0].content;
		const anthropicMessages = messagesPayload.slice(1).map((m) => ({
			role: m.role as 'user' | 'assistant',
			content: m.content,
		}));
		const res = await fetch('https://api.anthropic.com/v1/messages', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'x-api-key': apiKey,
				'anthropic-version': '2023-06-01',
				'anthropic-dangerous-direct-browser-access': 'true',
			},
			body: JSON.stringify({
				model,
				max_tokens: 4096,
				system: systemMsg,
				messages: anthropicMessages,
			}),
		});
		if (!res.ok) {
			const body = await res.text();
			throw new Error('Anthropic API error: ' + String(res.status) + ' - ' + body);
		}
		const data = (await res.json()) as { content: Array<{ type: string; text: string }> };
		return (
			data.content
				?.filter((c) => c.type === 'text')
				.map((c) => c.text)
				.join('') ?? ''
		);
	}

	if (provider === 'google') {
		const geminiMessages = messagesPayload.map((m) => ({
			role: m.role === 'assistant' ? 'model' : 'user',
			parts: [{ text: m.content }],
		}));
		const url =
			'https://generativelanguage.googleapis.com/v1beta/models/' +
			model +
			':generateContent?key=' +
			apiKey;
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ contents: geminiMessages }),
		});
		if (!res.ok) {
			const body = await res.text();
			throw new Error('Google API error: ' + String(res.status) + ' - ' + body);
		}
		const data = (await res.json()) as {
			candidates: Array<{ content: { parts: Array<{ text: string }> } }>;
		};
		return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
	}

	throw new Error('Unsupported provider: ' + String(provider));
}

async function sendMessage() {
	const text = userInput.value.trim();
	if (!text || copilotStore.isLoading) return;

	const userMsg: CopilotMessage = {
		id: crypto.randomUUID(),
		role: 'user',
		content: text,
		timestamp: Date.now(),
	};
	copilotStore.addMessage(userMsg);
	userInput.value = '';
	scrollToBottom();

	copilotStore.isLoading = true;

	try {
		const response = await callLlmApi(text);
		const assistantMsg: CopilotMessage = {
			id: crypto.randomUUID(),
			role: 'assistant',
			content: response,
			timestamp: Date.now(),
		};
		copilotStore.addMessage(assistantMsg);
	} catch (error: unknown) {
		const errorMessage = error instanceof Error ? error.message : 'Unknown error';
		const assistantMsg: CopilotMessage = {
			id: crypto.randomUUID(),
			role: 'assistant',
			content: '**Error:** ' + errorMessage,
			timestamp: Date.now(),
		};
		copilotStore.addMessage(assistantMsg);
	} finally {
		copilotStore.isLoading = false;
		scrollToBottom();
	}
}

function onKeydown(e: KeyboardEvent) {
	if (e.key === 'Enter' && !e.shiftKey) {
		e.preventDefault();
		void sendMessage();
	}
}

function onShowConfig() {
	copilotStore.openSettings();
}

function onIntegrateJson(json: string) {
	const data = extractWorkflowData(json);
	if (!data) {
		toast.showError(
			new Error('Could not parse the JSON as valid n8n workflow data.'),
			'Integration Error',
		);
		return;
	}
	nodeViewEventBus.emit('importWorkflowData', { data });
	toast.showMessage({ title: 'Nodes added to canvas', type: 'success' });
}
</script>

<template>
	<div :class="$style.container">
		<!-- Header -->
		<div :class="$style.header">
			<div :class="$style.headerLeft">
				<N8nIcon icon="magic" :size="18" />
				<N8nText tag="span" bold size="medium">AI Copilot</N8nText>
			</div>
			<div :class="$style.headerActions">
				<N8nIconButton
					icon="cog"
					variant="tertiary"
					size="medium"
					title="Settings"
					@click="onShowConfig"
				/>
				<N8nIconButton
					icon="times"
					variant="tertiary"
					size="medium"
					title="Close"
					@click="copilotStore.close()"
				/>
			</div>
		</div>

		<!-- Model selector -->
		<div :class="$style.modelBar">
			<select
				:value="copilotStore.selectedProvider"
				:class="$style.select"
				@change="onChangeProvider"
			>
				<option v-for="opt in providerOptions" :key="opt.value" :value="opt.value">
					{{ opt.label }}
				</option>
			</select>
			<select :value="copilotStore.selectedModel" :class="$style.select" @change="onChangeModel">
				<option v-for="opt in modelOptions" :key="opt.value" :value="opt.value">
					{{ opt.label }}
				</option>
			</select>
		</div>

		<!-- Messages -->
		<div ref="scrollable" :class="$style.messages">
			<div v-if="copilotStore.messages.length === 0" :class="$style.emptyState">
				<N8nText tag="p" size="small" color="text-light">
					Ask me to generate n8n workflow nodes, debug issues, or explain node configurations.
				</N8nText>
			</div>
			<CopilotMessageBubble
				v-for="msg in copilotStore.messages"
				:key="msg.id"
				:message="msg"
				@integrate-json="onIntegrateJson"
			/>
			<div v-if="copilotStore.isLoading" :class="$style.loadingIndicator">
				<span :class="$style.dot" />
				<span :class="$style.dot" />
				<span :class="$style.dot" />
			</div>
		</div>

		<!-- Input -->
		<div :class="$style.inputArea">
			<textarea
				v-model="userInput"
				:class="$style.textarea"
				placeholder="Ask AI Copilot..."
				rows="3"
				:disabled="copilotStore.isLoading"
				@keydown="onKeydown"
			/>
			<N8nButton
				icon="paper-plane"
				label=""
				size="small"
				:disabled="!userInput.trim() || copilotStore.isLoading"
				data-test-id="copilot-send-button"
				@click="sendMessage"
			/>
		</div>

		<!-- Clear conversation -->
		<div v-if="copilotStore.messages.length > 0" :class="$style.clearBar">
			<N8nButton
				label="Clear conversation"
				variant="subtle"
				size="mini"
				@click="copilotStore.clearMessages()"
			/>
		</div>
	</div>
</template>

<style lang="scss" module>
.container {
	display: flex;
	flex-direction: column;
	height: 100%;
	overflow: hidden;
	color: var(--color--text--shade-1);
}

.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 12px 16px;
	min-height: 48px;
	border-bottom: 1px solid var(--color--foreground);
	flex-shrink: 0;
	color: var(--color--text--shade-1);
}

.headerLeft {
	display: flex;
	align-items: center;
	gap: 8px;
}

.headerActions {
	display: flex;
	gap: 4px;
}

.modelBar {
	display: flex;
	gap: 8px;
	padding: 8px 16px;
	border-bottom: 1px solid var(--color--foreground);
	flex-shrink: 0;
}

.select {
	flex: 1;
	padding: 6px 10px;
	border: 1px solid var(--color--foreground);
	border-radius: 4px;
	font-size: 13px;
	background: var(--color--background--light-2);
	color: var(--color--text--shade-1);
	cursor: pointer;
	outline: none;

	option {
		background: var(--color--background--light-2);
		color: var(--color--text--shade-1);
	}

	&:focus {
		border-color: var(--color--primary);
	}
}

.messages {
	flex: 1 1 0;
	min-height: 0;
	overflow-y: auto;
	padding: 16px;
	display: flex;
	flex-direction: column;
	gap: 12px;
}

.emptyState {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 100%;
	text-align: center;
	padding: 32px 24px;
}

.loadingIndicator {
	display: flex;
	gap: 6px;
	padding: 10px;
}

.dot {
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: var(--color--text--tint-1);
	animation: dotPulse 1.4s infinite ease-in-out both;

	&:nth-child(1) {
		animation-delay: -0.32s;
	}
	&:nth-child(2) {
		animation-delay: -0.16s;
	}
}

@keyframes dotPulse {
	0%,
	80%,
	100% {
		transform: scale(0);
	}
	40% {
		transform: scale(1);
	}
}

.inputArea {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 12px 16px;
	border-top: 1px solid var(--color--foreground);
	flex-shrink: 0;
}

.textarea {
	flex: 1;
	resize: none;
	padding: 8px 12px;
	border: 1px solid var(--color--foreground);
	border-radius: 4px;
	font-size: 14px;
	font-family: inherit;
	background: var(--color--background--light-2);
	color: var(--color--text--shade-1);
	outline: none;
	min-height: 60px;
	max-height: 150px;

	&::-webkit-scrollbar {
		width: 4px;
	}

	&::-webkit-scrollbar-track {
		background: transparent;
	}

	&::-webkit-scrollbar-thumb {
		background: var(--color--foreground--shade-1);
		border-radius: 2px;
	}

	&:focus {
		border-color: var(--color--primary);
	}

	&::placeholder {
		color: var(--color--text--tint-1);
	}
}

.clearBar {
	display: flex;
	justify-content: center;
	padding: 6px 0;
	border-top: 1px solid var(--color--foreground);
	flex-shrink: 0;
}
</style>
