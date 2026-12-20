import { Person } from '../types/family';
import { persianCompare } from './persian';
import { normalizePersianText } from './smartSearch';

export type GeoRegion =
  | 'iran'
  | 'middle-east'
  | 'south-asia'
  | 'europe'
  | 'americas'
  | 'oceania'
  | 'east-asia';

export interface GazetteerPlace {
  id: string;
  name: string;
  province?: string;
  region: GeoRegion;
  lat: number;
  lng: number;
  aliases: string[];
}

export interface GeoCityNode {
  id: string;
  name: string;
  province?: string;
  region: GeoRegion;
  lat: number;
  lng: number;
  bornCount: number;
  residenceCount: number;
  deathCount: number;
  totalPeople: number;
  people: Person[];
  bornPeople: Person[];
  residencePeople: Person[];
  deathPeople: Person[];
  generations: number[];
}

export type MigrationFlowType = 'personal' | 'generational';

export interface GeoMigrationFlow {
  id: string;
  fromId: string;
  fromName: string;
  fromLat: number;
  fromLng: number;
  toId: string;
  toName: string;
  toLat: number;
  toLng: number;
  type: MigrationFlowType;
  count: number;
  people: Person[];
}

export interface UnmappedPlace {
  name: string;
  count: number;
  people: Person[];
  roles: {
    birth: number;
    residence: number;
    death: number;
  };
}

export interface GeoCityHighlight {
  id: string;
  name: string;
  count: number;
}

export interface FamilyGeoMigrationStats {
  totalPeople: number;
  totalMappedPeople: number;
  uniqueCitiesCount: number;
  migrationFlowsCount: number;
  totalMigrationsCount: number;
  topOriginCity: GeoCityHighlight | null;
  topResidenceCity: GeoCityHighlight | null;
  hasDiasporaCities: boolean;
}

export interface GeoMigrationFilterOptions {
  generation?: number | 'all';
  clan?: string | 'all';
}

export interface FamilyGeoMigrationResult {
  cityNodes: GeoCityNode[];
  migrationFlows: GeoMigrationFlow[];
  unmappedPlaces: UnmappedPlace[];
  stats: FamilyGeoMigrationStats;
  availableGenerations: number[];
  availableClans: string[];
  personGenerations: Record<string, number>;
}

/**
 * Comprehensive offline gazetteer covering Sistan & Baluchestan towns,
 * all 31 Iranian provincial capitals & major cities, and neighboring/diaspora hubs.
 */
