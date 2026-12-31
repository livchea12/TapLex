const CURLY_APOSTROPHES = /[\u2018\u2019\u02BC]/g;

/** Words where a trailing 's is a contraction ("it is"), not a possessive. */
const CONTRACTION_BASES = new Set<string>([
  'he', 'she', 'it', 'that', 'this', 'there', 'here', 'let',
  'who', 'what', 'where', 'when', 'why', 'how',
]);

/** Replaces typographic apostrophes one-for-one, so string offsets are preserved. */
export function straightenApostrophes(text: string): string {
  return text.replace(CURLY_APOSTROPHES, "'");
}

function stripPossessive(word: string): string {
  if (!word.endsWith("'s")) {
    return word;
  }
  const base = word.slice(0, -2);
  return CONTRACTION_BASES.has(base) ? word : base;
}

export function normalizeWord(raw: string): string | null {
  const cleaned = straightenApostrophes(raw.normalize('NFC'))
    .replace(/^[^\p{Script=Latin}]+|[^\p{Script=Latin}]+$/gu, '')
    .toLowerCase();
  const trimmed = stripPossessive(cleaned);

  if (trimmed.length < 2 || trimmed.length > 48) {
    return null;
  }

  if (!/^\p{Script=Latin}+(?:['-]\p{Script=Latin}+)*$/u.test(trimmed)) {
    return null;
  }

  return trimmed;
}

const MAX_PHRASE_LENGTH = 500;

export function normalizePhrase(raw: string): string | null {
  const collapsed = raw.replace(/\s+/g, ' ').trim();

  if (collapsed.length < 2 || collapsed.length > MAX_PHRASE_LENGTH) {
    return null;
  }

  if (!/[a-zA-Z]/.test(collapsed)) {
    return null;
  }

  return collapsed;
}
