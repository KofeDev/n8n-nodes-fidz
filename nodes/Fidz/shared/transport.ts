import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { extractFidzError } from './errors';

type FidzContext = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

export async function fidzApiRequest(
	this: FidzContext,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('fidzApi');
	const baseUrl = String(credentials.baseUrl).replace(/\/+$/, '');

	try {
		return await this.helpers.httpRequestWithAuthentication.call(this, 'fidzApi', {
			method,
			url: `${baseUrl}${path}`,
			body,
			qs,
			json: true,
		});
	} catch (error) {
		const info = extractFidzError(error);
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: info.message,
			description: info.code,
			httpCode: info.httpCode,
		});
	}
}
