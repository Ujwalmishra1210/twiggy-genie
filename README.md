# Twiggy Genie

Food ordering from the built-in chat or any MCP assistant.

- Live: https://twiggy-genie-gamma-gold.vercel.app
- MCP endpoint: https://twiggy-genie-gamma-gold.vercel.app/mcp (Streamable HTTP, bearer token)
- Design notes: [ARCHITECTURE.md](ARCHITECTURE.md)

Stack: Next.js (TypeScript), Neon Postgres, MCP TypeScript SDK, Gemini, Vercel.

## Features

- Sign up with diet, allergies, city and budget.
- Chat with Genie: search, cart, preview, and an order only after you say yes. Tool calls are shown as they run.
- Live order status, "my usual" from past orders, suggestions using time and weather.
- Hinglish replies, voice input and spoken replies (Chrome or Edge), group orders by shared link.

## Try it

Get a test token:

    curl -X POST https://twiggy-genie-gamma-gold.vercel.app/api/eval/token \
      -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

Use it as `Authorization: Bearer <token>` on `/mcp`. Logging in on the web issues a new token and ends the previous one.

MCP tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

Restaurants follow their real opening hours (IST), so late at night few or none are open.

## Run locally

Create `.env` with `DATABASE_URL` and `GEMINI_API_KEY` (optional: `LLM_MODEL`, `LLM_BASE_URL`), then:

    npm install
    npm run seed
    npm run dev

## Tests and evals

- `npm test`: guardrail tests.
- `npm run test:db`: confirmation id tests (needs the database and an open restaurant).
- `npm run eval`: sample intents and three multi-turn conversations (`EVAL_N` sets the count). Failures are saved locally in `eval-results.json`.

<!--eval-->
Run 2026-12-27T10:20:41.935Z, model gemini-3.5-flash-lite, 30 intents, single-turn intents plus multi-turn conversations.

| Metric | Value |
|---|---|
| Task success | 28/30 |
| Of which: no matching dish exists, so declining is correct | 4 |
| Constraint violations | 0 |
| Avg tool calls | 2.4 |
| Avg latency | 12.6 s |
| Avg tokens in / out | 3921 / 53 |
| Avg cost per task | not priced |
| Multi-turn conversations ordered correctly | 3/3 |
<!--/eval-->

How to read this: fixes were made using these sample intents, so unseen requests may do worse. For "refuse or offer an alternative" intents, the script accepts any reply without a violation, which is lenient.

## Limits

- Delivery time assumes 20 km/h in a straight line from the city centre. The typed address is stored but not geocoded.
- One restaurant per cart.
- Tool calls stream live, but each reply arrives whole.
- Group-order friends are checked against the host's diet and allergies, not their own.
- Limits said in chat ("under ₹300", "30 min", allergies) are read with simple patterns. Over MCP only the profile rules apply.
- No rate limiting. The model runs on a free tier with a daily cap, and a busy model can make a reply slow or time out.

## AI assistance

The code was written with help from an AI assistant (Claude). I set up, ran, tested and deployed it.
