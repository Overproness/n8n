<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js/lib/core';
import json from 'highlight.js/lib/languages/json';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import bash from 'highlight.js/lib/languages/bash';
import type { CopilotMessage } from '../copilot.store';
import { isN8nNodeJson } from '../copilot.utils';

hljs.registerLanguage('json', json);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('bash', bash);

const props = defineProps<{
	message: CopilotMessage;
}>();

const emit = defineEmits<{
	'integrate-json': [json: string];
}>();

/** Tracks raw code content for each n8n-json code block by index */
const n8nJsonBlocks = ref<Map<number, string>>(new Map());

let codeBlockIndex = 0;

const md = new MarkdownIt({
	html: false,
	breaks: true,
	linkify: true,
	highlight(str: string, lang: string) {
		const normalizedLang = lang ? lang.toLowerCase() : '';
		if (normalizedLang && hljs.getLanguage(normalizedLang)) {
			try {
				return hljs.highlight(str, { language: normalizedLang }).value;
			} catch {
				// fall through
			}
		}
		// Auto-detect for unlabeled blocks that look like JSON
		try {
			const result = hljs.highlightAuto(str, ['json', 'javascript']);
			return result.value;
		} catch {
			return '';
		}
	},
});

// Override fence renderer to inject "Integrate into n8n" buttons
const defaultFence = md.renderer.rules.fence!;
md.renderer.rules.fence = (tokens, idx, options, env, self) => {
	const token = tokens[idx];
	const content = token.content.trim();
	const rendered = defaultFence(tokens, idx, options, env, self);

	if (isN8nNodeJson(content)) {
		const blockIdx = codeBlockIndex++;
		n8nJsonBlocks.value.set(blockIdx, content);
		return `<div class="copilot-code-wrapper">${rendered}<button class="copilot-integrate-btn" data-n8n-block="${blockIdx}" data-test-id="copilot-integrate-button">&#x2728; Integrate into n8n</button></div>`;
	}

	codeBlockIndex++;
	return `<div class="copilot-code-wrapper">${rendered}</div>`;
};

const renderedHtml = computed(() => {
	codeBlockIndex = 0;
	n8nJsonBlocks.value = new Map();
	return md.render(props.message.content);
});

const bubbleRef = useTemplateRef<HTMLDivElement>('bubbleEl');

function onBubbleClick(e: MouseEvent) {
	const target = e.target as HTMLElement;
	if (target.classList.contains('copilot-integrate-btn')) {
		const blockIdx = Number(target.dataset.n8nBlock);
		const code = n8nJsonBlocks.value.get(blockIdx);
		if (code) {
			emit('integrate-json', code);
		}
	}
}
</script>

<template>
	<div
		ref="bubbleEl"
		:class="[$style.bubble, message.role === 'user' ? $style.user : $style.assistant]"
		@click="onBubbleClick"
	>
		<!-- eslint-disable-next-line vue/no-v-html -->
		<div :class="$style.content" v-html="renderedHtml" />
	</div>
</template>

<style lang="scss" module>
.bubble {
	max-width: 90%;
	border-radius: 8px;
	padding: 10px 14px;
	word-break: break-word;
}

.user {
	align-self: flex-end;
	background: var(--assistant--color--background--user-bubble);
	color: var(--assistant--color--text--user-bubble);
}

.assistant {
	align-self: flex-start;
	background: var(--color--background--light-1);
	border: 1px solid var(--color--foreground);
	color: var(--color--text--shade-1);
}

.content {
	font-size: 13px;
	line-height: 1.5;

	/* Markdown prose — HTML element selectors are not transformed by CSS Modules */
	> *:first-child {
		margin-top: 0;
	}

	> *:last-child {
		margin-bottom: 0;
	}

	p {
		margin: 0.4em 0;
	}

	h1,
	h2,
	h3,
	h4,
	h5,
	h6 {
		margin: 0.6em 0 0.3em;
		font-weight: 600;
	}

	h1 {
		font-size: 1.3em;
	}
	h2 {
		font-size: 1.2em;
	}
	h3 {
		font-size: 1.1em;
	}

	ul,
	ol {
		margin: 0.4em 0;
		padding-left: 1.5em;
	}

	li {
		margin: 0.2em 0;
	}

	strong {
		font-weight: 600;
	}

	em {
		font-style: italic;
	}

	a {
		color: var(--color--primary);
		text-decoration: underline;
	}

	blockquote {
		margin: 0.4em 0;
		padding: 0.2em 0.8em;
		border-left: 3px solid var(--color--foreground);
		color: var(--color--text--shade-3);
	}

	code {
		font-family: var(
			--font-family-monospace,
			'SFMono-Regular',
			Consolas,
			'Liberation Mono',
			Menlo,
			monospace
		);
		font-size: 0.9em;
		padding: 0.15em 0.4em;
		background: var(--color--background--light-2);
		border-radius: 3px;
	}

	hr {
		border: none;
		border-top: 1px solid var(--color--foreground);
		margin: 0.8em 0;
	}

	/* Code blocks */
	pre {
		background: #1e1e1e;
		color: #d4d4d4;
		padding: 12px 14px;
		border-radius: 6px;
		border: 1px solid var(--color--foreground);
		overflow-x: auto;
		font-size: 12px;
		line-height: 1.5;
		margin: 0.5em 0;

		code {
			padding: 0;
			background: transparent;
			border-radius: 0;
			font-size: inherit;
			color: inherit;
		}
	}

	/* VS Code Dark+ inspired syntax highlighting — use :global() so CSS Modules doesn't hash these class names */
	:global(.hljs-string) {
		color: #ce9178;
	}
	:global(.hljs-number) {
		color: #b5cea8;
	}
	:global(.hljs-literal) {
		color: #569cd6;
	}
	:global(.hljs-keyword) {
		color: #569cd6;
	}
	:global(.hljs-attr) {
		color: #9cdcfe;
	}
	:global(.hljs-built_in) {
		color: #dcdcaa;
	}
	:global(.hljs-comment) {
		color: #6a9955;
		font-style: italic;
	}
	:global(.hljs-punctuation) {
		color: #d4d4d4;
	}
	:global(.hljs-property) {
		color: #9cdcfe;
	}
	:global(.hljs-meta) {
		color: #c586c0;
	}
	:global(.hljs-title) {
		color: #dcdcaa;
	}
	:global(.hljs-type) {
		color: #4ec9b0;
	}
	:global(.hljs-symbol) {
		color: #b5cea8;
	}
	:global(.hljs-selector-class) {
		color: #d7ba7d;
	}
	:global(.hljs-selector-id) {
		color: #d7ba7d;
	}
	:global(.hljs-variable) {
		color: #9cdcfe;
	}

	/* Integrate into n8n button */
	:global(.copilot-code-wrapper) {
		margin: 0.5em 0;
	}

	:global(.copilot-integrate-btn) {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 6px;
		padding: 4px 10px;
		font-size: 12px;
		font-weight: 500;
		color: #fff;
		background: var(--color--primary);
		border: none;
		border-radius: 4px;
		cursor: pointer;
		transition: background 0.15s ease;

		&:hover {
			background: var(--color--primary--shade-1, var(--color--primary));
			filter: brightness(1.1);
		}
	}

	/* Tables */
	table {
		border-collapse: collapse;
		margin: 0.5em 0;
		width: 100%;
	}

	th,
	td {
		border: 1px solid var(--color--foreground);
		padding: 6px 10px;
		text-align: left;
		font-size: 12px;
	}

	th {
		background: var(--color--background--light-2);
		font-weight: 600;
	}
}
</style>
