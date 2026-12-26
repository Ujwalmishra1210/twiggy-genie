# Architecture

    Web chat -> /api/chat -> agent -> MCP client (in memory) -+
    Claude / Cursor / Inspector -> /mcp ----------------------+-> MCP tools -> lib/orders, lib/catalog -> lib/guard -> Postgres

- **Why the confirmation id lives in code:** a prompt cannot guarantee behaviour. The id is stored with the user, a hash of the cart and an expiry, and is used once, inside a transaction that locks the user.
- **Why Genie cannot order by itself:** `place_order` is withheld from the model. The server calls it only when the user's next message is a yes. External MCP clients are outside our control, so there the confirmation id is the protection.
- **Ask or act:** the model asks one question when there is no dish, cuisine or meal, or a reference has no antecedent; otherwise it acts.
- **Guardrails:** diet and allergens are checked at add, preview and place. Restaurant descriptions never reach the model.
- **Order status** is computed from `placed_at`, so no worker is needed.
