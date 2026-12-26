import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { userFromRequest } from '../../lib/auth';
import { search, menu } from '../../lib/catalog';
import * as o from '../../lib/orders';
import { GuardError, type User } from '../../lib/guard';

const Dish = z.object({ id: z.string(), name: z.string(), price: z.number(), spice_level: z.number(),
  rating: z.number(), eta_minutes: z.number().optional() });
const Item = z.object({ id: z.string(), name: z.string(), qty: z.number(), price: z.number() });
const cart = { items: z.array(Item), total: z.number() };
const order = { order_id: z.string(), status: z.string(), total: z.number(), eta_minutes: z.number().optional() };

function build(u: User) {
  const s = new McpServer({ name: 'twiggy', version: '1.0.0' });
  const tool = (name: string, description: string, inputSchema: z.ZodRawShape,
    outputSchema: z.ZodRawShape, run: (a: any) => Promise<Record<string, unknown>>) =>
    (s.registerTool.bind(s) as any)(name, { description, inputSchema, outputSchema }, async (a: any) => {
      try {
        const data = await run(a);
        return { content: [{ type: 'text' as const, text: JSON.stringify(data) }], structuredContent: data };
      } catch (e) {
        const text = e instanceof GuardError ? e.message : 'Request failed';
        return { content: [{ type: 'text' as const, text }], isError: true };
      }
    });
  const id = z.string().uuid();

  tool('search_restaurants', 'Search open restaurants and dishes that fit the user profile',
    { query: z.string().optional(), cuisine: z.string().optional(), max_price: z.number().optional(),
      min_rating: z.number().optional(), max_eta: z.number().optional(), min_spice: z.number().optional() },
    { restaurants: z.array(z.object({ id: z.string(), name: z.string(), cuisine: z.string(),
      rating: z.number(), dishes: z.array(Dish) })) },
    async a => ({ restaurants: await search(u, a) }));
  tool('get_menu', 'Menu of one restaurant, filtered to the user profile', { restaurant_id: z.string() },
    { dishes: z.array(Dish) }, async a => ({ dishes: await menu(u, a.restaurant_id) }));
  tool('add_to_cart', 'Set the quantity of a dish; 0 removes it',
    { dish_id: z.string(), qty: z.number().int().min(0).max(50).default(1) }, cart,
    async a => {
      if (a.qty === 0) await o.removeFromCart(u, a.dish_id); else await o.addToCart(u, a.dish_id, a.qty);
      return o.viewCart(u);
    });
  tool('view_cart', 'Show the cart', {}, cart, () => o.viewCart(u));
  tool('preview_order', 'Preview the cart and get a confirmation id. Show it to the user before ordering', {},
    { confirmation_id: z.string(), ...cart, eta_minutes: z.number(), needs_extra_confirmation: z.boolean() },
    () => o.previewOrder(u));
  tool('place_order', 'Place the order only after the user says yes',
    { confirmation_id: id, confirm_high_value: z.boolean().default(false) }, order,
    a => o.placeOrder(u, a.confirmation_id, a.confirm_high_value));
  tool('track_order', 'Order status', { order_id: id }, order, a => o.trackOrder(u, a.order_id));
  tool('cancel_order', 'Cancel an order not yet being prepared', { order_id: id }, order, a => o.cancelOrder(u, a.order_id));
  return s;
}

async function handle(req: Request) {
  const u = await userFromRequest(req);
  if (!u) return Response.json({ error: 'Missing or invalid bearer token' }, { status: 401 });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await build(u).connect(transport);
  return transport.handleRequest(req);
}
export const POST = handle;
export const GET = () => new Response(null, { status: 405 });
