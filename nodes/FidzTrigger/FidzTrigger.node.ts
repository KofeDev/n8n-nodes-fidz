import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { listHooks, subscribeBody } from '../Fidz/shared/hooks';
import { verifySignature } from '../Fidz/shared/signature';
import { fidzApiRequest } from '../Fidz/shared/transport';

export class FidzTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Fidz Trigger',
		name: 'fidzTrigger',
		icon: { light: 'file:fidz.svg', dark: 'file:fidz.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle:
			'={{ $parameter["events"].map((event) => ({ "balance.earned": "Saldo ganho", "customer.created": "Cliente novo", "reward.redeemed": "Resgate" })[event]).join(", ") }}',
		description: 'Inicia o fluxo quando algo acontece na sua loja Fidz',
		defaults: {
			name: 'Fidz Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'fidzApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Eventos',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['customer.created'],
				options: [
					{
						name: 'Saldo Ganho',
						value: 'balance.earned',
						description: 'O cliente ganhou selos, pontos ou cashback',
					},
					{
						name: 'Cliente Novo',
						value: 'customer.created',
						description: 'Um cliente entrou no programa de fidelidade da loja',
					},
					{
						name: 'Resgate',
						value: 'reward.redeemed',
						description: 'O cliente usou o prêmio, pontos ou cashback',
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (!data.hookId) return false;
				const hooks = listHooks(await fidzApiRequest.call(this, 'GET', '/v1/hooks'));
				return hooks.some((hook) => hook.id === data.hookId);
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				const url = this.getNodeWebhookUrl('default') as string;
				const events = this.getNodeParameter('events') as string[];

				const created = (await fidzApiRequest.call(
					this,
					'POST',
					'/v1/hooks',
					subscribeBody(url, events),
				)) as IDataObject;
				if (!created.id || !created.secret) return false;

				data.hookId = created.id as string;
				data.secret = created.secret as string;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (data.hookId) {
					try {
						await fidzApiRequest.call(this, 'DELETE', `/v1/hooks/${data.hookId}`);
					} catch (error) {
						this.logger.warn(
							`Fidz: não foi possível remover o webhook ${data.hookId}: ${(error as Error).message}`,
						);
						return false;
					}
				}
				delete data.hookId;
				delete data.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const data = this.getWorkflowStaticData('node');
		const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body);
		const header = this.getHeaderData()['fidz-signature'] as string | undefined;

		if (
			!verifySignature(String(data.secret ?? ''), header, rawBody, Math.floor(Date.now() / 1000))
		) {
			const res = this.getResponseObject();
			res.status(401).json({ error: 'invalid signature' });
			return { noWebhookResponse: true };
		}

		const events = this.getNodeParameter('events') as string[];
		const body = this.getBodyData();
		if (typeof body.type === 'string' && !events.includes(body.type)) {
			return { webhookResponse: { ignored: true } };
		}

		return { workflowData: [this.helpers.returnJsonArray(body)] };
	}
}
