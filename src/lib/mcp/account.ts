import { prisma } from "@/lib/prisma";
import { runAsUser } from "@/lib/auth/request-user";

/**
 * Which account the MCP endpoint acts on.
 *
 * The browser signs in with a session cookie; ChatGPT cannot. The MCP route
 * therefore authenticates with its own token and resolves the account it
 * belongs to:
 *
 * - MCP_USER_EMAIL: the account the token is bound to. This is the explicit,
 *   recommended setting.
 * - Otherwise, when the database holds exactly one account, that account is
 *   used, which keeps a single-person install working with no extra setting.
 *
 * With several accounts and no MCP_USER_EMAIL, the endpoint refuses to guess:
 * binding a shared token to the wrong person's data would be worse than an
 * error.
 */

export const MCP_USER_EMAIL_ENV = "MCP_USER_EMAIL";

export type McpAccount = { id: string; email: string };

export type McpAccountResult = { ok: true; account: McpAccount } | { ok: false; reason: string };

export async function resolveMcpAccount(): Promise<McpAccountResult> {
  const configured = process.env[MCP_USER_EMAIL_ENV]?.trim().toLowerCase();

  if (configured) {
    const user = await prisma.user.findUnique({ where: { email: configured }, select: { id: true, email: true } });
    if (!user) {
      return { ok: false, reason: `${MCP_USER_EMAIL_ENV} names an account that does not exist.` };
    }
    return { ok: true, account: user };
  }

  const users = await prisma.user.findMany({ select: { id: true, email: true }, take: 2 });
  if (users.length === 1) return { ok: true, account: users[0] };
  if (users.length === 0) return { ok: false, reason: "No account exists yet. Create one in the app first." };

  return {
    ok: false,
    reason: `Several accounts exist: set ${MCP_USER_EMAIL_ENV} to the account this token belongs to.`,
  };
}

/** Runs a callback as the MCP account, so the data layer resolves it. */
export async function withMcpAccount<T>(callback: () => T): Promise<T> {
  const resolved = await resolveMcpAccount();
  if (!resolved.ok) throw new Error(resolved.reason);
  return runAsUser(resolved.account, callback);
}
