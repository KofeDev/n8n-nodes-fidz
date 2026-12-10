import type {
	IDataObject,
	IExecuteFunctions,
	JsonObject,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { toCents } from './shared/amount';
import { fidzApiRequest } from './shared/transport';

export class Fidz implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Fidz',
		name: 'fidz',
		icon: { light: 'file:fidz.svg', dark: 'file:fidz.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Look up customers and register or cancel sales in Fidz',
		defaults: {
			name: 'Fidz',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'fidzApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Customer', value: 'customer' },
					{ name: 'Sale', value: 'sale' },
				],
				default: 'customer',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['customer'] } },
				options: [
					{
						name: 'Create',
						value: 'create',
						description: 'Register a customer without a sale',
						action: 'Create a customer',
					},
					{
						name: 'Get',
						value: 'get',
						description: 'Get a customer and their balance by phone number',
						action: 'Get a customer',
					},
					{
						name: 'Get by CPF',
						value: 'getByCpf',
						description: 'Get a customer and their balance by CPF (Brazilian taxpayer ID)',
						action: 'Get a customer by CPF',
					},
				],
				default: 'get',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['sale'] } },
				options: [
					{
						name: 'Cancel',
						value: 'cancel',
						description: 'Cancel a sale by its external ID and take back what it earned',
						action: 'Cancel a sale',
					},
					{
						name: 'Register',
						value: 'register',
						description: 'Register a sale and credit the customer',
						action: 'Register a sale',
					},
				],
				default: 'register',
			},
			{
				displayName: 'Phone',
				name: 'phone',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['customer'], operation: ['get', 'create'] } },
				description: 'Customer mobile phone number, with area code',
			},
			{
				displayName: 'Phone',
				name: 'phone',
				type: 'string',
				default: '',
				displayOptions: { show: { resource: ['sale'], operation: ['register'] } },
				description: 'Customer mobile phone number, with area code. Fill in Phone or CPF.',
			},
			{
				displayName: 'CPF',
				name: 'cpf',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['customer'], operation: ['getByCpf'] } },
				description: 'Customer CPF, 11 digits, with or without punctuation',
			},
			{
				displayName: 'CPF',
				name: 'cpf',
				type: 'string',
				default: '',
				displayOptions: { show: { resource: ['sale'], operation: ['register'] } },
				description:
					'Customer CPF, used only when there is no phone. While the store only knows the customer by CPF, the result has pending_cpf true and no customer.',
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['customer'], operation: ['create'] } },
				description: 'Customer name',
			},
			{
				displayName: 'External ID',
				name: 'externalId',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['sale'], operation: ['register', 'cancel'] } },
				description:
					'Your own identifier for the sale (up to 100 characters). Sending the same one again does not register the sale twice.',
			},
			{
				displayName: 'Amount (BRL)',
				name: 'amount',
				type: 'number',
				required: true,
				typeOptions: { minValue: 0.01, numberPrecision: 2 },
				default: 0,
				displayOptions: { show: { resource: ['sale'], operation: ['register'] } },
				description: 'Amount paid, in reais. It is sent to Fidz in cents.',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['sale'], operation: ['register'] } },
				options: [
					{
						displayName: 'Customer Name',
						name: 'name',
						type: 'string',
						default: '',
						description: 'Name used if the customer is created by this sale',
					},
					{
						displayName: 'Unit Name or ID',
						name: 'unitId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getUnits' },
						default: '',
						description:
							'Unit where the sale happened. Required only when the store has more than one active unit. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getUnits(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const me = (await fidzApiRequest.call(this, 'GET', '/v1/me')) as {
					units?: Array<{ id: string; name?: string }>;
					company?: { units?: Array<{ id: string; name?: string }> };
				};
				const units = me.units ?? me.company?.units ?? [];
				return units.map((unit) => ({ name: unit.name ?? unit.id, value: unit.id }));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				let response: IDataObject;

				if (resource === 'customer' && operation === 'get') {
					const phone = this.getNodeParameter('phone', i) as string;
					response = await fidzApiRequest.call(this, 'GET', '/v1/customers', undefined, { phone });
				} else if (resource === 'customer' && operation === 'getByCpf') {
					response = await fidzApiRequest.call(this, 'POST', '/v1/customers/search', {
						cpf: this.getNodeParameter('cpf', i) as string,
					});
				} else if (resource === 'customer' && operation === 'create') {
					response = await fidzApiRequest.call(this, 'POST', '/v1/customers', {
						phone: this.getNodeParameter('phone', i) as string,
						name: this.getNodeParameter('name', i) as string,
					});
				} else if (resource === 'sale' && operation === 'register') {
					const amountCents = toCents(this.getNodeParameter('amount', i) as number);
					if (amountCents === undefined) {
						throw new NodeOperationError(this.getNode(), 'Amount must be greater than zero', {
							itemIndex: i,
						});
					}
					const extra = this.getNodeParameter('additionalFields', i) as IDataObject;
					const phone = String(this.getNodeParameter('phone', i) ?? '').trim();
					const cpf = String(this.getNodeParameter('cpf', i) ?? '').trim();
					if (!phone && !cpf) {
						throw new NodeOperationError(this.getNode(), 'Informe o celular (Phone) ou o CPF do cliente', {
							itemIndex: i,
						});
					}
					const body: IDataObject = {
						external_id: this.getNodeParameter('externalId', i) as string,
						...(phone ? { phone } : { cpf }),
						amount_cents: amountCents,
					};
					if (extra.name) body.name = extra.name;
					if (extra.unitId) body.unit_id = extra.unitId;
					response = await fidzApiRequest.call(this, 'POST', '/v1/sales', body);
				} else if (resource === 'sale' && operation === 'cancel') {
					const externalId = this.getNodeParameter('externalId', i) as string;
					response = await fidzApiRequest.call(
						this,
						'POST',
						`/v1/sales/${encodeURIComponent(externalId)}/cancel`,
					);
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not supported for "${resource}"`,
						{ itemIndex: i },
					);
				}

				returnData.push({ json: response, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, {
					itemIndex: i,
					message: (error as Error).message,
				});
			}
		}

		return [returnData];
	}
}
