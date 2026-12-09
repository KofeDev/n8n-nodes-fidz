import type { IHookFunctions, IWebhookFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { FidzTrigger } from '../nodes/FidzTrigger/FidzTrigger.node';
import { computeSignature } from '../nodes/Fidz/shared/signature';
import { fakeContext } from './helpers';

const trigger = new FidzTrigger();
const hooks = trigger.webhookMethods.default;
const asHook = (c: ReturnType<typeof fakeContext>) => c as unknown as IHookFunctions;

describe('FidzTrigger hook lifecycle', () => {
	it('create: subscribes with source n8n and stores id and secret', async () => {
		const ctx = fakeContext(() => ({ id: 'h1', secret: 'whsec_1' }), {
			events: ['customer.created', 'balance.earned'],
		});
		expect(await hooks.create.call(asHook(ctx))).toBe(true);
		expect(ctx.calls[0]).toMatchObject({
			method: 'POST',
			url: 'https://api.test/v1x/v1/hooks',
			body: {
				url: 'https://n8n.test/webhook/abc',
				events: ['customer.created', 'balance.earned'],
				source: 'n8n',
			},
		});
		expect(ctx.staticData).toEqual({ hookId: 'h1', secret: 'whsec_1' });
	});

	it('create: subscribing the same URL again returns the same hook and secret', async () => {
		const ctx = fakeContext(() => ({ id: 'h1', secret: 'whsec_1' }), {
			events: ['reward.redeemed'],
		});
		expect(await hooks.create.call(asHook(ctx))).toBe(true);
		expect(await hooks.create.call(asHook(ctx))).toBe(true);
		expect(ctx.calls.map((c) => c.method)).toEqual(['POST', 'POST']);
		expect(ctx.staticData).toEqual({ hookId: 'h1', secret: 'whsec_1' });
	});

	it('create: fails when the API does not return id and secret', async () => {
		const ctx = fakeContext(() => ({ id: 'h1' }), { events: ['reward.redeemed'] });
		expect(await hooks.create.call(asHook(ctx))).toBe(false);
	});

	it('checkExists: false without stored id, true only when the API lists it', async () => {
		const none = fakeContext(() => ({ hooks: [] }));
		expect(await hooks.checkExists.call(asHook(none))).toBe(false);
		expect(none.calls).toHaveLength(0);

		const present = fakeContext(() => [{ id: 'h1', url: 'https://n8n.test/webhook/abc' }]);
		present.staticData.hookId = 'h1';
		expect(await hooks.checkExists.call(asHook(present))).toBe(true);

		const gone = fakeContext(() => ({ hooks: [{ id: 'other' }] }));
		gone.staticData.hookId = 'h1';
		expect(await hooks.checkExists.call(asHook(gone))).toBe(false);
	});

	it('delete: calls DELETE /v1/hooks/{id} and clears static data', async () => {
		const ctx = fakeContext(() => ({}));
		ctx.staticData.hookId = 'h1';
		ctx.staticData.secret = 's';
		expect(await hooks.delete.call(asHook(ctx))).toBe(true);
		expect(ctx.calls[0]).toMatchObject({
			method: 'DELETE',
			url: 'https://api.test/v1x/v1/hooks/h1',
		});
		expect(ctx.staticData).toEqual({});
	});
});

function webhookCtx(secret: string, header: string | undefined, body: string, events: string[]) {
	const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
	const parsed = JSON.parse(body);
	const ctx = fakeContext(
		() => ({}),
		{ events },
		{
			getRequestObject: () => ({ rawBody: Buffer.from(body), body: parsed }),
			getResponseObject: () => res,
			getHeaderData: () => (header ? { 'fidz-signature': header } : {}),
			getBodyData: () => parsed,
			helpers: { returnJsonArray: (d: unknown) => [{ json: d }] },
		},
	);
	ctx.staticData.secret = secret;
	return { ctx: ctx as unknown as IWebhookFunctions, res };
}

describe('FidzTrigger webhook', () => {
	const body = JSON.stringify({ type: 'balance.earned', delta: 5 });
	const now = Math.floor(Date.now() / 1000);
	const sign = (t: number) => `t=${t},v1=${computeSignature('whsec_1', String(t), body)}`;

	it('emits the event when the signature is valid', async () => {
		const { ctx } = webhookCtx('whsec_1', sign(now), body, ['balance.earned']);
		const out = await trigger.webhook.call(ctx);
		expect(out.workflowData?.[0][0].json).toEqual({ type: 'balance.earned', delta: 5 });
	});

	it('answers 401 and emits nothing for a bad signature or a stale timestamp', async () => {
		for (const header of [undefined, 't=1,v1=00', sign(now - 600)]) {
			const { ctx, res } = webhookCtx('whsec_1', header, body, ['balance.earned']);
			const out = await trigger.webhook.call(ctx);
			expect(res.status).toHaveBeenCalledWith(401);
			expect(out).toEqual({ noWebhookResponse: true });
		}
	});

	it('ignores signed events that were not selected', async () => {
		const { ctx } = webhookCtx('whsec_1', sign(now), body, ['customer.created']);
		const out = await trigger.webhook.call(ctx);
		expect(out.workflowData).toBeUndefined();
	});
});
