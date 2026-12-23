/** One response of a cursor-paged API (the shape of the Settings API list response). */
export interface CursorPage<T> {
  items: T[];
  nextPageKey?: string | null;
}

/**
 * Collects every page of a cursor-paged list. `fetchPage` gets `undefined` for the first page and
 * the previous response's `nextPageKey` after that (the API wants NO other parameters then, so the
 * caller must send the key alone). Defensive: stops on a repeated key and after `maxPages`, so a
 * misbehaving server cannot loop forever.
 */
export async function fetchAllPages<T>(
  fetchPage: (nextPageKey?: string) => Promise<CursorPage<T>>,
  maxPages = 50,
): Promise<T[]> {
  const items: T[] = [];
  const seen = new Set<string>();
  let key: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const result = await fetchPage(key);
    items.push(...result.items);
    const next = result.nextPageKey;
    if (!next || seen.has(next)) break;
    seen.add(next);
    key = next;
  }
  return items;
}
