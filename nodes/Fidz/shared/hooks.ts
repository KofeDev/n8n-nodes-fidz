import type { IDataObject } from 'n8n-workflow';

export interface FidzHook {
	id: string;
	url?: string;
	events?: string[];
	source?: string;
}

export function listHooks(response: unknown): FidzHook[] {
	if (Array.isArray(response)) return response as FidzHook[];
	const wrapped = response as { hooks?: unknown; data?: unknown } | undefined;
	if (Array.isArray(wrapped?.hooks)) return wrapped.hooks as FidzHook[];
	if (Array.isArray(wrapped?.data)) return wrapped.data as FidzHook[];
	return [];
}

export function subscribeBody(targetUrl: string, events: string[]): IDataObject {
	return { url: targetUrl, events, source: 'n8n' };
}
