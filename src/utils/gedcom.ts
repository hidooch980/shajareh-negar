import { FamilyProject, Gender, MarriageRecord, Person } from '../types/family';
import { getEffectiveMarriageStatus, getMarriageRecord, sanitizeMarriages } from './marriages';
import { createBlankPerson } from './treeOps';

export interface GedcomParseResult {
  people: Person[];
  warnings: string[];
}

function sanitizeSingleLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function formatGedcomName(fullName: string): string {
  const cleaned = sanitizeSingleLine(fullName);
  if (!cleaned) return 'نامشخص //';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return `${parts[0]} //`;
  const surname = parts[parts.length - 1];
  const given = parts.slice(0, -1).join(' ');
  return `${given} /${surname}/`;
}

function parseGedcomName(raw: string): string {
  return raw
    .replace(/\//g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface FamBuildRecord {
  id: string;
  husbId?: string;
  wifeId?: string;
  childIds: string[];
}

/**
 * Exports a FamilyProject into a valid GEDCOM 5.5.1 UTF-8 string.
 */
export function exportProjectToGedcom(project: FamilyProject): string {
  const people = project.people;
  const personById = new Map(people.map((p) => [p.id, p]));
  const indiIdByPersonId = new Map<string, string>();
  people.forEach((p, idx) => {
    indiIdByPersonId.set(p.id, `@I${idx + 1}@`);
  });

  // Build FAM records from spouse links and parent-child links
  const famMap = new Map<string, FamBuildRecord>();
  let famCounter = 1;

  const getOrCreateFamily = (parentA?: string, parentB?: string): FamBuildRecord => {
    const validIds = [parentA, parentB].filter((id): id is string => Boolean(id && personById.has(id)));
    const unique = [...new Set(validIds)].sort();
    const key = unique.join('|');
    const existing = famMap.get(key);
    if (existing) return existing;

    let husbId: string | undefined;
    let wifeId: string | undefined;

    if (unique.length === 2) {
      const p1 = personById.get(unique[0])!;
      const p2 = personById.get(unique[1])!;
      if (p1.gender === 'male' && p2.gender === 'female') {
        husbId = p1.id;
        wifeId = p2.id;
      } else if (p2.gender === 'male' && p1.gender === 'female') {
        husbId = p2.id;
        wifeId = p1.id;
      } else {
        husbId = p1.id;
        wifeId = p2.id;
      }
    } else if (unique.length === 1) {
      const p1 = personById.get(unique[0])!;
      if (p1.gender === 'female') wifeId = p1.id;
      else husbId = p1.id;
    }

    const rec: FamBuildRecord = {
      id: `@F${famCounter++}@`,
      husbId,
      wifeId,
      childIds: [],
    };
    famMap.set(key, rec);
    return rec;
  };

  // Register all spouse pairs first
  for (const person of people) {
    for (const sid of person.spouseIds) {
      if (personById.has(sid) && sid !== person.id) {
        getOrCreateFamily(person.id, sid);
      }
    }
  }

  // Register all children into their parent family
  const famcByPersonId = new Map<string, string>();
  for (const child of people) {
    const validParents = child.parentIds.filter((pid) => personById.has(pid) && pid !== child.id);
    if (validParents.length === 0) continue;
    const fam = getOrCreateFamily(validParents[0], validParents[1]);
    if (!fam.childIds.includes(child.id)) {
      fam.childIds.push(child.id);
    }
    famcByPersonId.set(child.id, fam.id);
  }

  // Collect FAMS links per person
  const famsByPersonId = new Map<string, string[]>();
  const addFams = (personId: string | undefined, famId: string) => {
    if (!personId) return;
    const list = famsByPersonId.get(personId) ?? [];
    if (!list.includes(famId)) list.push(famId);
    famsByPersonId.set(personId, list);
  };
  for (const fam of famMap.values()) {
    addFams(fam.husbId, fam.id);
    addFams(fam.wifeId, fam.id);
  }

  const lines: string[] = [];
  const now = new Date();
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const gedDate = `${now.getUTCDate()} ${months[now.getUTCMonth()]} ${now.getUTCFullYear()}`;

  // Header
  lines.push('0 HEAD');
  lines.push('1 SOUR ShajarehNegar');
  lines.push('2 NAME شجره‌نگار');
  lines.push('2 VERS 8.5.0');
  lines.push('1 DEST ANY');
  lines.push(`1 DATE ${gedDate}`);
  lines.push('1 SUBM @SUBM1@');
  lines.push('1 CHAR UTF-8');
  lines.push('1 GEDC');
  lines.push('2 VERS 5.5.1');
  lines.push('2 FORM LINEAGE-LINKED');
  lines.push(`1 NOTE ${sanitizeSingleLine(project.name || 'شجره‌نامه خانوادگی')}`);
  lines.push('0 @SUBM1@ SUBM');
  lines.push(`1 NAME ${sanitizeSingleLine(project.bookSettings?.author || 'کاربر شجره‌نگار')}`);

  // INDI records
  for (const person of people) {
    const xref = indiIdByPersonId.get(person.id)!;
    lines.push(`0 ${xref} INDI`);
    lines.push(`1 NAME ${formatGedcomName(person.fullName)}`);
    if (person.nickname?.trim()) {
      lines.push(`1 NICK ${sanitizeSingleLine(person.nickname)}`);
    }
    lines.push(`1 SEX ${person.gender === 'female' ? 'F' : 'M'}`);

    if (person.birthDate?.trim() || person.birthPlace?.trim()) {
      lines.push('1 BIRT');
      if (person.birthDate?.trim()) {
        lines.push(`2 DATE ${sanitizeSingleLine(person.birthDate)}`);
      }
      if (person.birthPlace?.trim()) {
        lines.push(`2 PLAC ${sanitizeSingleLine(person.birthPlace)}`);
      }
    }

    if (person.residence?.trim()) {
      lines.push('1 RESI');
      lines.push('2 PLAC '+sanitizeSingleLine(person.residence));
    }

    if (!person.isAlive || person.deathDate?.trim() || person.deathPlace?.trim()) {
      if (!person.deathDate?.trim() && !person.deathPlace?.trim()) {
        lines.push('1 DEAT Y');
      } else {
        lines.push('1 DEAT');
        if (person.deathDate?.trim()) {
          lines.push(`2 DATE ${sanitizeSingleLine(person.deathDate)}`);
        }
        if (person.deathPlace?.trim()) {
          lines.push(`2 PLAC ${sanitizeSingleLine(person.deathPlace)}`);
        }
      }
    }

    if (person.clan?.trim()) {
      lines.push(`1 _CLAN ${sanitizeSingleLine(person.clan)}`);
    }
    if (person.subBranch?.trim()) {
      lines.push(`1 _SUBB ${sanitizeSingleLine(person.subBranch)}`);
    }
    if (person.occupation?.trim()) {
      lines.push(`1 OCCU ${sanitizeSingleLine(person.occupation)}`);
    }

    if (person.biography?.trim()) {
      const bioLines = person.biography.replace(/\r\n/g, '\n').split('\n');
      lines.push(`1 NOTE ${bioLines[0]}`);
      for (let i = 1; i < bioLines.length; i++) {
        lines.push(`2 CONT ${bioLines[i]}`);
      }
    }

    const famc = famcByPersonId.get(person.id);
    if (famc) {
      lines.push(`1 FAMC ${famc}`);
    }
    const famsList = famsByPersonId.get(person.id) ?? [];
    for (const fams of famsList) {
      lines.push(`1 FAMS ${fams}`);
    }
  }

  // FAM records
  for (const fam of famMap.values()) {
    lines.push(`0 ${fam.id} FAM`);
    if (fam.husbId) {
      lines.push(`1 HUSB ${indiIdByPersonId.get(fam.husbId)}`);
    }
    if (fam.wifeId) {
      lines.push(`1 WIFE ${indiIdByPersonId.get(fam.wifeId)}`);
    }
    if (fam.husbId && fam.wifeId) {
      const husb = personById.get(fam.husbId);
      const wife = personById.get(fam.wifeId);
      if (husb && wife) {
        const rec = getMarriageRecord(husb, wife.id, wife);
        const effStatus = getEffectiveMarriageStatus(husb, wife);
        if (rec.marriageDate || effStatus === 'married' || effStatus === 'widowed') {
          lines.push('1 MARR');
          if (rec.marriageDate) {
            lines.push(`2 DATE ${sanitizeSingleLine(rec.marriageDate)}`);
          }
        }
        if (effStatus === 'divorced') {
          lines.push('1 DIV');
          if (rec.endDate) {
            lines.push(`2 DATE ${sanitizeSingleLine(rec.endDate)}`);
          }
        }
      }
    }
    for (const childId of fam.childIds) {
      lines.push(`1 CHIL ${indiIdByPersonId.get(childId)}`);
    }
  }

  lines.push('0 TRLR');
  return lines.join('\n') + '\n';
}

interface RawIndi {
  xref: string;
  fullName: string;
  nickname?: string;
  gender: Gender;
  birthDate?: string;
  birthPlace?: string;
  residence?: string;
  clan?: string;
  subBranch?: string;
  isAlive: boolean;
  deathDate?: string;
  deathPlace?: string;
  occupation?: string;
  biographyLines: string[];
}

interface RawFam {
  xref: string;
  husb?: string;
  wife?: string;
  children: string[];
  marriageDate?: string;
  divorced?: boolean;
  divorceDate?: string;
}

/**
 * Parses a standard GEDCOM 5.5.1 UTF-8 file (.ged) into Person[] with valid
 * symmetric spouseIds and parentIds.
 */
export function parseGedcomToPeople(gedcomText: string): GedcomParseResult {
  const warnings: string[] = [];
  const cleaned = gedcomText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = cleaned.split('\n');

  const indis = new Map<string, RawIndi>();
  const fams = new Map<string, RawFam>();

  let currentSection: 'NONE' | 'INDI' | 'FAM' | 'OTHER' = 'NONE';
  let currentFamSubTag = '';
  let currentIndi: RawIndi | null = null;
  let currentFam: RawFam | null = null;
  let currentLevel1Tag = '';

  for (let lineIndex = 0; lineIndex < rawLines.length; lineIndex++) {
    const rawLine = rawLines[lineIndex].trim();
    if (!rawLine) continue;

    // GEDCOM line format: LEVEL [XREF] TAG [VALUE]
    const match = rawLine.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?:\s(.*))?$/);
    if (!match) {
      warnings.push(`سطر ${lineIndex + 1} ساختار استاندارد GEDCOM نداشت و نادیده گرفته شد.`);
      continue;
    }

    const level = Number(match[1]);
    const xref = match[2];
    const tag = match[3].toUpperCase();
    const value = match[4] ?? '';

    if (level === 0) {
      currentLevel1Tag = '';
      if (tag === 'INDI' && xref) {
        currentSection = 'INDI';
        currentIndi = {
          xref,
          fullName: '',
          gender: 'male',
          isAlive: true,
          biographyLines: [],
        };
        indis.set(xref, currentIndi);
        currentFam = null;
      } else if (tag === 'FAM' && xref) {
        currentSection = 'FAM';
        currentFam = {
          xref,
          children: [],
        };
        fams.set(xref, currentFam);
        currentIndi = null;
      } else {
        currentSection = 'OTHER';
        currentIndi = null;
        currentFam = null;
      }
      continue;
    }

    if (currentSection === 'INDI' && currentIndi) {
      if (level === 1) {
        currentLevel1Tag = tag;
        switch (tag) {
          case 'NAME': {
            const parsed = parseGedcomName(value);
            if (parsed && !currentIndi.fullName) {
              currentIndi.fullName = parsed;
            }
            break;
          }
          case 'NICK': {
            const nick = value.trim();
            if (nick) currentIndi.nickname = nick;
            break;
          }
          case 'SEX': {
            currentIndi.gender = value.trim().toUpperCase() === 'F' ? 'female' : 'male';
            break;
          }
          case 'DEAT': {
            currentIndi.isAlive = false;
            break;
          }
          case '_CLAN': {
            const clanVal = value.trim();
            if (clanVal) currentIndi.clan = clanVal;
            break;
          }
          case '_SUBB': {
            const subVal = value.trim();
            if (subVal) currentIndi.subBranch = subVal;
            break;
          }
          case 'OCCU': {
            const occ = value.trim();
            if (occ) currentIndi.occupation = occ;
            break;
          }
          case 'NOTE': {
            if (value.trim() || currentIndi.biographyLines.length > 0) {
              currentIndi.biographyLines.push(value);
            }
            break;
          }
          default:
            break;
        }
      } else if (level === 2) {
        if (currentLevel1Tag === 'BIRT') {
          if (tag === 'DATE' && value.trim()) currentIndi.birthDate = value.trim();
          if (tag === 'PLAC' && value.trim()) currentIndi.birthPlace = value.trim();
        } else if (currentLevel1Tag === 'RESI') {
          if (tag === 'PLAC' && value.trim()) currentIndi.residence = value.trim();
        } else if (currentLevel1Tag === 'DEAT') {
          currentIndi.isAlive = false;
          if (tag === 'DATE' && value.trim()) currentIndi.deathDate = value.trim();
          if (tag === 'PLAC' && value.trim()) currentIndi.deathPlace = value.trim();
        } else if (currentLevel1Tag === 'NAME' && tag === 'NICK' && value.trim()) {
          currentIndi.nickname = value.trim();
        } else if (currentLevel1Tag === 'NOTE') {
          if (tag === 'CONT') {
            currentIndi.biographyLines.push(value);
          } else if (tag === 'CONC') {
            if (currentIndi.biographyLines.length === 0) {
              currentIndi.biographyLines.push(value);
            } else {
              currentIndi.biographyLines[currentIndi.biographyLines.length - 1] += value;
            }
          }
        }
      }
    } else if (currentSection === 'FAM' && currentFam) {
      if (level === 1) {
        currentFamSubTag = tag;
        const ref = value.trim();
        if (tag === 'HUSB' && ref) currentFam.husb = ref;
        else if (tag === 'WIFE' && ref) currentFam.wife = ref;
        else if (tag === 'CHIL' && ref) currentFam.children.push(ref);
        else if (tag === 'DIV') currentFam.divorced = true;
      } else if (level === 2 && tag === 'DATE' && value.trim()) {
        if (currentFamSubTag === 'MARR') currentFam.marriageDate = value.trim();
        else if (currentFamSubTag === 'DIV') currentFam.divorceDate = value.trim();
      }
    }
  }

  if (indis.size === 0) {
    warnings.push('هیچ رکورد فردی (INDI) در فایل GEDCOM پیدا نشد.');
    return { people: [], warnings };
  }

  // Convert RawIndi -> Person
  const xrefToPerson = new Map<string, Person>();
  for (const raw of indis.values()) {
    const bio = raw.biographyLines.join('\n').trim();
    const person = createBlankPerson({
      fullName: raw.fullName || 'عضو بدون نام',
      nickname: raw.nickname,
      gender: raw.gender,
      birthDate: raw.birthDate,
      birthPlace: raw.birthPlace,
      residence: raw.residence,
      clan: raw.clan,
      subBranch: raw.subBranch,
      isAlive: raw.isAlive,
      deathDate: raw.deathDate,
      deathPlace: raw.deathPlace,
      occupation: raw.occupation,
      biography: bio || undefined,
      parentIds: [],
      spouseIds: [],
    });
    xrefToPerson.set(raw.xref, person);
  }

  // Resolve FAM links into symmetric spouseIds and parentIds
  for (const fam of fams.values()) {
    const husb = fam.husb ? xrefToPerson.get(fam.husb) : undefined;
    const wife = fam.wife ? xrefToPerson.get(fam.wife) : undefined;

    if (husb && wife && husb.id !== wife.id) {
      if (!husb.spouseIds.includes(wife.id)) husb.spouseIds.push(wife.id);
      if (!wife.spouseIds.includes(husb.id)) wife.spouseIds.push(husb.id);
      const status: MarriageRecord['status'] = fam.divorced
        ? 'divorced'
        : !husb.isAlive || !wife.isAlive
          ? 'widowed'
          : 'married';
      const hasMeta =
        Boolean(fam.marriageDate) ||
        Boolean(fam.divorceDate) ||
        status !== 'married';
      if (hasMeta) {
        const husbRec: MarriageRecord = {
          spouseId: wife.id,
          status,
          ...(fam.marriageDate ? { marriageDate: fam.marriageDate } : {}),
          ...(status === 'divorced' && fam.divorceDate ? { endDate: fam.divorceDate } : {}),
        };
        const wifeRec: MarriageRecord = {
          spouseId: husb.id,
          status,
          ...(fam.marriageDate ? { marriageDate: fam.marriageDate } : {}),
          ...(status === 'divorced' && fam.divorceDate ? { endDate: fam.divorceDate } : {}),
        };
        husb.marriages = sanitizeMarriages([...(husb.marriages ?? []), husbRec], husb.spouseIds);
        wife.marriages = sanitizeMarriages([...(wife.marriages ?? []), wifeRec], wife.spouseIds);
      }
    }

    const parentIds: string[] = [];
    if (husb) parentIds.push(husb.id);
    if (wife && !parentIds.includes(wife.id)) parentIds.push(wife.id);

    for (const childXref of fam.children) {
      const child = xrefToPerson.get(childXref);
      if (!child) continue;
      for (const pid of parentIds) {
        if (pid !== child.id && !child.parentIds.includes(pid) && child.parentIds.length < 2) {
          child.parentIds.push(pid);
        }
      }
    }
  }

  return {
    people: [...xrefToPerson.values()],
    warnings,
  };
}
