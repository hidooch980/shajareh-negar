import { Gender, Person } from '../types/family';

export type EdgeKind = 'parent' | 'child' | 'spouse';

export interface PathStep {
  fromId: string;
  toId: string;
  kind: EdgeKind;
}

export interface KinshipResult {
  connected: boolean;
  label: string;
  description: string;
  pathIds: string[];
  steps: PathStep[];
}

function findShortestPath(
  people: Person[],
  fromId: string,
  toId: string
): PathStep[] | null {
  if (fromId === toId) return [];

  const map = new Map(people.map((p) => [p.id, p]));
  if (!map.has(fromId) || !map.has(toId)) return null;

  // Build adjacency list
  const adj = new Map<string, { toId: string; kind: EdgeKind }[]>();
  const addEdge = (a: string, b: string, kind: EdgeKind) => {
    const list = adj.get(a) ?? [];
    list.push({ toId: b, kind });
    adj.set(a, list);
  };

  for (const p of people) {
    for (const pid of p.parentIds) {
      if (map.has(pid)) {
        addEdge(p.id, pid, 'parent');
        addEdge(pid, p.id, 'child');
      }
    }
    for (const sid of p.spouseIds) {
      if (map.has(sid)) {
        addEdge(p.id, sid, 'spouse');
      }
    }
  }

  // BFS for shortest path
  const visited = new Set<string>([fromId]);
  const queue: { id: string; steps: PathStep[] }[] = [{ id: fromId, steps: [] }];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const neighbors = adj.get(curr.id) ?? [];
    for (const nb of neighbors) {
      if (visited.has(nb.toId)) continue;
      const nextSteps: PathStep[] = [
        ...curr.steps,
        { fromId: curr.id, toId: nb.toId, kind: nb.kind },
      ];
      if (nb.toId === toId) return nextSteps;
      visited.add(nb.toId);
      queue.push({ id: nb.toId, steps: nextSteps });
    }
  }

  return null;
}

function stepLabel(kind: EdgeKind, toGender: Gender): string {
  if (kind === 'parent') return toGender === 'male' ? 'پدر' : 'مادر';
  if (kind === 'child') return toGender === 'male' ? 'پسر' : 'دختر';
  return 'همسر';
}

/**
 * Computes what personB is to personA in Persian.
 * Example: calculateKinship(people, childId, fatherId) => "پدر"
 */
