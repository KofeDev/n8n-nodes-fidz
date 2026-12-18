# n8n-nodes-fidz

[n8n](https://n8n.io) community nodes for the [Fidz](https://fidz.com.br) public API. Look up customers and their balance, register and cancel sales, and start workflows when a customer is created, earns balance or redeems a reward.

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) and install the package `n8n-nodes-fidz`.

## Credentials

Create a **Fidz API** credential with:

- **API Key**: created by the store owner in Fidz Gestão › Configurações › Integrações › API e automações. Each store has one active key; creating a new one revokes the previous one. The key is shown only once.
- **Base URL**: `https://lyrsuqkjgjyntploslpv.supabase.co/functions/v1/api` (default). Change it only if Fidz tells you to.

Saving the credential calls `GET /v1/me` to check the key.

## Fidz node

| Resource | Operation | What it does |
| --- | --- | --- |
| Customer | Get | Finds a customer by phone and returns the balance and available rewards. |
| Customer | Get by CPF | Finds a customer by CPF (`POST /v1/customers/search`; the CPF goes in the body, never in the URL). |
| Customer | Create | Registers a customer (phone and name) without a sale. An existing customer keeps their name. |
| Sale | Register | Registers a sale: external ID, phone or CPF, amount in BRL (sent as cents), optional customer name and unit. Fidz calculates what the customer earns. |
| Sale | Cancel | Cancels a sale registered through the API, on any day, by its external ID. Takes back what is left of what it earned (never a negative balance). Cancelling again, or a sale already cancelled at the counter, returns `already: true`. |

Notes:

- The **external ID** is your own identifier for the sale. Sending the same sale again returns the first result with `replayed: true` and does not credit twice; sending it with different data returns an `idempotency_conflict` error.
- **Phone or CPF** (Additional Fields): at least one is required to register a sale. With both, the phone wins and the CPF is not sent.
- While the store only knows a customer by CPF (a sale or import with just the CPF), that customer is **awaiting the customer**, whether or not they have a Fidz account. Get by CPF returns `pending_cpf: true`, `name` and `phone` set to `null`, `cpf_masked` filled in (`***.982.247-**`), no available rewards and a negative `id`; with no balance in the store it returns not found. Get (by phone) does not find them. Registering a sale with only the CPF returns `pending_cpf: true` and `customer: null` (`new_customer: true` on the first sale of that CPF in the store), and so does cancelling it (`customer: null`). No trigger event is sent for them until they identify themselves in the store.
- Get by CPF only finds customers with a card in the store. Searches without a result are limited to 30 per hour per store.
- **Unit** is optional when the store has one active unit. With several active units, pick one (the list comes from `GET /v1/me`) or the API answers `unit_required`.
- API errors (`{ "error": { "code", "message" } }`) are shown as node errors with the message from Fidz and the code as description. Enable **Continue On Fail** to get the message as an output item instead.
- The result of Register includes what the customer earned and, when the sale earned nothing, a `notice` explaining why. The API allows 120 requests per minute per key.

## Fidz Trigger node

Starts a workflow when one of these events happens in the store:

| Event | Value | When |
| --- | --- | --- |
| Customer Created | `customer.created` | A customer gets their first card in the store (sale, standalone registration, counter or app). |
| Balance Earned | `balance.earned` | A customer earns stamps, points or cashback. |
| Reward Redeemed | `reward.redeemed` | A customer redeems a reward, points or cashback. |

When the workflow is activated, the node subscribes its webhook URL in Fidz (`POST /v1/hooks`, `source: "n8n"`; subscribing the same URL again keeps its secret) and removes the subscription when the workflow is deactivated. The event body has `id`, `type`, `created_at` and `data` (customer, unit, change, balance, sale). Fidz may deliver the same event more than once; `id` identifies it. Every delivery is signed with `Fidz-Signature: t=<unix>,v1=<HMAC-SHA256 hex>`; the node checks the signature with the subscription secret and a 5-minute tolerance, and answers `401` to anything else.

## Compatibility

Tested against `n8n-workflow` 3.x types with Node.js 22. The package has no runtime dependencies.

## Development

```sh
npm install
npm run build
npm run lint
npm test
```

## License

[MIT](LICENSE.md)
