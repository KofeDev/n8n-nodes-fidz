import { describe, expect, it } from 'vitest';
import { extractFidzError } from '../nodes/Fidz/shared/errors';
import { apiError } from './helpers';

describe('extractFidzError', () => {
	it('reads { error: { code, message } } from the response body', () => {
		expect(extractFidzError(apiError(404, 'customer_not_found', 'Cliente não encontrado'))).toEqual(
			{
				code: 'customer_not_found',
				message: 'Cliente não encontrado',
				httpCode: '404',
			},
		);
	});

	it('reads a JSON string body and the cause response', () => {
		const err = {
			cause: {
				response: { data: '{"error":{"code":"rate_limited","message":"Muitas requisições"}}' },
			},
			httpCode: 429,
		};
		expect(extractFidzError(err)).toEqual({
			code: 'rate_limited',
			message: 'Muitas requisições',
			httpCode: '429',
		});
	});

	it('falls back to the error message when the body is not the API shape', () => {
		expect(extractFidzError(new Error('socket hang up'))).toEqual({
			message: 'socket hang up',
			httpCode: undefined,
		});
		expect(extractFidzError(undefined).message).toBe('A chamada à Fidz falhou');
	});
});
