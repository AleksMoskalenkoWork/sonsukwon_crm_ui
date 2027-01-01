export type BeltRank =
  | '10_gup'
  | '9_gup'
  | '8_gup'
  | '7_gup'
  | '6_gup'
  | '5_gup'
  | '4_gup'
  | '3_gup'
  | '2_gup'
  | '1_gup'
  | '1_dan'
  | '2_dan'
  | '3_dan'
  | '4_dan'
  | '5_dan'
  | '6_dan';

export interface BeltDefinition {
  readonly rank: BeltRank;
  readonly label: string;
  readonly shortLabel: string;
  readonly colorName: string;
  readonly order: number;
  readonly primaryColor: string;
  readonly stripeColor: string | null;
  readonly textColor: string;
  readonly borderColor: string;
  readonly danStripes: number;
  readonly isDan: boolean;
}

export const BELT_DEFINITIONS: readonly BeltDefinition[] = [
  {
    rank: '10_gup',
    label: '10 куп',
    shortLabel: '10 куп',
    colorName: 'Білий',
    order: 1,
    primaryColor: '#FFFFFF',
    stripeColor: null,
    textColor: '#1E293B',
    borderColor: '#94A3B8',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '9_gup',
    label: '9 куп',
    shortLabel: '9 куп',
    colorName: 'Білий з жовтою смужкою',
    order: 2,
    primaryColor: '#FFFFFF',
    stripeColor: '#EAB308',
    textColor: '#1E293B',
    borderColor: '#94A3B8',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '8_gup',
    label: '8 куп',
    shortLabel: '8 куп',
    colorName: 'Жовтий',
    order: 3,
    primaryColor: '#FACC15',
    stripeColor: null,
    textColor: '#1E293B',
    borderColor: '#CA8A04',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '7_gup',
    label: '7 куп',
    shortLabel: '7 куп',
    colorName: 'Жовтий із зеленою смужкою',
    order: 4,
    primaryColor: '#FACC15',
    stripeColor: '#16A34A',
    textColor: '#1E293B',
    borderColor: '#CA8A04',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '6_gup',
    label: '6 куп',
    shortLabel: '6 куп',
    colorName: 'Зелений',
    order: 5,
    primaryColor: '#16A34A',
    stripeColor: null,
    textColor: '#FFFFFF',
    borderColor: '#15803D',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '5_gup',
    label: '5 куп',
    shortLabel: '5 куп',
    colorName: 'Зелений із синьою смужкою',
    order: 6,
    primaryColor: '#16A34A',
    stripeColor: '#2563EB',
    textColor: '#FFFFFF',
    borderColor: '#15803D',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '4_gup',
    label: '4 куп',
    shortLabel: '4 куп',
    colorName: 'Синій',
    order: 7,
    primaryColor: '#2563EB',
    stripeColor: null,
    textColor: '#FFFFFF',
    borderColor: '#1D4ED8',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '3_gup',
    label: '3 куп',
    shortLabel: '3 куп',
    colorName: 'Синій із червоною смужкою',
    order: 8,
    primaryColor: '#2563EB',
    stripeColor: '#DC2626',
    textColor: '#FFFFFF',
    borderColor: '#1D4ED8',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '2_gup',
    label: '2 куп',
    shortLabel: '2 куп',
    colorName: 'Червоний',
    order: 9,
    primaryColor: '#DC2626',
    stripeColor: null,
    textColor: '#FFFFFF',
    borderColor: '#B91C1C',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '1_gup',
    label: '1 куп',
    shortLabel: '1 куп',
    colorName: 'Червоний із чорною смужкою',
    order: 10,
    primaryColor: '#DC2626',
    stripeColor: '#111827',
    textColor: '#FFFFFF',
    borderColor: '#B91C1C',
    danStripes: 0,
    isDan: false,
  },
  {
    rank: '1_dan',
    label: '1 Дан',
    shortLabel: 'I Дан',
    colorName: 'Чорний',
    order: 11,
    primaryColor: '#111827',
    stripeColor: null,
    textColor: '#FDE047',
    borderColor: '#020617',
    danStripes: 1,
    isDan: true,
  },
  {
    rank: '2_dan',
    label: '2 Дан',
    shortLabel: 'II Дан',
    colorName: 'Чорний',
    order: 12,
    primaryColor: '#111827',
    stripeColor: null,
    textColor: '#FDE047',
    borderColor: '#020617',
    danStripes: 2,
    isDan: true,
  },
  {
    rank: '3_dan',
    label: '3 Дан',
    shortLabel: 'III Дан',
    colorName: 'Чорний',
    order: 13,
    primaryColor: '#111827',
    stripeColor: null,
    textColor: '#FDE047',
    borderColor: '#020617',
    danStripes: 3,
    isDan: true,
  },
  {
    rank: '4_dan',
    label: '4 Дан',
    shortLabel: 'IV Дан',
    colorName: 'Чорний',
    order: 14,
    primaryColor: '#111827',
    stripeColor: null,
    textColor: '#FDE047',
    borderColor: '#020617',
    danStripes: 4,
    isDan: true,
  },
  {
    rank: '5_dan',
    label: '5 Дан',
    shortLabel: 'V Дан',
    colorName: 'Чорний',
    order: 15,
    primaryColor: '#111827',
    stripeColor: null,
    textColor: '#FDE047',
    borderColor: '#020617',
    danStripes: 5,
    isDan: true,
  },
  {
    rank: '6_dan',
    label: '6 Дан',
    shortLabel: 'VI Дан',
    colorName: 'Чорний',
    order: 16,
    primaryColor: '#111827',
    stripeColor: null,
    textColor: '#FDE047',
    borderColor: '#020617',
    danStripes: 6,
    isDan: true,
  },
];

const BELT_RANK_SET: ReadonlySet<string> = new Set(BELT_DEFINITIONS.map((belt) => belt.rank));

const BELT_MAP: ReadonlyMap<BeltRank, BeltDefinition> = new Map(
  BELT_DEFINITIONS.map((belt) => [belt.rank, belt]),
);

export function isBeltRank(value: unknown): value is BeltRank {
  return typeof value === 'string' && BELT_RANK_SET.has(value);
}

export function getBeltDefinition(rank: BeltRank): BeltDefinition {
  return BELT_MAP.get(rank) ?? BELT_DEFINITIONS[0];
}

export function getNextBeltRank(rank: BeltRank): BeltRank | null {
  const index = BELT_DEFINITIONS.findIndex((belt) => belt.rank === rank);
  if (index === -1 || index >= BELT_DEFINITIONS.length - 1) {
    return null;
  }
  return BELT_DEFINITIONS[index + 1].rank;
}

export function getBeltDisplayText(rank: BeltRank): string {
  const belt = getBeltDefinition(rank);
  return `${belt.label} · ${belt.colorName}`;
}
