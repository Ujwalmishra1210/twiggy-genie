# Architecture

    Web chat -> /api/chat -> agent -> MCP client (in memory) -+
    Claude / Cursor / Inspector -> /mcp ----------------------+-> MCP tools -> lib/orders, lib/catalog -> lib/guard -> Postgres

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