export function calculateKinship(
  people: Person[],
  personAId: string,
  personBId: string
): KinshipResult {
  const map = new Map(people.map((p) => [p.id, p]));
  const personA = map.get(personAId);
  const personB = map.get(personBId);

  if (!personA || !personB) {
    return {
      connected: false,
      label: 'نامشخص',
      description: 'یکی از اعضای انتخاب‌شده در شجره‌نامه یافت نشد.',
      pathIds: [],
      steps: [],
    };
  }

  if (personAId === personBId) {
    return {
      connected: true,
      label: 'خود شخص',
      description: `«${personA.fullName}» همان فرد انتخاب‌شده است.`,
      pathIds: [personAId],
      steps: [],
    };
  }

  const steps = findShortestPath(people, personAId, personBId);
  if (!steps) {
    return {
      connected: false,
      label: 'بدون پیوند ثبت‌شده',
      description: `بین «${personA.fullName}» و «${personB.fullName}» مسیر خویشاوندی در نمودار ثبت نشده است.`,
      pathIds: [],
      steps: [],
    };
  }

  const pathIds = [personAId, ...steps.map((s) => s.toId)];
  const pattern = steps.map((s) => s.kind).join('>');
  const bGender = personB.gender;
  const aGender = personA.gender;

  let label = '';

  // 1-step relations
  if (pattern === 'spouse') {
    label = 'همسر';
  } else if (pattern === 'parent') {
    label = bGender === 'male' ? 'پدر' : 'مادر';
  } else if (pattern === 'child') {
    label = bGender === 'male' ? 'پسر' : 'دختر';
  }
  // 2-step relations
  else if (pattern === 'parent>child') {
    label = bGender === 'male' ? 'برادر' : 'خواهر';
  } else if (pattern === 'parent>parent') {
    const mid = map.get(steps[0].toId)!;
    const side = mid.gender === 'male' ? 'پدری' : 'مادری';
    label = bGender === 'male' ? `پدربزرگ ${side}` : `مادربزرگ ${side}`;
  } else if (pattern === 'child>child') {
    const mid = map.get(steps[0].toId)!;
    const side = mid.gender === 'male' ? 'پسری' : 'دختری';
    label = `نوه (${side})`;
  } else if (pattern === 'spouse>parent') {
    if (aGender === 'male') {
      label = bGender === 'male' ? 'پدرزن' : 'مادرزن';
    } else {
      label = bGender === 'male' ? 'پدرشوهر' : 'مادرشوهر';
    }
  } else if (pattern === 'child>spouse') {
    label = bGender === 'male' ? 'داماد' : 'عروس';
  }
  // 3-step relations
  else if (pattern === 'parent>parent>parent') {
    label = bGender === 'male' ? 'جد (پدرِ پدربزرگ/مادربزرگ)' : 'جده (مادرِ پدربزرگ/مادربزرگ)';
  } else if (pattern === 'child>child>child') {
    label = 'نتیجه';
  } else if (pattern === 'parent>parent>child') {
    // Paternal or maternal uncle/aunt
    const parentNode = map.get(steps[0].toId)!;
    if (parentNode.gender === 'male') {
      label = bGender === 'male' ? 'عمو' : 'عمه';
    } else {
      label = bGender === 'male' ? 'دایی' : 'خاله';
    }
  } else if (pattern === 'parent>child>child') {
    // Nephew / Niece
    const siblingNode = map.get(steps[1].toId)!;
    label = siblingNode.gender === 'male' ? 'برادرزاده' : 'خواهرزاده';
  } else if (pattern === 'parent>child>spouse') {
    const siblingNode = map.get(steps[1].toId)!;
    if (siblingNode.gender === 'male' && bGender === 'female') label = 'زن‌داداش';
    else if (siblingNode.gender === 'female' && bGender === 'male') label = 'شوهرخواهر';
    else label = 'همسر خواهر/برادر';
  } else if (pattern === 'spouse>parent>child') {
    if (aGender === 'male') {
      label = bGender === 'male' ? 'برادرزن' : 'خواهرزن';
    } else {
      label = bGender === 'male' ? 'برادرشوهر' : 'خواهرشوهر';
    }
  }
  // 4-step relations
  else if (pattern === 'child>child>child>child') {
    label = 'نبیره';
  } else if (pattern === 'parent>parent>child>child') {
    // Cousins! Distinguish paternal/maternal + uncle/aunt + cousin gender
    const parentNode = map.get(steps[0].toId)!;
    const auntOrUncleNode = map.get(steps[2].toId)!;
    const childPrefix = bGender === 'male' ? 'پسر' : 'دختر';
    if (parentNode.gender === 'male') {
      label = auntOrUncleNode.gender === 'male' ? `${childPrefix}عمو` : `${childPrefix}عمه`;
    } else {
      label = auntOrUncleNode.gender === 'male' ? `${childPrefix}دایی` : `${childPrefix}خاله`;
    }
  } else if (pattern === 'parent>parent>child>spouse') {
    const parentNode = map.get(steps[0].toId)!;
    const auntOrUncleNode = map.get(steps[2].toId)!;
    if (parentNode.gender === 'male') {
      label = auntOrUncleNode.gender === 'male' ? 'زن‌عمو' : 'شوهرعمه';
    } else {
      label = auntOrUncleNode.gender === 'male' ? 'زن‌دایی' : 'شوهرخاله';
    }
  }

  // Fallback chain description
  const chainNames = pathIds.map((id) => map.get(id)?.fullName ?? '').filter(Boolean);
  if (!label) {
    const stepText = steps
      .map((s) => stepLabel(s.kind, map.get(s.toId)?.gender ?? 'male'))
      .join(' ← ');
    label = `خویشاوند (${steps.length} مرحله)`;
    return {
      connected: true,
      label,
      description: `«${personB.fullName}» از طریق مسیر (${stepText}) به «${personA.fullName}» متصل است: ${chainNames.join(' ← ')}`,
      pathIds,
      steps,
    };
  }

  return {
    connected: true,
    label,
    description: `«${personB.fullName}» ${label}ِ «${personA.fullName}» است.`,
    pathIds,
    steps,
  };
}
