# Twiggy Genie
Food ordering from any MCP assistant or the built-in chat. Next.js, Postgres (Neon), MCP TypeScript SDK, Gemini.

Live: https://twiggy-genie-gamma-gold.vercel.app
MCP endpoint: https://twiggy-genie-gamma-gold.vercel.app/mcp
Evals ran with daytime restaurants temporarily set to open 24 hours.

## Run
Create `.env` with `DATABASE_URL` and `GEMINI_API_KEY`, then `npm install && npm run seed && npm run dev`.

## MCP
Endpoint `/mcp` (Streamable HTTP, bearer token). Test token:

    curl -X POST $URL/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

Logging in on the web issues a new token and ends the previous one.

## Tests and evals
`npm test`, `npm run eval` (`EVAL_N` sets the count). Failures are saved in `eval-results.json`.
<!--eval-->
Run 2026-12-26T18:44:57.237Z, model gemini-3.5-flash-lite, 30 intents, single-turn intents plus multi-turn conversations.

| Metric | Value |
|---|---|
| Task success | 24/30 |
| Of which: no matching dish exists, so declining is correct | 4 |
| Constraint violations | 0 |
| Avg tool calls | 2.3 |
| Avg latency | 10.1 s |
| Avg tokens in / out | 2798 / 63 |
| Avg cost per task | not priced |
| Multi-turn conversations ordered correctly | 3/3 |
<!--/eval-->

## Limits
- Travel time assumes 20 km/h in a straight line from the city centre; the typed address is stored, not geocoded.
- One restaurant per cart.
- The chat streams tool calls live; each reply arrives whole.
- Group-order friends are checked against the host's diet and allergens, not their own.
- Chat limits ("under ₹300", "30 min", allergies) are read with simple patterns. Over MCP only the profile rules apply.
- No rate limiting.
