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
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Created by the store owner in Fidz Gestão › Configurações › Integrações › API e automações',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://lyrsuqkjgjyntploslpv.supabase.co/functions/v1/api',
			required: true,
			description: 'Base URL of the Fidz public API, without a trailing slash',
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
