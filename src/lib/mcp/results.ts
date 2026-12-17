/** The two shapes every MCP tool answers with: its data as JSON text, or a
 * refusal the assistant can read and pass on. */

export function textResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

export function errorResult(prefix: string, error: unknown) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: `${prefix} : ${error instanceof Error ? error.message : "erreur inconnue"}` }],
  };
}
