import type { IDataObject } from 'n8n-workflow';
import { vi } from 'vitest';

export interface Call {
	method: string;
	url: string;
	body?: IDataObject;
	qs?: IDataObject;
}

export function fakeContext(
	respond: (call: Call) => unknown,
	params: Record<string, unknown> = {},
	extra: Record<string, unknown> = {},
) {
	const calls: Call[] = [];
	const staticData: IDataObject = {};
	const context = {
		calls,
		staticData,
		getCredentials: vi.fn(async () => ({
			apiKey: 'fidz_live_x',
			baseUrl: 'https://api.test/v1x/',
		})),
		getNode: () => ({
			name: 'Fidz',
			type: 'n8n-nodes-fidz.fidz',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		}),
		getNodeParameter: (name: string) => params[name],
		getWorkflowStaticData: () => staticData,
		getNodeWebhookUrl: () => 'https://n8n.test/webhook/abc',
		continueOnFail: () => false,
		logger: { warn: vi.fn() },
		helpers: {
			httpRequestWithAuthentication: vi.fn(async (_cred: string, options: Call) => {
				calls.push(options);
				const result = respond(options);
				if (result instanceof Error) throw result;
				return result;
			}),
		},
		...extra,
	};
	return context;
}

export function apiError(status: number, code: string, message: string) {
	return Object.assign(new Error(`Request failed with status code ${status}`), {
		response: { status, body: { error: { code, message } } },
	});
}