export const GAZETTEER: readonly GazetteerPlace[] = [
  // ==================== Sistan & Baluchestan (Baluchestan priority) ====================
  {
    id: 'hidooch',
    name: 'هیدوچ',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 27.0005,
    lng: 62.1112,
    aliases: ['هیدوچ', 'هدوچ', 'hidooch', 'hiduch', 'hidouch', 'hiduoch'],
  },
  {
    id: 'sib-soran',
    name: 'سیب و سوران',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 27.2856,
    lng: 61.9964,
    aliases: ['سیب و سوران', 'سوران', 'سیب', 'sib o soran', 'sib and soran', 'soran', 'siban'],
  },
  {
    id: 'saravan',
    name: 'سراوان',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 27.3708,
    lng: 62.3342,
    aliases: ['سراوان', 'saravan', 'شستون'],
  },
  {
    id: 'khash',
    name: 'خاش',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 28.2211,
    lng: 61.2158,
    aliases: ['خاش', 'khash', 'واش'],
  },
  {
    id: 'iranshahr',
    name: 'ایرانشهر',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 27.2025,
    lng: 60.6848,
    aliases: ['ایرانشهر', 'ایران شهر', 'iranshahr', 'پهره'],
  },
  {
    id: 'zahedan',
    name: 'زاهدان',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 29.4963,
    lng: 60.8629,
    aliases: ['زاهدان', 'zahedan', 'دزداب'],
  },
  {
    id: 'chabahar',
    name: 'چابهار',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 25.2919,
    lng: 60.643,
    aliases: ['چابهار', 'چاه بهار', 'chabahar', 'chahbahar'],
  },
  {
    id: 'konarak',
    name: 'کنارک',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 25.3604,
    lng: 60.3995,
    aliases: ['کنارک', 'konarak'],
  },
  {
    id: 'nikshahr',
    name: 'نیک‌شهر',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 26.2258,
    lng: 60.2143,
    aliases: ['نیک شهر', 'نیک‌شهر', 'نیکشهر', 'nikshahr', 'گه'],
  },
  {
    id: 'zabol',
    name: 'زابل',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 31.0287,
    lng: 61.5012,
    aliases: ['زابل', 'zabol', 'سیستان'],
  },
  {
    id: 'rask',
    name: 'راسک',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 26.2367,
    lng: 61.399,
    aliases: ['راسک', 'rask'],
  },
  {
    id: 'sarbaz',
    name: 'سرباز',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 26.6308,
    lng: 61.2571,
    aliases: ['سرباز', 'sarbaz', 'کلات سرباز'],
  },
  {
    id: 'mehrestan',
    name: 'مهرستان',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 27.1319,
    lng: 61.6789,
    aliases: ['مهرستان', 'زابلی', 'mehrestan', 'zaboli'],
  },
  {
    id: 'fanuj',
    name: 'فنوج',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 26.5742,
    lng: 59.6392,
    aliases: ['فنوج', 'fanuj', 'فنوچ'],
  },
  {
    id: 'dalgan',
    name: 'دلگان',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 27.4754,
    lng: 59.4717,
    aliases: ['دلگان', 'گلمورتی', 'dalgan'],
  },
  {
    id: 'bampur',
    name: 'بمپور',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 27.1945,
    lng: 60.459,
    aliases: ['بمپور', 'bampur'],
  },
  {
    id: 'qasrqand',
    name: 'قصرقند',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 26.2483,
    lng: 60.7525,
    aliases: ['قصرقند', 'قصر قند', 'qasrqand', 'ghasreghand'],
  },
  {
    id: 'mirjaveh',
    name: 'میرجاوه',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 29.0257,
    lng: 61.4559,
    aliases: ['میرجاوه', 'mirjaveh'],
  },
  {
    id: 'jaleq',
    name: 'جالق',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 27.5955,
    lng: 62.6956,
    aliases: ['جالق', 'گلشن', 'jaleq'],
  },
  {
    id: 'dashtiari',
    name: 'دشتیاری',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 25.389,
    lng: 61.138,
    aliases: ['دشتیاری', 'نگور', 'dashtiari', 'negur'],
  },
  {
    id: 'taftan',
    name: 'تفتان',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 28.598,
    lng: 60.785,
    aliases: ['تفتان', 'نوک آباد', 'نوک‌آباد', 'taftan'],
  },
  {
    id: 'zehak',
    name: 'زهک',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 30.8938,
    lng: 61.6803,
    aliases: ['زهک', 'zehak'],
  },
  {
    id: 'hirmand',
    name: 'هیرمند',
    province: 'سیستان و بلوچستان',
    region: 'iran',
    lat: 31.15,
    lng: 61.78,
    aliases: ['هیرمند', 'دوست محمد', 'hirmand'],
  },

  // ==================== All 31 Iranian Provincial Capitals ====================
  {
    id: 'tehran',
    name: 'تهران',
    province: 'تهران',
    region: 'iran',
    lat: 35.6892,
    lng: 51.389,
    aliases: ['تهران', 'tehran', 'طهران', 'ری', 'شهرری', 'شمیران'],
  },
  {
    id: 'mashhad',
    name: 'مشهد',
    province: 'خراسان رضوی',
    region: 'iran',
    lat: 36.2605,
    lng: 59.6168,
    aliases: ['مشهد', 'مشهد مقدس', 'mashhad', 'طوس'],
  },
  {
    id: 'isfahan',
    name: 'اصفهان',
    province: 'اصفهان',
    region: 'iran',
    lat: 32.6546,
    lng: 51.668,
    aliases: ['اصفهان', 'isfahan', 'esfahan'],
  },
  {
    id: 'shiraz',
    name: 'شیراز',
    province: 'فارس',
    region: 'iran',
    lat: 29.5918,
    lng: 52.5837,
    aliases: ['شیراز', 'shiraz'],
  },
  {
    id: 'tabriz',
    name: 'تبریز',
    province: 'آذربایجان شرقی',
    region: 'iran',
    lat: 38.0962,
    lng: 46.2738,
    aliases: ['تبریز', 'tabriz'],
  },
  {
    id: 'karaj',
    name: 'کرج',
    province: 'البرز',
    region: 'iran',
    lat: 35.84,
    lng: 50.9391,
    aliases: ['کرج', 'karaj', 'البرز'],
  },
  {
    id: 'ahvaz',
    name: 'اهواز',
    province: 'خوزستان',
    region: 'iran',
    lat: 31.3183,
    lng: 48.6706,
    aliases: ['اهواز', 'ahvaz', 'ahwaz'],
  },
  {
    id: 'qom',
    name: 'قم',
    province: 'قم',
    region: 'iran',
    lat: 34.6401,
    lng: 50.8764,
    aliases: ['قم', 'qom', 'ghom'],
  },
  {
    id: 'kerman',
    name: 'کرمان',
    province: 'کرمان',
    region: 'iran',
    lat: 30.2839,
    lng: 57.0834,
    aliases: ['کرمان', 'kerman'],
  },
  {
    id: 'yazd',
    name: 'یزد',
    province: 'یزد',
    region: 'iran',
    lat: 31.8974,
    lng: 54.3569,
    aliases: ['یزد', 'yazd'],
  },
  {
    id: 'rasht',
    name: 'رشت',
    province: 'گیلان',
    region: 'iran',
    lat: 37.2808,
    lng: 49.5832,
    aliases: ['رشت', 'rasht', 'گیلان'],
  },
  {
    id: 'sari',
    name: 'ساری',
    province: 'مازندران',
    region: 'iran',
    lat: 36.5633,
    lng: 53.0601,
    aliases: ['ساری', 'sari', 'مازندران'],
  },
  {
    id: 'bandar-abbas',
    name: 'بندرعباس',
    province: 'هرمزگان',
    region: 'iran',
    lat: 27.1832,
    lng: 56.2666,
    aliases: ['بندرعباس', 'بندر عباس', 'bandar abbas', 'bandarabbas', 'هرمزگان'],
  },
  {
    id: 'bushehr',
    name: 'بوشهر',
    province: 'بوشهر',
    region: 'iran',
    lat: 28.9234,
    lng: 50.8203,
    aliases: ['بوشهر', 'بندر بوشهر', 'bushehr', 'boushehr'],
  },
  {
    id: 'kermanshah',
    name: 'کرمانشاه',
    province: 'کرمانشاه',
    region: 'iran',
    lat: 34.3142,
    lng: 47.065,
    aliases: ['کرمانشاه', 'kermanshah'],
  },
  {
    id: 'hamedan',
    name: 'همدان',
    province: 'همدان',
    region: 'iran',
    lat: 34.7989,
    lng: 48.515,
    aliases: ['همدان', 'hamedan', 'hamadan'],
  },
  {
    id: 'arak',
    name: 'اراک',
    province: 'مرکزی',
    region: 'iran',
    lat: 34.0954,
    lng: 49.7013,
    aliases: ['اراک', 'arak'],
  },
  {
    id: 'urmia',
    name: 'ارومیه',
    province: 'آذربایجان غربی',
    region: 'iran',
    lat: 37.5527,
    lng: 45.0761,
    aliases: ['ارومیه', 'اورمیه', 'urmia', 'oroumieh'],
  },
  {
    id: 'ardabil',
    name: 'اردبیل',
    province: 'اردبیل',
    region: 'iran',
    lat: 38.2498,
    lng: 48.2933,
    aliases: ['اردبیل', 'ardabil', 'ardebil'],
  },
  {
    id: 'sanandaj',
    name: 'سنندج',
    province: 'کردستان',
    region: 'iran',
    lat: 35.3219,
    lng: 46.9862,
    aliases: ['سنندج', 'sanandaj', 'سنه'],
  },
  {
    id: 'zanjan',
    name: 'زنجان',
    province: 'زنجان',
    region: 'iran',
    lat: 36.6736,
    lng: 48.4787,
    aliases: ['زنجان', 'zanjan'],
  },
  {
    id: 'qazvin',
    name: 'قزوین',
    province: 'قزوین',
    region: 'iran',
    lat: 36.2688,
    lng: 50.0041,
    aliases: ['قزوین', 'qazvin', 'ghazvin'],
  },
  {
    id: 'gorgan',
    name: 'گرگان',
    province: 'گلستان',
    region: 'iran',
    lat: 36.8427,
    lng: 54.4439,
    aliases: ['گرگان', 'gorgan', 'استرآباد'],
  },
  {
    id: 'bojnurd',
    name: 'بجنورد',
    province: 'خراسان شمالی',
    region: 'iran',
    lat: 37.4747,
    lng: 57.329,
    aliases: ['بجنورد', 'bojnurd', 'bojnourd'],
  },
  {
    id: 'birjand',
    name: 'بیرجند',
    province: 'خراسان جنوبی',
    region: 'iran',
    lat: 32.8663,
    lng: 59.2211,
    aliases: ['بیرجند', 'birjand'],
  },
  {
    id: 'ilam',
    name: 'ایلام',
    province: 'ایلام',
    region: 'iran',
    lat: 33.6374,
    lng: 46.4227,
    aliases: ['ایلام', 'ilam'],
  },
  {
    id: 'khorramabad',
    name: 'خرم‌آباد',
    province: 'لرستان',
    region: 'iran',
    lat: 33.4878,
    lng: 48.3558,
    aliases: ['خرم آباد', 'خرم‌آباد', 'خرماباد', 'khorramabad'],
  },
  {
    id: 'shahrekord',
    name: 'شهرکرد',
    province: 'چهارمحال و بختیاری',
    region: 'iran',
    lat: 32.3256,
    lng: 50.8644,
    aliases: ['شهرکرد', 'شهر کرد', 'shahrekord'],
  },
  {
    id: 'yasuj',
    name: 'یاسوج',
    province: 'کهگیلویه و بویراحمد',
    region: 'iran',
    lat: 30.6682,
    lng: 51.588,
    aliases: ['یاسوج', 'yasuj', 'yasouj'],
  },
  {
    id: 'semnan',
    name: 'سمنان',
    province: 'سمنان',
    region: 'iran',
    lat: 35.5769,
    lng: 53.392,
    aliases: ['سمنان', 'semnan'],
  },

  // ==================== Major Additional Iranian Cities & Islands ====================
  {
    id: 'kish',
    name: 'کیش',
    province: 'هرمزگان',
    region: 'iran',
    lat: 26.5578,
    lng: 53.9801,
    aliases: ['کیش', 'جزیره کیش', 'kish'],
  },
  {
    id: 'qeshm',
    name: 'قشم',
    province: 'هرمزگان',
    region: 'iran',
    lat: 26.9581,
    lng: 56.2719,
    aliases: ['قشم', 'جزیره قشم', 'qeshm'],
  },
  {
    id: 'bam',
    name: 'بم',
    province: 'کرمان',
    region: 'iran',
    lat: 29.106,
    lng: 58.357,
    aliases: ['بم', 'bam'],
  },
  {
    id: 'jiroft',
    name: 'جیرفت',
    province: 'کرمان',
    region: 'iran',
    lat: 28.6789,
    lng: 57.7406,
    aliases: ['جیرفت', 'jiroft'],
  },
  {
    id: 'rafsanjan',
    name: 'رفسنجان',
    province: 'کرمان',
    region: 'iran',
    lat: 30.4067,
    lng: 55.9939,
    aliases: ['رفسنجان', 'rafsanjan'],
  },
  {
    id: 'sirjan',
    name: 'سیرجان',
    province: 'کرمان',
    region: 'iran',
    lat: 29.452,
    lng: 55.6813,
    aliases: ['سیرجان', 'sirjan'],
  },
  {
    id: 'minab',
    name: 'میناب',
    province: 'هرمزگان',
    region: 'iran',
    lat: 27.1467,
    lng: 57.0801,
    aliases: ['میناب', 'minab'],
  },
  {
    id: 'jask',
    name: 'جاسک',
    province: 'هرمزگان',
    region: 'iran',
    lat: 25.6439,
    lng: 57.7745,
    aliases: ['جاسک', 'بندر جاسک', 'jask'],
  },
  {
    id: 'kashan',
    name: 'کاشان',
    province: 'اصفهان',
    region: 'iran',
    lat: 33.985,
    lng: 51.41,
    aliases: ['کاشان', 'kashan'],
  },
  {
    id: 'neyshabur',
    name: 'نیشابور',
    province: 'خراسان رضوی',
    region: 'iran',
    lat: 36.2133,
    lng: 58.7958,
    aliases: ['نیشابور', 'neyshabur', 'nishapur'],
  },
  {
    id: 'sabzevar',
    name: 'سبزوار',
    province: 'خراسان رضوی',
    region: 'iran',
    lat: 36.2126,
    lng: 57.6819,
    aliases: ['سبزوار', 'sabzevar'],
  },
  {
    id: 'babol',
    name: 'بابل',
    province: 'مازندران',
    region: 'iran',
    lat: 36.5513,
    lng: 52.679,
    aliases: ['بابل', 'babol'],
  },
  {
    id: 'amol',
    name: 'آمل',
    province: 'مازندران',
    region: 'iran',
    lat: 36.4696,
    lng: 52.3507,
    aliases: ['آمل', 'امل', 'amol'],
  },
  {
    id: 'abadan',
    name: 'آبادان',
    province: 'خوزستان',
    region: 'iran',
    lat: 30.3392,
    lng: 48.3043,
    aliases: ['آبادان', 'ابادان', 'abadan'],
  },
  {
    id: 'dezful',
    name: 'دزفول',
    province: 'خوزستان',
    region: 'iran',
    lat: 32.3811,
    lng: 48.4058,
    aliases: ['دزفول', 'dezful'],
  },
  {
    id: 'gonbad',
    name: 'گنبد کاووس',
    province: 'گلستان',
    region: 'iran',
    lat: 37.25,
    lng: 55.1672,
    aliases: ['گنبد کاووس', 'گنبدکاووس', 'گنبد', 'gonbad'],
  },
  {
    id: 'shahroud',
    name: 'شاهرود',
    province: 'سمنان',
    region: 'iran',
    lat: 36.4182,
    lng: 54.9763,
    aliases: ['شاهرود', 'shahroud', 'shahrud'],
  },
  {
    id: 'borujerd',
    name: 'بروجرد',
    province: 'لرستان',
    region: 'iran',
    lat: 33.8973,
    lng: 48.7516,
    aliases: ['بروجرد', 'borujerd'],
  },
  {
    id: 'lar',
    name: 'لار',
    province: 'فارس',
    region: 'iran',
    lat: 27.6835,
    lng: 54.3413,
    aliases: ['لار', 'لارستان', 'lar'],
  },
  {
    id: 'kahnooj',
    name: 'کهنوج',
    province: 'کرمان',
    region: 'iran',
    lat: 27.9519,
    lng: 57.6996,
    aliases: ['کهنوج', 'kahnooj', 'kahnuj'],
  },

  // ==================== Neighboring & Gulf / South Asia Hubs ====================
  {
    id: 'dubai',
    name: 'دبی',
    province: 'امارات',
    region: 'middle-east',
    lat: 25.2048,
    lng: 55.2708,
    aliases: ['دبی', 'دوبی', 'dubai', 'امارات'],
  },
  {
    id: 'abu-dhabi',
    name: 'ابوظبی',
    province: 'امارات',
    region: 'middle-east',
    lat: 24.4539,
    lng: 54.3773,
    aliases: ['ابوظبی', 'ابو ظبی', 'abu dhabi', 'abudhabi'],
  },
  {
    id: 'sharjah',
    name: 'شارجه',
    province: 'امارات',
    region: 'middle-east',
    lat: 25.3463,
    lng: 55.4209,
    aliases: ['شارجه', 'sharjah'],
  },
  {
    id: 'muscat',
    name: 'مسقط',
    province: 'عمان',
    region: 'middle-east',
    lat: 23.588,
    lng: 58.3829,
    aliases: ['مسقط', 'عمان', 'muscat', 'oman'],
  },
  {
    id: 'doha',
    name: 'دوحه',
    province: 'قطر',
    region: 'middle-east',
    lat: 25.2854,
    lng: 51.531,
    aliases: ['دوحه', 'قطر', 'doha', 'qatar'],
  },
  {
    id: 'kuwait',
    name: 'کویت',
    province: 'کویت',
    region: 'middle-east',
    lat: 29.3759,
    lng: 47.9774,
    aliases: ['کویت', 'kuwait'],
  },
  {
    id: 'manama',
    name: 'منامه',
    province: 'بحرین',
    region: 'middle-east',
    lat: 26.2285,
    lng: 50.586,
    aliases: ['منامه', 'بحرین', 'manama', 'bahrain'],
  },
  {
    id: 'najaf',
    name: 'نجف',
    province: 'عراق',
    region: 'middle-east',
    lat: 32.0,
    lng: 44.336,
    aliases: ['نجف', 'نجف اشرف', 'najaf'],
  },
  {
    id: 'karbala',
    name: 'کربلا',
    province: 'عراق',
    region: 'middle-east',
    lat: 32.616,
    lng: 44.0249,
    aliases: ['کربلا', 'karbala'],
  },
  {
    id: 'quetta',
    name: 'کویته',
    province: 'پاکستان',
    region: 'south-asia',
    lat: 30.1798,
    lng: 66.975,
    aliases: ['کویته', 'quetta'],
  },
  {
    id: 'karachi',
    name: 'کراچی',
    province: 'پاکستان',
    region: 'south-asia',
    lat: 24.8607,
    lng: 67.0011,
    aliases: ['کراچی', 'karachi'],
  },
  {
    id: 'gwadar',
    name: 'گوادر',
    province: 'پاکستان',
    region: 'south-asia',
    lat: 25.1264,
    lng: 62.3225,
    aliases: ['گوادر', 'gwadar'],
  },
  {
    id: 'turbat-pk',
    name: 'تربت (بلوچستان پاکستان)',
    province: 'پاکستان',
    region: 'south-asia',
    lat: 26.0031,
    lng: 63.0544,
    aliases: ['تربت پاکستان', 'turbat', 'پنجگور', 'panjgur'],
  },
  {
    id: 'kabul',
    name: 'کابل',
    province: 'افغانستان',
    region: 'south-asia',
    lat: 34.5553,
    lng: 69.2075,
    aliases: ['کابل', 'kabul'],
  },
  {
    id: 'herat',
    name: 'هرات',
    province: 'افغانستان',
    region: 'south-asia',
    lat: 34.3529,
    lng: 62.204,
    aliases: ['هرات', 'herat'],
  },
  {
    id: 'istanbul',
    name: 'استانبول',
    province: 'ترکیه',
    region: 'europe',
    lat: 41.0082,
    lng: 28.9784,
    aliases: ['استانبول', 'اسلامبول', 'istanbul', 'ترکیه'],
  },
  {
    id: 'ankara',
    name: 'آنکارا',
    province: 'ترکیه',
    region: 'europe',
    lat: 39.9334,
    lng: 32.8597,
    aliases: ['آنکارا', 'انکارا', 'ankara'],
  },

  // ==================== Global Diaspora Hubs ====================
  {
    id: 'london',
    name: 'لندن',
    province: 'انگلستان',
    region: 'europe',
    lat: 51.5074,
    lng: -0.1278,
    aliases: ['لندن', 'london', 'انگلستان', 'بریتانیا'],
  },
  {
    id: 'berlin',
    name: 'برلین',
    province: 'آلمان',
    region: 'europe',
    lat: 52.52,
    lng: 13.405,
    aliases: ['برلین', 'berlin', 'آلمان', 'المان'],
  },
  {
    id: 'frankfurt',
    name: 'فرانکفورت',
    province: 'آلمان',
    region: 'europe',
    lat: 50.1109,
    lng: 8.6821,
    aliases: ['فرانکفورت', 'frankfurt'],
  },
  {
    id: 'paris',
    name: 'پاریس',
    province: 'فرانسه',
    region: 'europe',
    lat: 48.8566,
    lng: 2.3522,
    aliases: ['پاریس', 'paris', 'فرانسه'],
  },
  {
    id: 'amsterdam',
    name: 'آمستردام',
    province: 'هلند',
    region: 'europe',
    lat: 52.3676,
    lng: 4.9041,
    aliases: ['آمستردام', 'امستردام', 'amsterdam', 'هلند'],
  },
  {
    id: 'stockholm',
    name: 'استکهلم',
    province: 'سوئد',
    region: 'europe',
    lat: 59.3293,
    lng: 18.0686,
    aliases: ['استکهلم', 'stockholm', 'سوئد'],
  },
  {
    id: 'vienna',
    name: 'وین',
    province: 'اتریش',
    region: 'europe',
    lat: 48.2082,
    lng: 16.3738,
    aliases: ['وین', 'vienna', 'اتریش'],
  },
  {
    id: 'toronto',
    name: 'تورنتو',
    province: 'کانادا',
    region: 'americas',
    lat: 43.6532,
    lng: -79.3832,
    aliases: ['تورنتو', 'toronto', 'کانادا'],
  },
  {
    id: 'vancouver',
    name: 'ونکوور',
    province: 'کانادا',
    region: 'americas',
    lat: 49.2827,
    lng: -123.1207,
    aliases: ['ونکوور', 'vancouver'],
  },
  {
    id: 'los-angeles',
    name: 'لس‌آنجلس',
    province: 'آمریکا',
    region: 'americas',
    lat: 34.0522,
    lng: -118.2437,
    aliases: ['لس آنجلس', 'لس‌آنجلس', 'لوس آنجلس', 'los angeles', 'la'],
  },
  {
    id: 'new-york',
    name: 'نیویورک',
    province: 'آمریکا',
    region: 'americas',
    lat: 40.7128,
    lng: -74.006,
    aliases: ['نیویورک', 'نیو یورک', 'new york'],
  },
  {
    id: 'sydney',
    name: 'سیدنی',
    province: 'استرالیا',
    region: 'oceania',
    lat: -33.8688,
    lng: 151.2093,
    aliases: ['سیدنی', 'sydney', 'استرالیا'],
  },
  {
    id: 'melbourne',
    name: 'ملبورن',
    province: 'استرالیا',
    region: 'oceania',
    lat: -37.8136,
    lng: 144.9631,
    aliases: ['ملبورن', 'melbourne'],
  },
];

