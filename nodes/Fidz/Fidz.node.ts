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
		subtitle:
			'={{ ({ get: "Buscar cliente", getByCpf: "Buscar cliente por CPF", create: "Cadastrar cliente", register: "Registrar venda", cancel: "Cancelar venda" })[$parameter["operation"]] }}',
		description: 'Busca clientes e registra ou cancela vendas na Fidz',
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
				displayName: 'Recurso',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Cliente', value: 'customer' },
					{ name: 'Venda', value: 'sale' },
				],
				default: 'customer',
			},
			{
				displayName: 'Operação',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['customer'] } },
				options: [
					{
						name: 'Cadastrar',
						value: 'create',
						description: 'Cadastra um cliente sem venda',
						action: 'Cadastrar cliente',
					},
					{
						name: 'Buscar',
						value: 'get',
						description: 'Busca um cliente e o saldo pelo celular',
						action: 'Buscar cliente',
					},
					{
						name: 'Buscar Por CPF',
						value: 'getByCpf',
						description: 'Busca um cliente e o saldo pelo CPF',
						action: 'Buscar cliente por CPF',
					},
				],
				default: 'get',
			},
			{
				displayName: 'Operação',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['sale'] } },
				options: [
					{
						name: 'Cancelar',
						value: 'cancel',
						description: 'Cancela uma venda pelo ID externo e retira o que ela rendeu',
						action: 'Cancelar venda',
					},
					{
						name: 'Registrar',
						value: 'register',
						description: 'Registra uma venda e credita o cliente',
						action: 'Registrar venda',
					},
				],
				default: 'register',
			},
			{
				displayName: 'Celular',
				name: 'phone',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['customer'], operation: ['get', 'create'] } },
				description: 'Celular do cliente, com DDD',
			},
			{
				displayName: 'Celular',
				name: 'phone',
				type: 'string',
				default: '',
				displayOptions: { show: { resource: ['sale'], operation: ['register'] } },
				description: 'Celular do cliente, com DDD. Informe o celular ou o CPF.',
			},
			{
				displayName: 'CPF',
				name: 'cpf',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['customer'], operation: ['getByCpf'] } },
				description: 'CPF do cliente, 11 dígitos, com ou sem pontuação',
			},
			{
				displayName: 'CPF',
				name: 'cpf',
				type: 'string',
				default: '',
				displayOptions: { show: { resource: ['sale'], operation: ['register'] } },
				description:
					'Usado só quando não há celular. O saldo fica guardado no CPF até o cliente informá-lo no app da Fidz.',
			},
			{
				displayName: 'Nome',
				name: 'name',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['customer'], operation: ['create'] } },
				description: 'Nome do cliente',
			},
			{
				displayName: 'ID Externo',
				name: 'externalId',
				type: 'string',
				required: true,
				default: '',
				displayOptions: { show: { resource: ['sale'], operation: ['register', 'cancel'] } },
				description:
					'Identificador da venda no seu sistema (até 100 caracteres). Repetir o mesmo não registra a venda duas vezes.',
			},
			{
				displayName: 'Valor (R$)',
				name: 'amount',
				type: 'number',
				required: true,
				typeOptions: { minValue: 0.01, numberPrecision: 2 },
				default: 0,
				displayOptions: { show: { resource: ['sale'], operation: ['register'] } },
				description: 'Valor pago, em reais',
			},
			{
				displayName: 'Campos Adicionais',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Adicionar Campo',
				default: {},
				displayOptions: { show: { resource: ['sale'], operation: ['register'] } },
				options: [
					{
						displayName: 'Nome',
						name: 'name',
						type: 'string',
						default: '',
						description: 'Usado se o cliente for cadastrado nesta venda',
					},
					{
						displayName: 'Unidade Name or ID',
						name: 'unitId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getUnits' },
						default: '',
						description:
							'Obrigatória só se a loja tem mais de uma unidade ativa. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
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
						throw new NodeOperationError(this.getNode(), 'O valor deve ser maior que zero', {
							itemIndex: i,
						});
					}
					const extra = this.getNodeParameter('additionalFields', i) as IDataObject;
					const phone = String(this.getNodeParameter('phone', i) ?? '').trim();
					const cpf = String(this.getNodeParameter('cpf', i) ?? '').trim();
					if (!phone && !cpf) {
						throw new NodeOperationError(this.getNode(), 'Informe o celular ou o CPF do cliente', {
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
						`A operação "${operation}" não existe para "${resource}"`,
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
