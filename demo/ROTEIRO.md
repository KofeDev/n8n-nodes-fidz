# Roteiro do vídeo de verificação (n8n-nodes-fidz 0.2.0)

Uma tomada só, sem cortes, no Loom, em até 5 minutos. Tudo roda no seu Mac, contra o Supabase local
`fidz-local`. Nunca produção.

Ensaiado no n8n 3.5.5: instalação pelo npm, teste da credencial, as quatro ações do roteiro (a de CPF
inclusa) e o node como ferramenta do AI Agent (com um modelo falso local no lugar do modelo real).

Os arquivos `up.sh`, `api.sh`, `seed.sh` e `.env.demo` ficam só nesta máquina (fora do git).

## Antes de gravar

1. No terminal, nesta pasta (`n8n-nodes-fidz/demo`): `./up.sh`. Tem que terminar com a resposta da
   API terminando em `[200]` e o endereço do n8n.
2. Abra http://localhost:5678 e entre com `N8N_EMAIL` e `N8N_PASSWORD` do `.env.demo`.
3. Se aparecer o convite do n8n Assistant, clique em **Set up later in Settings**. Se aparecer o balão
   "Press N to browse nodes", clique em **Got it**.
4. **Crie antes a credencial do modelo de IA, com a sua chave** (OpenAI ou Anthropic): menu inicial →
   **Credentials** → criar credencial → **OpenAI** (ou **Anthropic**) → cole a chave → **Save**. A sua
   chave não aparece no vídeo. Um teste custa centavos.
5. Confira em **Settings → Community nodes** que `n8n-nodes-fidz` **não** está instalado.
6. Copie a chave da API da loja de teste sem mostrá-la na tela:

   ```sh
   grep FIDZ_API_KEY .env.demo | cut -d= -f2 | tr -d '\n' | pbcopy
   ```

7. Deixe este roteiro em outra tela (ou no celular), feche abas e notificações, e abra o Loom gravando
   só a aba do n8n.

### Valores para colar

| Campo | Valor |
| --- | --- |
| Pacote npm | `n8n-nodes-fidz@0.2.0` |
| API Key | a chave do arquivo `.env.demo` (já copiada no passo 6) |
| Base URL | `http://supabase_kong_fidz-local:8000/functions/v1/api` |
| Celular da cliente (Ana Souza, 60 pontos) | `48988770001` |
| External ID da venda | `venda-001` |
| Valor da venda | `25.90` |
| CPF da Ana (opcional) | `52998224725` |
| Pergunta ao agente | `Qual o saldo de pontos do cliente com celular 48988770001?` |

## Gravação

As falas são opcionais, em inglês porque quem assiste é a equipe do n8n.

### 1. Instalar o node pelo npm (0:00 – 1:00)

1. **Settings** (menu do avatar, embaixo à esquerda) → **Community nodes** → **Install a community node**.
2. Em **npm Package Name**, `n8n-nodes-fidz@0.2.0`.
3. Marque **I understand the risks…** → **Install**. Leva uns 30 segundos.
4. Mostre o pacote na lista, com a versão.

> "Installing n8n-nodes-fidz version 0.2.0 from npm. This is a local test instance with test data."

### 2. Workflow, node e credencial (1:00 – 2:10)

1. Volte ao início e crie um workflow (**+** no canto superior esquerdo → **Workflow**).
2. **Add first step…** → **Trigger manually**.
3. Clique no **+** à direita do gatilho, busque `Fidz`, clique em **Fidz**. Mostre as 5 ações e o
   "Package version 0.2.0" no rodapé.
4. Escolha **Get a customer**.
5. No node, clique em **Connect to Fidz**.
6. **API Key**: cole a chave.
7. **Base URL**: **apague o endereço que vem preenchido** (é o de produção) e cole o da tabela.
8. **Save**. Espere o aviso verde **Connection tested successfully** e deixe uns 2 segundos na tela.
9. Feche a janela da credencial.

> "The credential test calls GET /v1/me. The base URL points to my local test server."

### 3. Ações mais comuns (2:10 – 3:30)

No mesmo node, trocando **Resource** e **Operation**. Depois de cada **Execute step**, mostre a saída.

| # | Resource / Operation | Preencher | O que aparece |
| --- | --- | --- | --- |
| 1 | Customer / Get | Phone `48988770001` | Ana Souza, 60 pontos, café grátis disponível |
| 2 | Sale / Register | Phone `48988770001`, External ID `venda-001`, Amount (BRL) `25.90` | ganhou 25 pontos, saldo 85 |
| 3 | Sale / Cancel | External ID `venda-001` | retirou 25 pontos, saldo 60 |
| 4 | Customer / Get by CPF (só se estiver com tempo) | CPF `52998224725` | Ana Souza |

Feche o node (**X**). Não aperte letras com o canvas em foco: são atalhos (`d` desativa o node).

> "Get a customer, register a sale, cancel it. Fidz calculates the points on the server."

### 4. Node como ferramenta de um AI Agent (3:30 – 4:40)

1. Crie outro workflow (**+** → **Workflow**).
2. **Add first step…** → **On chat message**. Feche a janela do node (**X**).
3. Botão **+** na barra da direita, busque `AI Agent`, clique em **AI Agent**. Feche a janela (**X**).
4. No **+** de **Chat Model**, escolha **OpenAI Chat Model** (ou **Anthropic Chat Model**). A
   credencial criada antes já vem selecionada. Feche.
5. No **+** de **Tool**, busque `Fidz` e escolha **Fidz Tool**.
6. Confira **Resource** `Customer`, **Operation** `Get`. No campo **Phone**, clique no ícone de
   estrelas à direita (o modelo preenche o valor). Feche.
7. No chat, embaixo (se não estiver aberto, **Open chat**), envie a pergunta da tabela.
8. Espere a resposta e mostre, em **Logs**, a chamada **Get a customer in Fidz** dentro do AI Agent.

> "The Fidz node works as a tool: the agent chose to call it and answered with the real balance."

## Para gravar de novo

- **Settings → Community nodes** → **…** do `n8n-nodes-fidz` → **Uninstall**.
- Apague os dois workflows e a credencial **Fidz** (mantenha a do modelo de IA).
- Troque o External ID (`venda-002`, `venda-003`…): repetir um já usado devolve `replayed: true`.

## Depois de enviar o vídeo

```sh
docker rm -f n8n-demo && docker volume rm n8n-demo-data
pkill -f 'supabase functions serve'
```

Isso apaga também a credencial do modelo de IA guardada no `n8n-demo`. A loja **Cafeteria Demo** pode
ficar no `fidz-local`; é dado de teste. Enquanto o `n8n-demo` existir, ele fica preso à rede do
`fidz-local`: remova-o antes de um `supabase stop`.