const PLACE_PREFIX_REGEX =
  /^(?:شهرستان|شهر|روستای|روستا|دهستان|بخش|استان|کشور|بندر|جزیره|جزیره‌ی)\s+/u;

/**
 * Normalizes a Persian/Arabic/Latin place string for gazetteer resolution.
 * Strips common administrative prefixes ("شهر", "شهرستان", "روستای", ...)
 * while preserving the core place name.
 */
export function normalizePlaceName(raw: string | undefined | null): string {
  const base = normalizePersianText(raw);
  if (!base) return '';
  let cleaned = base;
  // Strip repeated leading administrative prefixes (e.g. "بخش شهر هیدوچ")
  for (let i = 0; i < 3; i += 1) {
    const next = cleaned.replace(PLACE_PREFIX_REGEX, '').trim();
    if (next === cleaned) break;
    cleaned = next;
  }
  return cleaned;
}

interface AliasEntry {
  normalized: string;
  place: GazetteerPlace;
}

// Build fast lookup tables once at module init
const EXACT_ALIAS_MAP = new Map<string, GazetteerPlace>();
const SORTED_ALIASES: AliasEntry[] = [];

for (const place of GAZETTEER) {
  const allNames = new Set<string>([place.name, ...place.aliases]);
  for (const rawAlias of allNames) {
    const norm = normalizePersianText(rawAlias);
    if (!norm) continue;
    if (!EXACT_ALIAS_MAP.has(norm)) {
      EXACT_ALIAS_MAP.set(norm, place);
    }
    SORTED_ALIASES.push({ normalized: norm, place });
  }
}

