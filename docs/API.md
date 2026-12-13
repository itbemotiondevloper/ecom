# API conventions

## Current API
`GET /api/v1/health` returns application liveness with a request ID. It does not verify external services. No business APIs are implemented.

## Response contract
Success: `{ "success": true, "data": ..., "meta": ..., "requestId": "..." }`. Failure: `{ "success": false, "error": { "code": "...", "message": "...", "details": ... }, "requestId": "..." }`. Internal errors expose a generic message; details should contain only safe validation or domain data.

Use appropriate status codes (200/201/204, 400, 401, 403, 404, 409, 413, 415, 422 where standardized, 429, 500, 503). Do not return stack traces or provider internals. Sensitive responses use `Cache-Control: no-store`.

## Handler rules
- Keep route handlers thin and use Node runtime for Admin SDK/Node crypto.
- Validate params, query, headers, and JSON body with Zod before service calls. Reject unknown fields for privileged mutations unless there is a documented compatibility need.
- Authenticate the server session; authorize permission and resource ownership on every request. Mutations need CSRF validation, rate limiting, request IDs, audit events, and idempotency where retries can duplicate effects.
- Use cursor pagination (`limit` bounded 1–100, default 25) and allowlisted filtering/sorting. Do not expose arbitrary Firestore field/order expressions.
- Log structured events with request ID and safe actor/resource identifiers; redact secrets and personal data.
- Map known domain errors centrally. Unknown exceptions return a generic 500.
