# Twiggy Genie
Food ordering from any MCP assistant or the built-in chat. Next.js, Postgres (Neon), MCP TypeScript SDK, Gemini.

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
Not run yet.
<!--/eval-->

## Limits
- Travel time assumes 20 km/h in a straight line from the city centre; the typed address is stored, not geocoded.
- One restaurant per cart.
- The chat streams tool calls live; each reply arrives whole.
- Group-order friends are checked against the host's diet and allergens, not their own.
- Chat limits ("under ₹300", "30 min", allergies) are read with simple patterns. Over MCP only the profile rules apply.
- No rate limiting.
