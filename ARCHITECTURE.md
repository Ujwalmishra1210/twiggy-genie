# Architecture

```mermaid
flowchart TB
  subgraph Clients
    UI[Web chat]
    Ext[External MCP assistants]
  end
  subgraph App["Next.js app on Vercel"]
    Chat["/api/chat"] --> Agent[Genie agent]
    Tools[MCP tools]
    Logic[Orders and catalog]
    Guard{{Guardrails}}
  end
  LLM[Gemini]
  DB[(Neon Postgres)]
  UI --> Chat
  Ext -->|"/mcp + bearer token"| Tools
  Agent <--> LLM
  Agent -->|MCP in memory| Tools
  Tools --> Logic
  Logic --> Guard
  Logic --> DB
  classDef client fill:#e0f2fe,stroke:#0284c7,color:#082f49
  classDef core fill:#eef2ff,stroke:#6366f1,color:#1e1b4b
  classDef safe fill:#fef3c7,stroke:#d97706,color:#451a03
  classDef ext fill:#dcfce7,stroke:#16a34a,color:#052e16
  class UI,Ext client
  class Chat,Agent,Tools,Logic core
  class Guard safe
  class LLM,DB ext
```

One Next.js app. The chat and outside assistants use the same MCP tools, so neither can skip a check.

## Code map

| File | Job |
|---|---|
| `lib/mcp.ts` | The 8 tools and their input and output schemas |
| `lib/agent.ts` | Genie's loop: chat limits, model calls, the "yes" step |
| `lib/orders.ts` | Cart, preview, place, track, cancel |
| `lib/catalog.ts` | Search and menu, filtered to the profile |
| `lib/guard.ts` | Diet, allergen, opening hours and delivery time rules |
| `lib/auth.ts` | Sign-up, login and tokens (passwords use scrypt, tokens are stored hashed) |
| `lib/context.ts` | Time, weather and recent orders for suggestions |

## Ordering sequence

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant G as Genie
  participant M as MCP tools
  participant D as Database
  U->>G: something spicy under 300
  G->>M: search, add_to_cart, preview_order
  M->>D: check rules, save confirmation id
  M-->>G: items, total, delivery time, id
  G-->>U: preview
  U->>G: yes
  G->>M: place_order with the id
  M->>D: recheck rules, use id once, save order
  G-->>U: order placed
```

## Order status

```mermaid
stateDiagram-v2
  direction LR
  [*] --> PLACED
  PLACED --> ACCEPTED
  ACCEPTED --> PREPARING
  PREPARING --> OUT_FOR_DELIVERY
  OUT_FOR_DELIVERY --> DELIVERED
  PLACED --> CANCELLED
  ACCEPTED --> CANCELLED
  DELIVERED --> [*]
  CANCELLED --> [*]
```

The commerce backend is the service layer in `lib/orders` and `lib/catalog`, reached through the MCP tools and the app's API routes. There is no separate REST service.

## Data model

```mermaid
erDiagram
  users ||--o{ cart_items : has
  users ||--o{ confirmations : gets
  users ||--o{ orders : places
  users ||--o{ group_links : shares
  restaurants ||--o{ dishes : serves
  restaurants ||--o{ orders : receives
  dishes ||--o{ cart_items : "added as"
```

| Table | Key columns |
|---|---|
| `users` | email, password_hash, token_hash, diet, allergens, city, lat, lng, budget, address |
| `restaurants` | id, name, city, cuisine, lat, lng, rating, open_hours, is_open |
| `dishes` | id, restaurant_id, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes |
| `cart_items` | user_id, dish_id, qty (1 to 50) |
| `confirmations` | id, user_id, cart_hash, total, expires_at, used |
| `orders` | id, user_id, restaurant_id, items (JSON), total, eta_minutes, cancelled, placed_at |
| `group_links` | code, user_id, expires_at (2 hours) |

Order items are stored as JSON, so a past order keeps the names and prices it was placed with.

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| One Next.js app | One repo and one deployment | UI, agent and MCP cannot scale separately |
| Agent calls tools through MCP in memory | Chat and outside clients share the same checks | Some extra overhead |
| Small agent loop of our own | Ordering stays under code control | We handle retries and limits ourselves |
| Status computed from `placed_at` | No background worker | Status is simulated |
| Straight-line delivery time from city centre | No maps service needed | Estimates are rough |
| Free model tier | No cost | Daily cap and busy errors |
| One token per user | Simple | A new login ends the old token |

## Decisions

- **Confirmation id in code, not in the prompt.** It is tied to the user and a hash of the cart, expires in 5 minutes and works once. Placing runs in a transaction that locks the user, so two requests cannot both use it.
- **Genie cannot order by itself.** `place_order` is not offered to the model. The server calls it only when the next message after a preview is a yes. Any other message drops the preview. Orders above ₹2,000 need "yes confirm". Outside MCP clients are not under our control, so there the confirmation id and the high-value flag are the protection.
- **Diet and allergens** are checked at add, preview and place. Allergen spellings such as "peanuts" are normalised.
- **Prompt injection.** Restaurant descriptions are never returned by any tool, so they never reach the model.
- **Preview text is written by code,** so what the user approves matches the cart.
- **Order status** is computed from `placed_at`, so no background worker is needed.

## What the evals changed

- Genie said no Jain, gluten-free food existed when it did: extra words in the search query filtered everything out. Search now ignores diet and meal words.
- A vague request ("something nice") sometimes produced an order preview. Code now asks a question for such openers.

## Next steps

Geocode the address, check each group member's own allergies, add rate limiting, and stream replies word by word.
