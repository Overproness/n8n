import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { useRoute } from 'vue-router';
import { EDITABLE_CANVAS_VIEWS, type VIEWS } from '@/app/constants';
import { useStorage } from '@/app/composables/useStorage';

const LOCAL_STORAGE_COPILOT_KEYS = 'n8n-copilot-api-keys';
const LOCAL_STORAGE_COPILOT_MODEL = 'n8n-copilot-selected-model';

export type AiProvider = 'openai' | 'anthropic' | 'google';

export interface AiProviderConfig {
	provider: AiProvider;
	label: string;
	apiKey: string;
	models: string[];
}

export interface CopilotMessage {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	timestamp: number;
}

const DEFAULT_PROVIDERS: AiProviderConfig[] = [
	{ provider: 'openai', label: 'OpenAI', apiKey: '', models: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'] },
	{
		provider: 'anthropic',
		label: 'Anthropic',
		apiKey: '',
		models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-20241022'],
	},
	{
		provider: 'google',
		label: 'Google Gemini',
		apiKey: '',
		models: ['gemini-2.0-flash', 'gemini-2.5-pro-preview-05-06'],
	},
];

function isEnabledView(
	route: string | symbol | undefined,
	views: readonly string[],
): route is VIEWS {
	return typeof route === 'string' && views.includes(route);
}

export const useAiCopilotStore = defineStore('aiCopilot', () => {
	const route = useRoute();

	// Panel state
	const isOpen = ref(false);
	const isConfigured = ref(false);
	const showSettings = ref(false);

	// Provider / model state
	const providers = ref<AiProviderConfig[]>(structuredClone(DEFAULT_PROVIDERS));
	const selectedProvider = ref<AiProvider>('openai');
	const selectedModel = ref('gpt-4o');

	// Chat state
	const messages = ref<CopilotMessage[]>([]);
	const isLoading = ref(false);

	// Persistence
	const keysStorage = useStorage(LOCAL_STORAGE_COPILOT_KEYS);
	const modelStorage = useStorage(LOCAL_STORAGE_COPILOT_MODEL);

	function checkConfigured() {
		isConfigured.value = providers.value.some((p) => p.apiKey.trim().length > 0);
	}

	function loadSavedConfig() {
		if (keysStorage.value) {
			try {
				const saved = JSON.parse(keysStorage.value) as Array<{
					provider: AiProvider;
					apiKey: string;
				}>;
				for (const entry of saved) {
					const p = providers.value.find((prov) => prov.provider === entry.provider);
					if (p) p.apiKey = entry.apiKey;
				}
			} catch {
				// ignore invalid JSON
			}
		}
		if (modelStorage.value) {
			try {
				const saved = JSON.parse(modelStorage.value) as { provider: AiProvider; model: string };
				selectedProvider.value = saved.provider;
				selectedModel.value = saved.model;
			} catch {
				// ignore
			}
		}
		checkConfigured();
	}

	const configuredProviders = computed(() =>
		providers.value.filter((p) => p.apiKey.trim().length > 0),
	);

	const activeProvider = computed(() =>
		providers.value.find((p) => p.provider === selectedProvider.value),
	);

	const availableModels = computed(() => activeProvider.value?.models ?? []);

	// Actions
	function open() {
		if (!isEnabledView(route?.name, EDITABLE_CANVAS_VIEWS as unknown as readonly string[])) return;
		loadSavedConfig();
		isOpen.value = true;
	}

	function close() {
		isOpen.value = false;
		showSettings.value = false;
	}

	function toggle() {
		if (isOpen.value) {
			close();
		} else {
			open();
		}
	}

	function openSettings() {
		showSettings.value = true;
	}

	function closeSettings() {
		showSettings.value = false;
	}

	function saveApiKeys(updates: Array<{ provider: AiProvider; apiKey: string }>) {
		for (const update of updates) {
			const p = providers.value.find((prov) => prov.provider === update.provider);
			if (p) p.apiKey = update.apiKey;
		}
		keysStorage.value = JSON.stringify(
			providers.value
				.filter((p) => p.apiKey.trim().length > 0)
				.map((p) => ({ provider: p.provider, apiKey: p.apiKey })),
		);
		checkConfigured();
	}

	function selectModel(provider: AiProvider, model: string) {
		selectedProvider.value = provider;
		selectedModel.value = model;
		modelStorage.value = JSON.stringify({ provider, model });
	}

	function addMessage(msg: CopilotMessage) {
		messages.value.push(msg);
	}

	function clearMessages() {
		messages.value = [];
	}

	// Close when leaving editable views
	watch(
		() => route?.name,
		(newRoute) => {
			if (!newRoute || !isOpen.value) return;
			if (!isEnabledView(newRoute, EDITABLE_CANVAS_VIEWS as unknown as readonly string[])) {
				close();
			}
		},
	);

	return {
		// State
		isOpen,
		isConfigured,
		isLoading,
		showSettings,
		providers,
		selectedProvider,
		selectedModel,
		messages,
		// Computed
		configuredProviders,
		activeProvider,
		availableModels,
		// Actions
		open,
		close,
		toggle,
		openSettings,
		closeSettings,
		saveApiKeys,
		selectModel,
		addMessage,
		clearMessages,
		loadSavedConfig,
	};
});
