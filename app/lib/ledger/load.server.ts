/**
 * What every Finance tab does after `getRequestClient`: with the console
 * gate (`consoleGateOf`), the book it is about (`?book=`, DriveRush's own by
 * default) and the books to choose from.
 */
import { type LedgerBook, listBooks } from "~/database/ledger/queries";
import type { RequestContext } from "~/lib/auth/require.server";
import type { ConsoleGate } from "~/lib/console/gate.server";

export async function financeContext(
  context: RequestContext,
  url: URL,
  gate: ConsoleGate,
) {
  if (!gate.ok) {
    return {
      gate,
      context,
      books: [] as LedgerBook[],
      book: null,
      platform: null,
    } as const;
  }
  const books = await listBooks(context.supabase);
  const platform = books.find((b) => b.school_id === null) ?? null;
  const asked = url.searchParams.get("book");
  const book = books.find((b) => b.id === asked) ?? platform;
  return { gate, context, books, book, platform } as const;
}

export type { LedgerBook };
