import { createHmac, timingSafeEqual } from 'crypto';

export const SIGNATURE_TOLERANCE_SECONDS = 300;

export function computeSignature(secret: string, timestamp: string, rawBody: string): string {
	return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

export function verifySignature(
	secret: string,
	header: string | undefined,
	rawBody: string,
	nowSeconds: number,
	toleranceSeconds: number = SIGNATURE_TOLERANCE_SECONDS,
): boolean {
	if (!secret || !header) return false;

	let timestamp: string | undefined;
	const signatures: string[] = [];
	for (const part of header.split(',')) {
		const index = part.indexOf('=');
		if (index < 0) continue;
		const key = part.slice(0, index).trim();
		const value = part.slice(index + 1).trim();
		if (key === 't') timestamp = value;
		else if (key === 'v1') signatures.push(value);
	}
	if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) return false;
	if (Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds) return false;

	const expected = Buffer.from(computeSignature(secret, timestamp, rawBody), 'hex');
	return signatures.some((candidate) => {
		if (!/^[0-9a-f]+$/i.test(candidate)) return false;
		const received = Buffer.from(candidate, 'hex');
		return received.length === expected.length && timingSafeEqual(received, expected);
	});
}
