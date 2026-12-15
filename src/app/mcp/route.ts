import { createMcpHandler } from "@modelcontextprotocol/server";
import { buildMcpServer } from "@/lib/mcp/server";
import { isBearerAuthorized, safeEqual, MCP_TOKEN_ENV, MCP_URL_TOKEN_ENV } from "@/lib/mcp/auth";
import { resolveMcpAccount } from "@/lib/mcp/account";
import { resolveMcpConnection } from "@/lib/mcp/connections";
import { runAsUser } from "@/lib/auth/request-user";

// Prisma and node:crypto need the Node.js runtime; MCP exchanges are never
// cached.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The server is built for each request, inside the account it acts on: its
// instructions speak of that person (see buildMcpServer).
const handler = createMcpHandler(() => buildMcpServer());

function authError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      "content-type": "application/json",
      "WWW-Authenticate": 'Bearer realm="stage-copilot-mcp"',
    },
  });
}

async function handle(request: Request): Promise<Response> {
  // The key rides in the URL for the connectors that cannot send a header
  // (ChatGPT, Claude), in `Authorization: Bearer` for the others.
  const urlKey = new URL(request.url).searchParams.get("key");
  const headerKey = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim() ?? null;

  // A personal connection, made by its owner in the settings: the key names
  // the account and the assistant.
  for (const key of [headerKey, urlKey]) {
    if (!key) continue;
    const resolved = await resolveMcpConnection(key);
    if (resolved) {
      return runAsUser({ ...resolved.account, mcpConnection: resolved.connection }, () => handler.fetch(request));
    }
  }

  // The instance-wide token of an older setup, bound to one account by
  // MCP_USER_EMAIL. Kept so an existing connector goes on working.
  const bearerToken = process.env[MCP_TOKEN_ENV];
  const urlToken = process.env[MCP_URL_TOKEN_ENV];
  const legacy = isBearerAuthorized(request.headers.get("authorization"), bearerToken) || safeEqual(urlKey, urlToken);
  if (!legacy) return authError(401, "Unauthorized");

  const account = await resolveMcpAccount();
  if (!account.ok) return authError(409, account.reason);
  return runAsUser(account.account, () => handler.fetch(request));
}

export async function GET(request: Request): Promise<Response> {
  return handle(request);
}

export async function POST(request: Request): Promise<Response> {
  return handle(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return handle(request);
}
