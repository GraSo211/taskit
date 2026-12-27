export type SearchKind = "QUICK" | "ROUTINE" | "PROJECT" | "SUBTASK" | "EVENT" | "NOTE" | "PAYMENT";

export type SearchItem = {
  id: string;
  kind: SearchKind;
  title: string;
  /** Where it lives or when it happens, in a few words. Also searched. */
  detail: string;
  href: string;
};

/** Without case or accents, so "medico" finds "Médico". */
export const plainText = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function wordScore(title: string, detail: string, word: string): number | null {
  if (title.startsWith(word)) return 0;
  if (title.split(/[^\p{L}\p{N}]+/u).some((part) => part.startsWith(word))) return 1;
  if (title.includes(word)) return 2;
  return detail.includes(word) ? 3 : null;
}

/** Everything that holds all the words, the closest titles first and otherwise in the order given. */
export function searchItems<T extends { title: string; detail: string }>(items: T[], query: string, limit = Infinity): T[] {
  const words = plainText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return items
    .flatMap((item) => {
      const title = plainText(item.title);
      const detail = plainText(item.detail);
      const scores = words.map((word) => wordScore(title, detail, word));
      return scores.includes(null) ? [] : [{ item, score: scores.reduce<number>((sum, score) => sum + (score ?? 0), 0) }];
    })
    .sort((left, right) => left.score - right.score)
    .slice(0, limit)
    .map(({ item }) => item);
}
