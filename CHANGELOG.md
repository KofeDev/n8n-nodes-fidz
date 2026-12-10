# Changelog

## Unreleased

- Docs and descriptions follow the API: a customer the store knows only by CPF comes with `pending_cpf: true`, is not found by phone and sends no trigger events.

## 0.2.0

- Customer: new `Get by CPF` operation.
- Sale › Register accepts a CPF instead of the phone.
- Customer `name` and `phone` may be `null`, with `cpf_masked` set.

## 0.1.0

- First release: `Fidz` node (customer get/create, sale register/cancel) and `Fidz Trigger` node (customer created, balance earned, reward redeemed).
