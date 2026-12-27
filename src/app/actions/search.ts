"use server";

import { getSearchIndex } from "@/lib/search-index";
import type { SearchItem } from "@/lib/search-logic";

/** The palette filters on the device, so typing never waits for the network. */
export async function loadSearchIndex(): Promise<SearchItem[]> {
  return getSearchIndex();
}
