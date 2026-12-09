export interface FidzApiErrorInfo {
	code?: string;
	message: string;
	httpCode?: string;
}

type Loose = {
	[key: string]: Loose;
};

function parseMaybeJson(value: unknown): unknown {
	if (typeof value !== 'string') return value;
	try {
		return JSON.parse(value);
	} catch {
		return undefined;
	}
}

function pickApiError(candidate: unknown): { code?: string; message?: string } | undefined {
	const parsed = parseMaybeJson(candidate) as { error?: unknown } | undefined;
	if (!parsed || typeof parsed !== 'object') return undefined;
	const inner = parsed.error as { code?: unknown; message?: unknown } | undefined;
	if (!inner || typeof inner !== 'object' || typeof inner.message !== 'string') return undefined;
	return {
		code: typeof inner.code === 'string' ? inner.code : undefined,
		message: inner.message,
	};
}

export function extractFidzError(error: unknown): FidzApiErrorInfo {
	const err = (error ?? {}) as Loose;
	const candidates = [
		err.response?.body,
		err.response?.data,
		err.cause?.response?.body,
		err.cause?.response?.data,
		err.context?.data,
		err.error,
		err.body,
	];
	const httpRaw = err.httpCode ?? err.response?.status ?? err.statusCode ?? err.cause?.status;
	const httpCode = httpRaw === undefined ? undefined : String(httpRaw);

	for (const candidate of candidates) {
		const found = pickApiError(candidate) ?? pickApiError({ error: candidate });
		if (found?.message) return { code: found.code, message: found.message, httpCode };
	}

	const fallback =
		typeof err.message === 'string' && err.message ? err.message : 'A chamada à Fidz falhou';
	return { message: fallback, httpCode };
}
