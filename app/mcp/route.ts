import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { userFromRequest } from '../../lib/auth';
import { build } from '../../lib/mcp';

async function handle(req: Request) {
  const u = await userFromRequest(req);
  if (!u) return Response.json({ error: 'Missing or invalid bearer token' }, { status: 401 });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await build(u).connect(transport);
  return transport.handleRequest(req);
}
export const POST = handle;
export const GET = () => new Response(null, { status: 405 });
