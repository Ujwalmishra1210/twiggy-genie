# Twiggy Genie

Food ordering from the built-in chat or any MCP assistant. You say what you want, Genie finds dishes that fit your diet and allergies, shows a preview, and orders only after you confirm. The dataset covers 120 restaurants and 3,000 dishes in 6 cities.

- Live: https://twiggy-genie-gamma-gold.vercel.app
- MCP endpoint: https://twiggy-genie-gamma-gold.vercel.app/mcp (Streamable HTTP, bearer token)
- Design notes: [ARCHITECTURE.md](ARCHITECTURE.md)

Stack: Next.js (TypeScript), Neon Postgres, MCP TypeScript SDK, Gemini, Vercel.

## Feature status

| Feature | Status |
|---|---|
| Sign-up, login, profile | Done |
| Search with delivery time, cart, preview, order, track, cancel | Done |
| MCP server (8 tools) and test-token endpoint | Done |
| Chat agent with confirm-before-order | Done |
| Diet, allergen, closed-restaurant and above-₹2,000 guardrails | Done |
| Eval script and guardrail tests | Done |
| Streaming | Partial: tool calls stream, replies arrive whole |
| Live order tracking (simulated), "my usual" | Done |
| Time and weather suggestions | Done |
| Hinglish | Basic: detected from common words |
| Voice | Chrome or Edge only |
| Group order by shared link | Basic: checked against the host's profile |

## Features

- Sign up with diet, allergies, city and budget.
- Chat with Genie: search, cart, preview, and an order only after you say yes. Tool calls are shown as they run.
- Live order status, "my usual" from past orders, suggestions using time and weather.
- Hinglish replies, voice input and spoken replies (Chrome or Edge), group orders by shared link.

## How an order works

```mermaid
flowchart LR
  A([Ask]) --> B[Search] --> C[Add to cart] --> D[Preview] --> E{You say yes?}
  E -->|Yes| F([Order placed])
  E -->|Anything else| G([Preview dropped])
  classDef step fill:#eef2ff,stroke:#6366f1,color:#1e1b4b
  classDef good fill:#dcfce7,stroke:#16a34a,color:#052e16
  classDef stop fill:#fee2e2,stroke:#dc2626,color:#450a0a
  class A,B,C,D,E step
  class F good
  class G stop
```

Things to try in the chat:

| Message | What it shows |
|---|---|
| `something spicy under 300` | Search and preview within a price limit |
| `make it two`, then `yes` | Follow-up and confirmation |
| `something nice` | A clarifying question |
| `my usual` | Reorder from past orders |

## Safety guarantees

| Rule | Where it is enforced |
|---|---|
| Diet and allergens | Add to cart, preview and place |
| Closed restaurants, including overnight hours | Add to cart, preview and place |
| Confirmation before ordering | Single-use id, 5 minutes, tied to the cart |
| Orders above ₹2,000 | A second confirmation flag |
| Prompt injection in restaurant text | Descriptions are never sent to the model |

## Test login

Use this on the live site:

| Email | Password | Profile |
|---|---|---|
| `demo@example.com` | `twiggy-demo-123` | veg, peanut allergy, Bengaluru, ₹500 |

It is a shared demo account, so its cart and profile may have been changed by others. You can also sign up.

## Try it

Get a test token:

    curl -X POST https://twiggy-genie-gamma-gold.vercel.app/api/eval/token \
      -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

Use it as `Authorization: Bearer <token>` on `/mcp`. Logging in on the web issues a new token and ends the previous one.

Restaurants follow their real opening hours (IST), so late at night few or none are open.

## MCP tools and endpoints

| Tool | Does |
|---|---|
| `search_restaurants` | Open restaurants and dishes that fit the profile. Filters: cuisine, veg, price, rating, delivery time, spice |
| `get_menu` | One restaurant's menu, filtered to the profile |
| `add_to_cart` | Sets a dish quantity, 0 removes it |
| `view_cart` | Items and total |
| `preview_order` | Total, delivery time and confirmation id |
| `place_order` | Places the previewed cart |
| `track_order` | Current order status |
| `cancel_order` | Cancels before preparation starts |

| Endpoint | Purpose |
|---|---|
| `POST /mcp` | MCP server |
| `POST /api/eval/token` | Test user and token |
| `/api/auth` | Sign-up, login, profile |
| `POST /api/chat` | Genie, streamed as JSON lines |
| `GET /api/track` | Live order status |
| `/api/group` | Group order links |

## Project structure

    app/        web pages, API routes and the /mcp route
    lib/        agent, MCP tools, orders, search, guardrails, auth
    db/         schema.sql
    scripts/    seed and eval
    tests/      guardrail and confirmation tests
    data/       restaurants, dishes and sample intents

## Setup

Needs Node.js 20 or newer (22.12+ recommended), a Neon (Postgres) database and a Gemini API key.

    git clone https://github.com/Ujwalmishra1210/twiggy-genie.git
    cd twiggy-genie
    npm install
    cp .env.example .env    # then fill in your values
    npm run seed            # creates the tables and loads the dataset
    npm run dev             # http://localhost:3000

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `GEMINI_API_KEY` | Gemini API key |
| `LLM_MODEL` | Optional model name (we use `gemini-3.5-flash-lite`) |
| `LLM_BASE_URL` | Optional, for another OpenAI-compatible provider |

To deploy, import the repo in Vercel and add the same variables.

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
| Avg cost per task | about $0.0013 (estimate) |
| Multi-turn conversations ordered correctly | 3/3 |
<!--/eval-->

Cost is estimated from the average tokens at Gemini 3.5 Flash-Lite paid rates ($0.30 per million input, $2.50 per million output). The runs themselves used the free tier.

How to read this: fixes were made using these sample intents, so unseen requests may do worse. For "refuse or offer an alternative" intents, the script accepts any reply without a violation, which is lenient.

## Limits

- Delivery time assumes 20 km/h in a straight line from the city centre. The typed address is stored but not geocoded.
- One restaurant per cart.
- Tool calls stream live, but each reply arrives whole.
- Group-order friends are checked against the host's diet and allergies, not their own.
- Limits said in chat ("under ₹300", "30 min", allergies) are read with simple patterns. Over MCP only the profile rules apply.
- No rate limiting. The model runs on a free tier with a daily cap, and a busy model can make a reply slow or time out.

## AI usage log

I used an AI coding assistant for this project.I made the project decisions and ran, checked and deployed it.

| Stage | AI assistance | My decisions and work |
|---|---|---|
| Scope | Proposed a plan and stack | Chose to attempt all the bonus features, not only the core |
| Build | Generated code and tests | Integrated each update and made small guided edits |
| Review | Found and fixed bugs, including allergen spelling | Asked for a code review before deploying, to improve quality |
| Testing | Analysed failures and wrote fixes | Ran unit tests, database tests and evals, and tried the chat and MCP server |
| Evaluation | Suggested fixes from failed intents | Decided when results were good enough and moved to deliverables |
| Deployment | Guided the steps | Set up Neon, Gemini, GitHub and Vercel, and verified the live site |
| Documents | Drafted the README and diagrams | Asked for more detail and clearer diagrams, then reviewed them |
