import { describe, expect, it } from 'vitest';
import { toCents } from '../nodes/Fidz/shared/amount';

describe('toCents', () => {
	it('converts reais to cents without float drift', () => {
		expect(toCents(10)).toBe(1000);
		expect(toCents(19.9)).toBe(1990);
		expect(toCents(0.29)).toBe(29);
		expect(toCents(1.005)).toBe(101);
		expect(toCents(1234.56)).toBe(123456);
	});

	it('rejects zero, negative and non-finite amounts', () => {
		expect(toCents(0)).toBeUndefined();
		expect(toCents(-5)).toBeUndefined();
		expect(toCents(NaN)).toBeUndefined();
		expect(toCents(Infinity)).toBeUndefined();
		expect(toCents(0.001)).toBeUndefined();
	});
});
