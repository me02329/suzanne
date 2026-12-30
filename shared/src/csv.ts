// Lecture des fichiers CSV, commune à l'aperçu (client) et à l'import (serveur).

export function detectCsvDelimiter(header: string): string {
  return ['\t', ';', ',']
    .map((delimiter) => ({ delimiter, count: header.split(delimiter).length }))
    .sort((a, b) => b.count - a.count)[0]?.delimiter ?? ',';
}

export function splitCsvCells(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else inQuotes = false;
      } else current += char;
    } else if (char === '"') inQuotes = true;
    else if (char === delimiter) {
      cells.push(current.trim());
      current = '';
    } else current += char;
  }
  cells.push(current.trim());
  return cells;
}

/** Lit les guillemets d'un texte : encore ouvert à la fin, fermé, ou mal formé
 *  (un guillemet fermant suivi d'autre chose que la fin de la cellule). */
function quoteState(text: string, delimiter: string): 'open' | 'closed' | 'malformed' {
  let atCellStart = true;
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char !== '"') continue;
      if (text[i + 1] === '"') { i += 1; continue; }
      inQuotes = false;
      const rest = text.slice(i + 1).replace(/^ +/, '');
      if (rest !== '' && !rest.startsWith(delimiter)) return 'malformed';
    } else if (char === '"' && atCellStart) {
      inQuotes = true;
      atCellStart = false;
    } else if (char === delimiter) atCellStart = true;
    else if (char !== ' ') atCellStart = false;
  }
  return inQuotes ? 'open' : 'closed';
}

const MAX_LINES_PER_RECORD = 20;

/**
 * Découpe un CSV en enregistrements, lignes vides exclues. Une cellule entre
 * guillemets peut contenir des retours à la ligne. Prudence avec un guillemet
 * isolé : les lignes ne sont réunies que si l'ensemble a exactement le nombre
 * de colonnes de l'en-tête ; sinon chaque ligne reste seule, telle quelle.
 */
export function splitCsvRecords(csv: string): { records: string[]; delimiter: string } {
  const lines = csv.split(/\r?\n/);
  const first = lines.find((l) => l.trim().length > 0) ?? '';
  const delimiter = detectCsvDelimiter(first);
  const columns = splitCsvCells(first, delimiter).length;
  const records: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (!line.trim()) continue;
    if (quoteState(line, delimiter) === 'open') {
      let joined = line;
      let end = i;
      while (end + 1 < lines.length && end - i < MAX_LINES_PER_RECORD && quoteState(joined, delimiter) === 'open') {
        end += 1;
        joined += `\n${lines[end]!}`;
      }
      if (quoteState(joined, delimiter) === 'closed' && splitCsvCells(joined, delimiter).length === columns) {
        records.push(joined);
        i = end;
        continue;
      }
    }
    records.push(line);
  }
  return { records, delimiter };
}