// Longest aliases first so e.g. "کرمانشاه" matches before "کرمان", "سیب و سوران" before "سوران"
SORTED_ALIASES.sort((a, b) => b.normalized.length - a.normalized.length);

function matchesWholeToken(haystack: string, needle: string): boolean {
  if (haystack === needle) return true;
  const idx = haystack.indexOf(needle);
  if (idx === -1) return false;
  const before = idx === 0 ? ' ' : haystack[idx - 1];
  const after = idx + needle.length === haystack.length ? ' ' : haystack[idx + needle.length];
  return before === ' ' && after === ' ';
}

/**
 * Resolves a free-text Persian/English place name (e.g. "شهر هیدوچ، سیستان و بلوچستان"
 * or "تهران - ایران") to a GazetteerPlace with accurate coordinates, or null if unknown.
 */
export function resolvePlace(raw: string | undefined | null): GazetteerPlace | null {
  if (!raw || !raw.trim()) return null;

  // 1. Direct normalized match (raw & prefix-stripped)
  const fullBase = normalizePersianText(raw);
  if (!fullBase) return null;
  const directBase = EXACT_ALIAS_MAP.get(fullBase);
  if (directBase) return directBase;

  const fullCleaned = normalizePlaceName(raw);
  const directCleaned = EXACT_ALIAS_MAP.get(fullCleaned);
  if (directCleaned) return directCleaned;

  // 2. Segment-by-segment resolution (most specific part is typically first: "شهر هیدوچ، سیستان و بلوچستان")
  // Try exact match AND whole-token match on each segment before moving to later segments (province/country)
  const segments = raw
    .split(/[،,–—/|()-]+/u)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    const segBase = normalizePersianText(seg);
    if (segBase && EXACT_ALIAS_MAP.has(segBase)) {
      return EXACT_ALIAS_MAP.get(segBase)!;
    }
    const segClean = normalizePlaceName(seg);
    if (segClean && EXACT_ALIAS_MAP.has(segClean)) {
      return EXACT_ALIAS_MAP.get(segClean)!;
    }
    if (segClean) {
      for (const entry of SORTED_ALIASES) {
        if (entry.normalized.length < 2) continue;
        if (matchesWholeToken(segClean, entry.normalized)) {
          return entry.place;
        }
      }
    }
  }

  for (const entry of SORTED_ALIASES) {
    if (entry.normalized.length < 2) continue;
    if (matchesWholeToken(fullCleaned, entry.normalized)) {
      return entry.place;
    }
  }

  return null;
}

