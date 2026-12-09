export function toCents(amount: number): number | undefined {
	if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return undefined;
	const cents = Math.round(Number((amount * 100).toPrecision(15)));
	return cents > 0 ? cents : undefined;
}
