export interface ParsedSegment {
	type: 'text' | 'code';
	content: string;
	isN8nJson: boolean;
}

/**
 * Parses a markdown string to extract code blocks, detecting which ones
 * contain valid n8n-compatible JSON (nodes with type, name, position, etc).
 */
function isN8nNodeObject(item: unknown): boolean {
	if (typeof item !== 'object' || item === null) return false;
	const node = item as Record<string, unknown>;
	return typeof node.type === 'string' && typeof node.name === 'string';
}

export function isN8nNodeJson(code: string): boolean {
	try {
		const parsed: unknown = JSON.parse(code);

		if (Array.isArray(parsed)) {
			return parsed.length > 0 && parsed.every(isN8nNodeObject);
		}

		if (typeof parsed === 'object' && parsed !== null) {
			const obj = parsed as Record<string, unknown>;
			if (Array.isArray(obj.nodes)) {
				return obj.nodes.length > 0 && obj.nodes.every(isN8nNodeObject);
			}
		}

		return false;
	} catch {
		return false;
	}
}

export function parseN8nJsonBlocks(markdown: string): ParsedSegment[] {
	const segments: ParsedSegment[] = [];
	const codeBlockRegex = /```(?:json)?\s*\n([\s\S]*?)```/g;

	let lastIndex = 0;
	let match: RegExpExecArray | null;

	while ((match = codeBlockRegex.exec(markdown)) !== null) {
		if (match.index > lastIndex) {
			const text = markdown.slice(lastIndex, match.index).trim();
			if (text) {
				segments.push({ type: 'text', content: text, isN8nJson: false });
			}
		}

		const code = match[1].trim();
		const isN8n = isN8nNodeJson(code);
		segments.push({ type: 'code', content: code, isN8nJson: isN8n });

		lastIndex = match.index + match[0].length;
	}

	if (lastIndex < markdown.length) {
		const text = markdown.slice(lastIndex).trim();
		if (text) {
			segments.push({ type: 'text', content: text, isN8nJson: false });
		}
	}

	if (segments.length === 0) {
		segments.push({ type: 'text', content: markdown, isN8nJson: false });
	}

	return segments;
}

/**
 * Extracts n8n workflow data (nodes + connections) from JSON code.
 * Returns a structure compatible with importWorkflowData.
 */
export function extractWorkflowData(code: string): {
	nodes: Array<Record<string, unknown>>;
	connections: Record<string, unknown>;
} | null {
	try {
		const parsed: unknown = JSON.parse(code);

		if (Array.isArray(parsed)) {
			return {
				nodes: parsed as Array<Record<string, unknown>>,
				connections: {},
			};
		}

		if (typeof parsed === 'object' && parsed !== null) {
			const obj = parsed as Record<string, unknown>;
			if (Array.isArray(obj.nodes)) {
				return {
					nodes: obj.nodes as Array<Record<string, unknown>>,
					connections: (obj.connections as Record<string, unknown>) ?? {},
				};
			}
		}

		return null;
	} catch {
		return null;
	}
}
