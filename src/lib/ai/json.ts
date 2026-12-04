import { aiChat } from "@/lib/ai/provider";
import type { ChatMessage, AiCallOptions } from "@/lib/ai/provider";
/**
 * JSON from a model, read as well as it can be.
 *
 * Three things happen to a reply that is not clean JSON: it may be wrapped in
 * Markdown fences, it may carry a sentence around the payload, and it may be
 * cut by the token cap in the middle of a list. The first two are cleaned up,
 * the third is closed where it stopped, so a CV read one field short still
 * gives its complete entries instead of nothing at all.
 */

/**
 * Extracts the first valid JSON object/array from a model reply, tolerating
 * ```json fences and surrounding prose. Returns null when nothing parses.
 */
export function parseJsonLoose(raw: string | null): unknown {
  if (!raw) return null;
  let text = raw.trim();

  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();

  try {
    return JSON.parse(text);
  } catch {
    // fall through to balanced extraction
  }

  const start = text.search(/[{[]/);
  if (start === -1) return null;
  const open = text[start];
  const close = open === "{" ? "}" : "]";

  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }

  // Nothing closed: the reply was cut. Close what it opened, keeping the
  // entries that ended on their own.
  return repairTruncatedJson(text.slice(start));
}

/**
 * Finishes a reply cut in the middle of its JSON.
 *
 * It only ever closes, never invents content: a half-written string is closed
 * as written, and a property left without its value is dropped. Returns null
 * when nothing could be repaired, which is the honest answer for a reply that
 * is not JSON at all.
 */
export function repairTruncatedJson(raw: string): unknown | null {
  const start = raw.search(/[{[]/);
  if (start === -1) return null;
  const text = raw.slice(start);

  // Two attempts, the most faithful first: close what is open as written,
  // then, if that does not parse, drop the last member and close again.
  const cut = lastMemberEnd(text);
  for (const candidate of cut === -1 ? [text] : [text, text.slice(0, cut)]) {
    try {
      return JSON.parse(candidate + closersOf(candidate));
    } catch {
      // next candidate
    }
  }
  return null;
}

/** Where the last member that ended on its own stops (after its "}" or "]"),
 * so a cut can fall back to it; -1 when none did. */
function lastMemberEnd(text: string): number {
  const stack: string[] = [];
  let inString = false;
  let escape = false;
  let end = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") stack.push(ch === "{" ? "}" : "]");
    else if (ch === "}" || ch === "]") {
      stack.pop();
      if (stack.length > 0) end = i + 1;
    }
  }
  return end;
}

/** The closers that finish a (possibly truncated) JSON text. */
function closersOf(text: string): string {
  const stack: string[] = [];
  let inString = false;
  let escape = false;
  for (const ch of text) {
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") stack.push(ch === "{" ? "}" : "]");
    else if (ch === "}" || ch === "]") stack.pop();
  }
  return (inString ? '"' : "") + stack.reverse().join("");
}

/**
 * `jsonMode` chat that returns the parsed payload, or null. When the first
 * reply isn't valid JSON, it asks once more (echoing the bad output back) at
 * temperature 0. A failed call, including one cut by the token cap before its
 * JSON began, is not retried: there is nothing to echo, and the same cap would
 * cut it again. Never throws.
 */
export async function aiJson(messages: ChatMessage[], opts: AiCallOptions = {}): Promise<unknown | null> {
  const merged: AiCallOptions = { ...opts, jsonMode: true };

  const first = await aiChat(messages, merged);
  const parsed = parseJsonLoose(first);
  if (parsed !== null) return parsed;
  if (!first) return null;

  const retry = await aiChat(
    [
      ...messages,
      { role: "assistant", content: first },
      {
        role: "user",
        content:
          "Ta réponse précédente n'était pas un objet JSON valide. Renvoie uniquement l'objet JSON demandé, sans aucun texte ni balise Markdown autour.",
      },
    ],
    { ...merged, temperature: 0 },
  );
  return parseJsonLoose(retry);
}
