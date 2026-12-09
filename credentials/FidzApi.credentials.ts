import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class FidzApi implements ICredentialType {
	name = 'fidzApi';

	displayName = 'Fidz API';

	icon: Icon = {
		light: 'file:../nodes/Fidz/fidz.svg',
		dark: 'file:../nodes/Fidz/fidz.dark.svg',
	};

	documentationUrl = 'https://github.com/KofeDev/n8n-nodes-fidz#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Chave da API',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Criada pelo dono da loja na Gestão › Configurações › Integrações › API e automações',
		},
		{
			displayName: 'URL Base',
			name: 'baseUrl',
			type: 'string',
			default: 'https://lyrsuqkjgjyntploslpv.supabase.co/functions/v1/api',
			required: true,
			description: 'Endereço da API da Fidz, sem barra no final',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/v1/me',
			method: 'GET',
		},
	};
}
