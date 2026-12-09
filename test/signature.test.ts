import { describe, expect, it } from 'vitest';
import { computeSignature, verifySignature } from '../nodes/Fidz/shared/signature';

const secret = 'whsec_test';
const body = '{"type":"customer.created"}';
const t = '1700000000';

describe('verifySignature', () => {
	it('matches fixed HMAC-SHA256 vectors computed with openssl', () => {
		expect(computeSignature('key', '1', 'body')).toBe(
			'91b5374b153842ad05b2c4eab9349b8321b14703165bd3fb8b034dfb8be98ae5',
		);
		expect(computeSignature(secret, t, body)).toBe(
			'382bc86b77b5209eddcf7a12854f8a09a6535b86f161334785573cf526fb694c',
		);
	});

	it('accepts a valid signature inside the tolerance', () => {
		const header = `t=${t},v1=${computeSignature(secret, t, body)}`;
		expect(verifySignature(secret, header, body, 1700000000)).toBe(true);
		expect(verifySignature(secret, header, body, 1700000299)).toBe(true);
	});

	it('rejects outside the 5-minute tolerance, in both directions', () => {
		const header = `t=${t},v1=${computeSignature(secret, t, body)}`;
		expect(verifySignature(secret, header, body, 1700000301)).toBe(false);
		expect(verifySignature(secret, header, body, 1699999699)).toBe(false);
	});

	it('rejects a tampered body, wrong secret, missing or malformed header', () => {
		const header = `t=${t},v1=${computeSignature(secret, t, body)}`;
		expect(verifySignature(secret, header, body + ' ', 1700000000)).toBe(false);
		expect(verifySignature('other', header, body, 1700000000)).toBe(false);
		expect(verifySignature(secret, undefined, body, 1700000000)).toBe(false);
		expect(verifySignature(secret, 'garbage', body, 1700000000)).toBe(false);
		expect(verifySignature(secret, `t=${t},v1=zz`, body, 1700000000)).toBe(false);
		expect(verifySignature('', header, body, 1700000000)).toBe(false);
	});
});
