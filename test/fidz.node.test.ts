import type { IExecuteFunctions } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { Fidz } from '../nodes/Fidz/Fidz.node';
import { apiError, fakeContext } from './helpers';

const node = new Fidz();
const run = (ctx: ReturnType<typeof fakeContext>) =>
	node.execute.call(ctx as unknown as IExecuteFunctions);

function exec(
	params: Record<string, unknown>,
	respond: Parameters<typeof fakeContext>[0],
	cof = false,
) {
	return fakeContext(respond, params, {
		getInputData: () => [{ json: {} }],
		continueOnFail: () => cof,
	});
}

describe('Fidz node', () => {
	it('gets a customer by phone with Bearer auth against the configured base URL', async () => {
		const ctx = exec({ resource: 'customer', operation: 'get', phone: '11999990000' }, () => ({
			id: 'c1',
		}));
		const [out] = await run(ctx);
		expect(out[0].json).toEqual({ id: 'c1' });
		expect(ctx.calls[0]).toMatchObject({
			method: 'GET',
			url: 'https://api.test/v1x/v1/customers',
			qs: { phone: '11999990000' },
		});
		expect(ctx.helpers.httpRequestWithAuthentication.mock.calls[0][0]).toBe('fidzApi');
	});

	it('gets a customer by CPF with the CPF in the body, never in the URL', async () => {
		const ctx = exec({ resource: 'customer', operation: 'getByCpf', cpf: '529.982.247-25' }, () => ({
			id: -1,
			name: null,
			phone: null,
			cpf_masked: '***.982.247-**',
			pending_cpf: true,
		}));
		const [out] = await run(ctx);
		expect(out[0].json).toMatchObject({ phone: null, cpf_masked: '***.982.247-**', pending_cpf: true });
		expect(ctx.calls[0]).toMatchObject({
			method: 'POST',
			url: 'https://api.test/v1x/v1/customers/search',
			body: { cpf: '529.982.247-25' },
		});
		expect(ctx.calls[0].qs).toBeUndefined();
	});

	const sale = { resource: 'sale', operation: 'register', externalId: 'PED-2', amount: 10 };

	it('registers a sale by CPF when there is no phone and passes pending_cpf through', async () => {
		const ctx = exec({ ...sale, phone: '', cpf: '52998224725', additionalFields: {} }, () => ({
			new_customer: true,
			pending_cpf: true,
			customer: null,
		}));
		const [out] = await run(ctx);
		expect(out[0].json).toEqual({ new_customer: true, pending_cpf: true, customer: null });
		expect(ctx.calls[0].body).toEqual({
			external_id: 'PED-2',
			cpf: '52998224725',
			amount_cents: 1000,
		});
	});

	it('does not send the CPF when there is a phone', async () => {
		const ctx = exec(
			{ ...sale, phone: '11999990000', cpf: '52998224725', additionalFields: {} },
			() => ({}),
		);
		await run(ctx);
		expect(ctx.calls[0].body).not.toHaveProperty('cpf');
		expect(ctx.calls[0].body).toHaveProperty('phone', '11999990000');
	});

	it('rejects a sale without phone and CPF before calling the API', async () => {
		const ctx = exec({ ...sale, phone: '', cpf: ' ', additionalFields: {} }, () => ({}));
		await expect(run(ctx)).rejects.toThrow('Informe o celular (Phone) ou o CPF do cliente');
		expect(ctx.calls).toHaveLength(0);
	});

	it('creates a customer', async () => {
		const ctx = exec(
			{ resource: 'customer', operation: 'create', phone: '11999990000', name: 'Ana' },
			() => ({ id: 'c1' }),
		);
		await run(ctx);
		expect(ctx.calls[0]).toMatchObject({
			method: 'POST',
			url: 'https://api.test/v1x/v1/customers',
			body: { phone: '11999990000', name: 'Ana' },
		});
	});

	it('registers a sale converting BRL to cents and sending optional fields', async () => {
		const ctx = exec(
			{
				resource: 'sale',
				operation: 'register',
				externalId: 'PED-1',
				phone: '11999990000',
				amount: 19.9,
				additionalFields: { name: 'Ana', unitId: 'u1' },
			},
			() => ({ id: 's1' }),
		);
		await run(ctx);
		expect(ctx.calls[0].body).toEqual({
			external_id: 'PED-1',
			phone: '11999990000',
			amount_cents: 1990,
			name: 'Ana',
			unit_id: 'u1',
		});
	});

	it('cancels a sale, encoding the external ID in the path', async () => {
		const ctx = exec({ resource: 'sale', operation: 'cancel', externalId: 'PED/1 a' }, () => ({
			already: false,
		}));
		await run(ctx);
		expect(ctx.calls[0]).toMatchObject({
			method: 'POST',
			url: 'https://api.test/v1x/v1/sales/PED%2F1%20a/cancel',
		});
	});

	it('maps API errors to NodeApiError carrying the API message and code', async () => {
		const ctx = exec({ resource: 'customer', operation: 'get', phone: '1' }, () =>
			apiError(404, 'customer_not_found', 'Cliente não encontrado'),
		);
		const error = await run(ctx).catch((e) => e);
		expect(error).toBeInstanceOf(NodeApiError);
		expect(error.message).toBe('Cliente não encontrado');
		expect(error.description).toBe('customer_not_found');
	});

	it('rejects a non-positive amount before calling the API', async () => {
		const ctx = exec(
			{
				resource: 'sale',
				operation: 'register',
				externalId: 'x',
				phone: '1',
				amount: 0,
				additionalFields: {},
			},
			() => ({}),
		);
		await expect(run(ctx)).rejects.toThrow('Amount must be greater than zero');
		expect(ctx.calls).toHaveLength(0);
	});

	it('returns the error as an item when Continue On Fail is set', async () => {
		const ctx = exec(
			{ resource: 'customer', operation: 'get', phone: '1' },
			() => apiError(401, 'unauthorized', 'Chave inválida'),
			true,
		);
		const [out] = await run(ctx);
		expect(out).toEqual([{ json: { error: 'Chave inválida' }, pairedItem: { item: 0 } }]);
	});

	it('loads units from /v1/me', async () => {
		const ctx = fakeContext(() => ({ units: [{ id: 'u1', name: 'Centro' }] }));
		const options = await node.methods.loadOptions.getUnits.call(ctx as never);
		expect(options).toEqual([{ name: 'Centro', value: 'u1' }]);
		expect(ctx.calls[0].url).toBe('https://api.test/v1x/v1/me');
	});
});
