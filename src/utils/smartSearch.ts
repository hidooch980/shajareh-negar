import { Person } from '../types/family';
import { persianCompare } from './persian';

export interface SmartSearchFilters {
  status?: 'all' | 'living' | 'deceased';
  gender?: 'all' | 'male' | 'female';
  city?: string;
  clan?: string;
  subBranch?: string;
  birthYearFrom?: string | number;
  birthYearTo?: string | number;
}

export interface SmartSearchResult {
  person: Person;
  score: number;
  reasons: string[];
  patronymicChain: string;
}

const PATRONYMIC_STOP_WORDS = new Set(['پسر', 'دختر', 'فرزند', 'بن', 'بنت', 'ولد']);

/**
 * Normalizes Persian/Arabic text for resilient search:
 * - Arabic ي/ى -> ی, ك -> ک, ة -> ه, أ/إ/آ -> ا
 * - Removes Arabic diacritics, tatweel, and ZWNJ/zero-width chars
 * - Converts Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII (0-9)
 * - Collapses whitespace and lowercases
 */
export function normalizePersianText(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u0629/g, 'ه')
    .replace(/[\u0623\u0625\u0622]/g, 'ا')
    .replace(/[\u064B-\u065F\u0670\u0640\u200C\u200B\u200D]/g, '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[،,؛;:.\-_/()«»"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Extracts a 4-digit year (Solar Hijri e.g. 1345 or Gregorian e.g. 1985) from a date string.
 */
export function extractYearFromDate(dateStr?: string | number | null): number | null {
  if (dateStr === undefined || dateStr === null) return null;
  const normalized = normalizePersianText(String(dateStr));
  const match = normalized.match(/\b(\d{4})\b/);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  return Number.isNaN(year) ? null : year;
}

/**
 * Computes Levenshtein edit distance between two normalized strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  if (Math.abs(a.length - b.length) > 2) return Math.abs(a.length - b.length);

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j += 1) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }

  return prev[b.length];
}

function stripSurnameForChain(person: Person, sharedSurname?: string): string {
  const raw = person.fullName.trim();
  if (!raw) return '';
  const words = raw.split(/\s+/);
  if (words.length <= 1) return raw;

  const explicitLast = person.lastName?.trim();
  if (explicitLast) {
    const normRaw = normalizePersianText(raw);
    const normLast = normalizePersianText(explicitLast);
    if (normLast && normRaw.endsWith(' ' + normLast)) {
      const lastWordsCount = explicitLast.split(/\s+/).length;
      const prefix = words.slice(0, words.length - lastWordsCount).join(' ').trim();
      if (prefix) return prefix;
    }
  }

  if (sharedSurname) {
    const lastWord = words[words.length - 1];
    if (normalizePersianText(lastWord) === normalizePersianText(sharedSurname)) {
      const prefix = words.slice(0, -1).join(' ').trim();
      if (prefix) return prefix;
    }
  }

  return raw;
}

/**
 * Builds the Persian patronymic lineage chain ("زنجیره نسب") by following paternal links:
 * - Male:   "احمد پسر محمد پسر کریم"
 * - Female: "فاطمه دختر محمد پسر کریم"
 * Cycle-safe via visited Set. Returns '' if the person has no recorded father.
 */
export function buildPatronymicChain(
  person: Person,
  people: Person[],
  maxDepth = 6
): string {
  if (!person.parentIds || person.parentIds.length === 0 || maxDepth <= 0) return '';

  const byId = new Map<string, Person>();
  for (const p of people) byId.set(p.id, p);

  const findFather = (current: Person): Person | undefined => {
    for (const pid of current.parentIds) {
      const parent = byId.get(pid);
      if (parent && parent.gender === 'male') return parent;
    }
    return undefined;
  };

  const ancestors: Person[] = [];
  const visited = new Set<string>([person.id]);
  let cursor = person;

  for (let depth = 0; depth < maxDepth; depth += 1) {
    const father = findFather(cursor);
    if (!father || visited.has(father.id)) break;
    visited.add(father.id);
    ancestors.push(father);
    cursor = father;
  }

  if (ancestors.length === 0) return '';

  // Detect shared surname between person and father if lastName isn't explicitly populated
  const personWords = person.fullName.trim().split(/\s+/);
  const fatherWords = ancestors[0].fullName.trim().split(/\s+/);
  let sharedSurname: string | undefined = person.lastName?.trim() || ancestors[0].lastName?.trim();
  if (
    !sharedSurname &&
    personWords.length > 1 &&
    fatherWords.length > 1 &&
    normalizePersianText(personWords[personWords.length - 1]) ===
      normalizePersianText(fatherWords[fatherWords.length - 1])
  ) {
    sharedSurname = personWords[personWords.length - 1];
  }

  const parts: string[] = [stripSurnameForChain(person, sharedSurname)];
  const firstConnector = person.gender === 'female' ? 'دختر' : 'پسر';

  ancestors.forEach((anc, idx) => {
    const connector = idx === 0 ? firstConnector : 'پسر';
    parts.push(connector, stripSurnameForChain(anc, sharedSurname));
  });

  return parts.join(' ');
}

/**
 * Extracts a deduplicated, Persian-sorted list of cities from birthPlace and residence.
 */
export function extractUniqueCities(people: Person[]): string[] {
  const seen = new Map<string, string>();
  for (const p of people) {
    for (const raw of [p.birthPlace, p.residence]) {
      const trimmed = raw?.trim();
      if (!trimmed) continue;
      const key = normalizePersianText(trimmed);
      if (key && !seen.has(key)) {
        seen.set(key, trimmed);
      }
    }
  }
  return [...seen.values()].sort(persianCompare);
}

/**
 * Counts how many non-default advanced filters are active.
 */
/**
 * Extracts a deduplicated, Persian-sorted list of clans (طایفه‌ها).
 */
export function extractUniqueClans(people: Person[]): string[] {
  const seen = new Map<string, string>();
  for (const p of people) {
    const trimmed = p.clan?.trim();
    if (!trimmed) continue;
    const key = normalizePersianText(trimmed);
    if (key && !seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return [...seen.values()].sort(persianCompare);
}

/**
 * Extracts a deduplicated, Persian-sorted list of sub-branches (تیره‌ها),
 * optionally scoped to a specific clan.
 */
export function extractUniqueSubBranches(people: Person[], clanFilter?: string): string[] {
  const normClan = clanFilter && clanFilter !== 'all' ? normalizePersianText(clanFilter) : '';
  const seen = new Map<string, string>();
  for (const p of people) {
    if (normClan && normalizePersianText(p.clan) !== normClan) continue;
    const trimmed = p.subBranch?.trim();
    if (!trimmed) continue;
    const key = normalizePersianText(trimmed);
    if (key && !seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return [...seen.values()].sort(persianCompare);
}

export function countActiveFilters(filters?: SmartSearchFilters): number {
  if (!filters) return 0;
  let count = 0;
  if (filters.status && filters.status !== 'all') count += 1;
  if (filters.gender && filters.gender !== 'all') count += 1;
  if (filters.city && filters.city.trim() !== '' && filters.city !== 'all') count += 1;
  if (filters.clan && filters.clan.trim() !== '' && filters.clan !== 'all') count += 1;
  if (filters.subBranch && filters.subBranch.trim() !== '' && filters.subBranch !== 'all') count += 1;
  if (
    filters.birthYearFrom !== undefined &&
    String(filters.birthYearFrom).trim() !== ''
  ) {
    count += 1;
  }
  if (
    filters.birthYearTo !== undefined &&
    String(filters.birthYearTo).trim() !== ''
  ) {
    count += 1;
  }
  return count;
}

interface SearchableField {
  label: string | null; // null means primary name (no extra badge needed unless only name)
  normalized: string;
  words: string[];
  weight: number;
}

function makeField(label: string | null, raw: string | undefined, weight: number): SearchableField | null {
  const normalized = normalizePersianText(raw);
  if (!normalized) return null;
  return {
    label,
    normalized,
    words: normalized.split(' ').filter(Boolean),
    weight,
  };
}

/**
 * Smart multi-field, typo-tolerant Persian search with advanced filters & match reasons.
 */
export function smartSearchPeople(
  people: Person[],
  query: string,
  filters: SmartSearchFilters = {}
): SmartSearchResult[] {
  const byId = new Map<string, Person>();
  for (const p of people) byId.set(p.id, p);

  const normCityFilter =
    filters.city && filters.city !== 'all' ? normalizePersianText(filters.city) : '';
  const normClanFilter =
    filters.clan && filters.clan !== 'all' ? normalizePersianText(filters.clan) : '';
  const normSubBranchFilter =
    filters.subBranch && filters.subBranch !== 'all' ? normalizePersianText(filters.subBranch) : '';
  const yearFrom = extractYearFromDate(filters.birthYearFrom);
  const yearTo = extractYearFromDate(filters.birthYearTo);

  const normQuery = normalizePersianText(query);
  const rawTokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];
  const nonStopTokens = rawTokens.filter((t) => !PATRONYMIC_STOP_WORDS.has(t));
  const tokens = nonStopTokens.length > 0 ? nonStopTokens : rawTokens;

  const results: SmartSearchResult[] = [];

  for (const person of people) {
    // 1. Apply structured filters
    if (filters.status === 'living' && !person.isAlive) continue;
    if (filters.status === 'deceased' && person.isAlive) continue;
    if (filters.gender && filters.gender !== 'all' && person.gender !== filters.gender) continue;

    if (normCityFilter) {
      const normBirth = normalizePersianText(person.birthPlace);
      const normRes = normalizePersianText(person.residence);
      if (!normBirth.includes(normCityFilter) && !normRes.includes(normCityFilter)) {
        continue;
      }
    }

    if (normClanFilter) {
      const normClan = normalizePersianText(person.clan);
      if (!normClan.includes(normClanFilter)) {
        continue;
      }
    }

    if (normSubBranchFilter) {
      const normSub = normalizePersianText(person.subBranch);
      if (!normSub.includes(normSubBranchFilter)) {
        continue;
      }
    }

    if (yearFrom !== null || yearTo !== null) {
      const personYear = extractYearFromDate(person.birthDate);
      if (personYear === null) continue;
      if (yearFrom !== null && personYear < yearFrom) continue;
      if (yearTo !== null && personYear > yearTo) continue;
    }

    const patronymicChain = buildPatronymicChain(person, people);

    // 2. If no search text, include directly
    if (tokens.length === 0) {
      results.push({
        person,
        score: 0,
        reasons: [],
        patronymicChain,
      });
      continue;
    }

    // 3. Build searchable fields
    const parents = person.parentIds
      .map((pid) => byId.get(pid))
      .filter((x): x is Person => Boolean(x));
    const father = parents.find((p) => p.gender === 'male');
    const mother = parents.find((p) => p.gender === 'female');

    const fields = [
      makeField(null, person.fullName, 100),
      makeField(null, person.lastName, 80),
      makeField('لقب', person.nickname, 75),
      makeField('نام پدر', father?.fullName, 70),
      makeField('نام پدر', patronymicChain, 65),
      makeField('نام مادر', mother?.fullName, 60),
      makeField('طایفه', person.clan, 62),
      makeField('تیره', person.subBranch, 58),
      makeField('محل سکونت', person.residence, 55),
      makeField('زادگاه', person.birthPlace, 55),
      makeField('شغل', person.occupation, 50),
      makeField('سال تولد', person.birthDate, 45),
      makeField('سال فوت', person.deathDate, 40),
      makeField('زندگی‌نامه', person.biography, 30),
    ].filter((f): f is SearchableField => Boolean(f));

    let totalScore = 0;
    let allTokensMatched = true;
    const reasonSet = new Set<string>();
    let usedFuzzy = false;

    for (const token of tokens) {
      let tokenBestScore = 0;
      let tokenBestReason: string | null = null;
      let tokenFuzzy = false;

      // Exact substring pass first
      for (const field of fields) {
        if (field.normalized.includes(token)) {
          const exactWordBonus = field.words.includes(token) ? 15 : 0;
          const candidateScore = field.weight + exactWordBonus;
          if (candidateScore > tokenBestScore) {
            tokenBestScore = candidateScore;
            tokenBestReason = field.label;
            tokenFuzzy = false;
          }
        }
      }

      // Fuzzy Levenshtein <= 1 fallback for tokens of length >= 4
      if (tokenBestScore === 0 && token.length >= 4) {
        for (const field of fields) {
          for (const word of field.words) {
            if (word !== token && tokens.includes(word)) continue;
            if (Math.abs(word.length - token.length) > 1) continue;
            if (levenshteinDistance(token, word) <= 1) {
              const candidateScore = Math.max(10, field.weight - 30);
              if (candidateScore > tokenBestScore) {
                tokenBestScore = candidateScore;
                tokenBestReason = field.label;
                tokenFuzzy = true;
              }
            }
          }
        }
      }

      if (tokenBestScore === 0) {
        allTokensMatched = false;
        break;
      }

      totalScore += tokenBestScore;
      if (tokenBestReason) reasonSet.add(tokenBestReason);
      if (tokenFuzzy) usedFuzzy = true;
    }

    if (!allTokensMatched) continue;

    if (usedFuzzy) {
      reasonSet.add('تطابق تقریبی');
    }

    results.push({
      person,
      score: totalScore,
      reasons: [...reasonSet],
      patronymicChain,
    });
  }

  if (tokens.length > 0) {
    results.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return persianCompare(a.person.fullName, b.person.fullName);
    });
  }

  return results;
}
