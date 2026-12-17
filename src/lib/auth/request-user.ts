import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Which account a request acts on.
 *
 * The browser resolves its user from the session cookie. The MCP endpoint has
 * no cookie: ChatGPT authenticates with a token that names one account. Both
 * paths converge here, so every data function keeps working the same way and
 * the MCP server can never see another account's rows.
 */

type RequestUser = {
  id: string;
  email: string;
  /** The assistant connection an MCP call came through, to name it in the
   * activity log. Absent in the browser and for the instance-wide token. */
  mcpConnection?: { id: string; name: string; access?: "STANDARD" | "FULL" };
};

const storage = new AsyncLocalStorage<RequestUser>();

/** Runs a callback with the given account as the current one. */
export function runAsUser<T>(user: RequestUser, callback: () => T): T {
  return storage.run(user, callback);
}

/** The account bound to the current request, if any. */
export function currentRequestUser(): RequestUser | undefined {
  return storage.getStore();
}

/** Whether the current MCP call may use the editing tools: only a personal
 * connection its owner raised to full access. The instance-wide token of an
 * older setup, and the browser, never. */
export function hasFullMcpAccess(): boolean {
  return currentRequestUser()?.mcpConnection?.access === "FULL";
}

/** The label a lead brought by an assistant carries: the connection's name,
 * "ChatGPT" for the instance-wide token that only ChatGPT used. */
export function assistantSource(): string {
  return currentRequestUser()?.mcpConnection?.name ?? "ChatGPT";
}
