import { listAiFaqEntries } from '../services/ai-config.service';

function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Mencari entri FAQ & Data Mentah aktif yang paling relevan terhadap pertanyaan pengguna.
 * Ringan, deterministik, tanpa butuh vector database eksternal.
 */
export async function findRelevantFaqContext(queryText = '', maxEntries = 4) {
  const entries = await listAiFaqEntries(true);
  if (entries.length === 0) {
    return { matchedCount: 0, contextText: '', matchedTitles: [] };
  }

  const queryTokens = new Set(tokenize(queryText));
  if (queryTokens.size === 0) {
    return { matchedCount: 0, contextText: '', matchedTitles: [] };
  }

  const scored = entries
    .map((entry) => {
      const hayTokens = tokenize(
        `${entry.title} ${entry.category} ${entry.question_keywords} ${entry.content.slice(0, 600)}`
      );
      let score = 0;
      for (const token of queryTokens) {
        if (hayTokens.includes(token)) {
          score += 2;
        }
        if (String(entry.question_keywords || '').toLowerCase().includes(token)) {
          score += 3;
        }
        if (String(entry.title || '').toLowerCase().includes(token)) {
          score += 3;
        }
      }
      // Bonus prioritas (priority kecil = lebih tinggi)
      const priorityBonus = Math.max(0, 20 - Number(entry.priority || 10)) * 0.1;
      return {
        entry,
        score: score > 0 ? score + priorityBonus : 0,
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxEntries);

  if (scored.length === 0) {
    return { matchedCount: 0, contextText: '', matchedTitles: [] };
  }

  const contextText = scored
    .map(
      ({ entry }, idx) =>
        `[FAQ #${idx + 1} | ${entry.category} | ${entry.data_type}] ${entry.title}\n${entry.content}`
    )
    .join('\n\n---\n\n');

  return {
    matchedCount: scored.length,
    contextText,
    matchedTitles: scored.map((s) => s.entry.title),
  };
}