/**
 * Computes cycle-safe topological 1-based generation depth for each person.
 */
function computePersonGenerations(people: Person[]): Map<string, number> {
  const peopleMap = new Map<string, Person>();
  for (const p of people) peopleMap.set(p.id, p);

  const memo = new Map<string, number>();

  const getDepth = (id: string, visiting: Set<string>): number => {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 1;

    const person = peopleMap.get(id);
    if (!person) return 1;

    visiting.add(id);
    let maxParentDepth = 0;
    for (const pid of person.parentIds) {
      if (pid === id || !peopleMap.has(pid) || visiting.has(pid)) continue;
      const d = getDepth(pid, visiting);
      if (d > maxParentDepth) maxParentDepth = d;
    }
    visiting.delete(id);

    const depth = maxParentDepth + 1;
    memo.set(id, depth);
    return depth;
  };

  for (const p of people) {
    getDepth(p.id, new Set());
  }

  return memo;
}

/**
 * Builds the complete offline geographic migration dataset for a family tree:
 * - City nodes with birth/residence/death counts and generations
 * - Personal (birth -> residence) and inter-generational (parent -> child) migration flows
 * - Unmapped custom places preserved so no location is ever silently dropped
 * - Summary KPIs and available filter facets (generations, clans)
 */
export function buildFamilyGeoMigration(
  people: Person[],
  options: GeoMigrationFilterOptions = {}
): FamilyGeoMigrationResult {
  const genMap = computePersonGenerations(people);
  const peopleById = new Map<string, Person>();
  for (const p of people) peopleById.set(p.id, p);

  // Collect available generations and clans from full dataset
  const genSet = new Set<number>();
  const clanDisplayMap = new Map<string, string>();
  for (const p of people) {
    const g = genMap.get(p.id) ?? 1;
    genSet.add(g);
    const c = p.clan?.trim();
    if (c) {
      const ck = normalizePersianText(c);
      if (ck && !clanDisplayMap.has(ck)) {
        clanDisplayMap.set(ck, c);
      }
    }
  }
  const availableGenerations = [...genSet].sort((a, b) => a - b);
  const availableClans = [...clanDisplayMap.values()].sort(persianCompare);

  // Apply generation & clan filters
  const targetGen = options.generation ?? 'all';
  const targetClanKey =
    options.clan && options.clan !== 'all' ? normalizePersianText(options.clan) : null;

  const filteredPeople = people.filter((p) => {
    if (targetGen !== 'all' && (genMap.get(p.id) ?? 1) !== targetGen) {
      return false;
    }
    if (targetClanKey) {
      const pClanKey = normalizePersianText(p.clan);
      if (pClanKey !== targetClanKey) return false;
    }
    return true;
  });

  // Accumulators
  interface CityAcc {
    place: GazetteerPlace;
    bornPeople: Map<string, Person>;
    residencePeople: Map<string, Person>;
    deathPeople: Map<string, Person>;
    allPeople: Map<string, Person>;
    generations: Set<number>;
  }
  const cityAccMap = new Map<string, CityAcc>();

  interface UnmappedAcc {
    name: string;
    people: Map<string, Person>;
    birth: number;
    residence: number;
    death: number;
  }
  const unmappedMap = new Map<string, UnmappedAcc>();

  const mappedPeopleIds = new Set<string>();

  const ensureCity = (place: GazetteerPlace): CityAcc => {
    let acc = cityAccMap.get(place.id);
    if (!acc) {
      acc = {
        place,
        bornPeople: new Map(),
        residencePeople: new Map(),
        deathPeople: new Map(),
        allPeople: new Map(),
        generations: new Set(),
      };
      cityAccMap.set(place.id, acc);
    }
    return acc;
  };

  const recordUnmapped = (
    raw: string,
    person: Person,
    role: 'birth' | 'residence' | 'death'
  ) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = normalizePersianText(trimmed);
    if (!key) return;
    let acc = unmappedMap.get(key);
    if (!acc) {
      acc = { name: trimmed, people: new Map(), birth: 0, residence: 0, death: 0 };
      unmappedMap.set(key, acc);
    }
    acc.people.set(person.id, person);
    acc[role] += 1;
  };

  // Resolve places for all people (needed for parent anchor lookup too)
  const resolvedBirth = new Map<string, GazetteerPlace | null>();
  const resolvedResidence = new Map<string, GazetteerPlace | null>();

  for (const p of people) {
    resolvedBirth.set(p.id, resolvePlace(p.birthPlace));
    resolvedResidence.set(p.id, resolvePlace(p.residence));
  }

  for (const p of filteredPeople) {
    const gen = genMap.get(p.id) ?? 1;

    if (p.birthPlace?.trim()) {
      const place = resolvedBirth.get(p.id) ?? null;
      if (place) {
        const acc = ensureCity(place);
        acc.bornPeople.set(p.id, p);
        acc.allPeople.set(p.id, p);
        acc.generations.add(gen);
        mappedPeopleIds.add(p.id);
      } else {
        recordUnmapped(p.birthPlace, p, 'birth');
      }
    }

    if (p.residence?.trim()) {
      const place = resolvedResidence.get(p.id) ?? null;
      if (place) {
        const acc = ensureCity(place);
        acc.residencePeople.set(p.id, p);
        acc.allPeople.set(p.id, p);
        acc.generations.add(gen);
        mappedPeopleIds.add(p.id);
      } else {
        recordUnmapped(p.residence, p, 'residence');
      }
    }

    if (p.deathPlace?.trim()) {
      const place = resolvePlace(p.deathPlace);
      if (place) {
        const acc = ensureCity(place);
        acc.deathPeople.set(p.id, p);
        acc.allPeople.set(p.id, p);
        acc.generations.add(gen);
        mappedPeopleIds.add(p.id);
      } else {
        recordUnmapped(p.deathPlace, p, 'death');
      }
    }
  }

  // Migration flows
  interface FlowAcc {
    from: GazetteerPlace;
    to: GazetteerPlace;
    type: MigrationFlowType;
    people: Map<string, Person>;
  }
  const flowAccMap = new Map<string, FlowAcc>();

  const addFlow = (
    from: GazetteerPlace,
    to: GazetteerPlace,
    type: MigrationFlowType,
    person: Person
  ) => {
    if (from.id === to.id) return;
    const key = `${from.id}::${to.id}::${type}`;
    let acc = flowAccMap.get(key);
    if (!acc) {
      acc = { from, to, type, people: new Map() };
      flowAccMap.set(key, acc);
    }
    acc.people.set(person.id, person);
  };

  for (const p of filteredPeople) {
    const birth = resolvedBirth.get(p.id) ?? null;
    const res = resolvedResidence.get(p.id) ?? null;

    // 1. Personal migration: birthPlace -> residence
    if (birth && res && birth.id !== res.id) {
      addFlow(birth, res, 'personal', p);
    }

    // 2. Inter-generational migration: parent anchor -> child anchor
    const childAnchor = birth ?? res;
    if (childAnchor && p.parentIds.length > 0) {
      for (const pid of p.parentIds) {
        const parent = peopleById.get(pid);
        if (!parent) continue;
        const parentAnchor =
          resolvedBirth.get(parent.id) ?? resolvedResidence.get(parent.id) ?? null;
        if (parentAnchor && parentAnchor.id !== childAnchor.id) {
          addFlow(parentAnchor, childAnchor, 'generational', p);
          // Ensure parent's origin city also appears as a node on the map if filtered
          if (!cityAccMap.has(parentAnchor.id)) {
            ensureCity(parentAnchor);
          }
        }
      }
    }
  }

  // Materialize city nodes
  const cityNodes: GeoCityNode[] = [...cityAccMap.values()]
    .map((acc) => {
      const sortPeople = (m: Map<string, Person>) =>
        [...m.values()].sort((a, b) => persianCompare(a.fullName, b.fullName));
      return {
        id: acc.place.id,
        name: acc.place.name,
        province: acc.place.province,
        region: acc.place.region,
        lat: acc.place.lat,
        lng: acc.place.lng,
        bornCount: acc.bornPeople.size,
        residenceCount: acc.residencePeople.size,
        deathCount: acc.deathPeople.size,
        totalPeople: acc.allPeople.size,
        people: sortPeople(acc.allPeople),
        bornPeople: sortPeople(acc.bornPeople),
        residencePeople: sortPeople(acc.residencePeople),
        deathPeople: sortPeople(acc.deathPeople),
        generations: [...acc.generations].sort((a, b) => a - b),
      };
    })
    .sort((a, b) =>
      b.totalPeople !== a.totalPeople
        ? b.totalPeople - a.totalPeople
        : persianCompare(a.name, b.name)
    );

  // Materialize migration flows
  const migrationFlows: GeoMigrationFlow[] = [...flowAccMap.values()]
    .map((acc) => ({
      id: `${acc.from.id}->${acc.to.id}:${acc.type}`,
      fromId: acc.from.id,
      fromName: acc.from.name,
      fromLat: acc.from.lat,
      fromLng: acc.from.lng,
      toId: acc.to.id,
      toName: acc.to.name,
      toLat: acc.to.lat,
      toLng: acc.to.lng,
      type: acc.type,
      count: acc.people.size,
      people: [...acc.people.values()].sort((a, b) =>
        persianCompare(a.fullName, b.fullName)
      ),
    }))
    .sort((a, b) =>
      b.count !== a.count ? b.count - a.count : persianCompare(a.fromName, b.fromName)
    );

  // Materialize unmapped places
  const unmappedPlaces: UnmappedPlace[] = [...unmappedMap.values()]
    .map((acc) => ({
      name: acc.name,
      count: acc.people.size,
      people: [...acc.people.values()].sort((a, b) =>
        persianCompare(a.fullName, b.fullName)
      ),
      roles: {
        birth: acc.birth,
        residence: acc.residence,
        death: acc.death,
      },
    }))
    .sort((a, b) =>
      b.count !== a.count ? b.count - a.count : persianCompare(a.name, b.name)
    );

  // Summary highlights
  const topOriginNode =
    [...cityNodes]
      .filter((n) => n.bornCount > 0)
      .sort((a, b) =>
        b.bornCount !== a.bornCount ? b.bornCount - a.bornCount : persianCompare(a.name, b.name)
      )[0] ?? null;

  const topResidenceNode =
    [...cityNodes]
      .filter((n) => n.residenceCount > 0)
      .sort((a, b) =>
        b.residenceCount !== a.residenceCount
          ? b.residenceCount - a.residenceCount
          : persianCompare(a.name, b.name)
      )[0] ?? null;

  const totalMigrationsCount = migrationFlows.reduce((sum, f) => sum + f.count, 0);
  const hasDiasporaCities = cityNodes.some((n) => n.region !== 'iran');

  const personGenerations: Record<string, number> = {};
  for (const [id, gen] of genMap.entries()) {
    personGenerations[id] = gen;
  }

  return {
    cityNodes,
    migrationFlows,
    unmappedPlaces,
    stats: {
      totalPeople: filteredPeople.length,
      totalMappedPeople: mappedPeopleIds.size,
      uniqueCitiesCount: cityNodes.filter((n) => n.totalPeople > 0).length,
      migrationFlowsCount: migrationFlows.length,
      totalMigrationsCount,
      topOriginCity: topOriginNode
        ? { id: topOriginNode.id, name: topOriginNode.name, count: topOriginNode.bornCount }
        : null,
      topResidenceCity: topResidenceNode
        ? {
            id: topResidenceNode.id,
            name: topResidenceNode.name,
            count: topResidenceNode.residenceCount,
          }
        : null,
      hasDiasporaCities,
    },
    availableGenerations,
    availableClans,
    personGenerations,
  };
}
