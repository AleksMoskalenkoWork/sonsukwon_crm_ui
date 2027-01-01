import { describe, expect, it } from 'vitest';

import {
  Athlete,
  Coach,
  Competition,
  CompetitionResult,
  SeasonRatingApproval,
} from '../models/crm.models';
import {
  ALL_SEASONS,
  calculateCompetitionPoints,
  compareByCompetitionsCount,
  computeAthleteRatings,
  computeCoachRatings,
  computeSeasonBestRatings,
} from './scoring.util';

const coaches: readonly Coach[] = [
  {
    id: 'coach-1',
    fullName: 'Тренер 1',
    beltRank: '4_dan',
    experienceYears: 12,
    specialization: 'Спаринг',
    bio: '',
    phone: '',
    gymLocation: 'Зал 1',
    active: true,
  },
];

const athletes: readonly Athlete[] = [
  {
    id: 'ath-1',
    fullName: 'Спортсмен 1',
    birthDate: '2011-04-15',
    weightKg: 54,
    beltRank: '1_dan',
    coachId: 'coach-1',
    active: true,
    phone: '',
    notes: '',
  },
  {
    id: 'ath-2',
    fullName: 'Спортсмен 2',
    birthDate: '2012-09-02',
    weightKg: 46,
    beltRank: '1_gup',
    coachId: 'coach-1',
    active: true,
    phone: '',
    notes: '',
  },
];

const competitions: readonly Competition[] = [
  {
    id: 'comp-1',
    name: 'Турнір 1',
    season: '2026–2027',
    startDate: '2026-10-17',
    endDate: '2026-10-18',
    location: 'Київ',
    level: 'regional',
    registrationDeadline: '2026-10-10',
    status: 'completed',
    description: '',
  },
  {
    id: 'comp-2',
    name: 'Турнір 2',
    season: '2026–2027',
    startDate: '2026-11-20',
    endDate: '2026-11-22',
    location: 'Львів',
    level: 'national',
    registrationDeadline: '2026-11-10',
    status: 'completed',
    description: '',
  },
];

const results: readonly CompetitionResult[] = [
  {
    id: 'r1',
    competitionId: 'comp-1',
    athleteId: 'ath-1',
    discipline: 'sparring',
    placement: 1,
    categoryAthletesCount: 8,
    categoryLabel: '',
  },
  {
    id: 'r2',
    competitionId: 'comp-1',
    athleteId: 'ath-1',
    discipline: 'tul',
    placement: 2,
    categoryAthletesCount: 6,
    categoryLabel: '',
  },
  {
    id: 'r3',
    competitionId: 'comp-2',
    athleteId: 'ath-1',
    discipline: 'sparring',
    placement: 1,
    categoryAthletesCount: 12,
    categoryLabel: '',
  },
  {
    id: 'r4',
    competitionId: 'comp-2',
    athleteId: 'ath-1',
    discipline: 'special_technique',
    placement: 3,
    categoryAthletesCount: 8,
    categoryLabel: '',
  },
  {
    id: 'r5',
    competitionId: 'comp-1',
    athleteId: 'ath-2',
    discipline: 'sparring',
    placement: 1,
    categoryAthletesCount: 1,
    categoryLabel: '',
  },
];

const approvals: readonly SeasonRatingApproval[] = [
  {
    season: '2026–2027',
    athleteId: 'ath-1',
    approved: true,
    approvedAt: '2026-12-01T10:00:00.000Z',
    approvedBy: 'Сергій Герасименко',
  },
];

describe('scoring.util', () => {
  it('calculates points for all 5 Taekwondo ITF scoring rules', () => {
    expect(calculateCompetitionPoints(1, 2)).toBe(3);
    expect(calculateCompetitionPoints(1, 8)).toBe(3);
    expect(calculateCompetitionPoints(1, 1)).toBe(1.5);
    expect(calculateCompetitionPoints(2, 5)).toBe(2);
    expect(calculateCompetitionPoints(3, 4)).toBe(1);
    expect(calculateCompetitionPoints('none', 10)).toBe(0.5);
  });

  it('computes distinct competitions count vs total entries', () => {
    const ratings = computeAthleteRatings(
      athletes,
      coaches,
      competitions,
      results,
      approvals,
      '2026–2027',
    );
    const first = ratings.find((row) => row.athlete.id === 'ath-1');
    expect(first?.totalPoints).toBe(9);
    expect(first?.competitionsCount).toBe(2);
    expect(first?.entriesCount).toBe(4);
    expect(first?.firstPlaceMulti).toBe(2);

    const second = ratings.find((row) => row.athlete.id === 'ath-2');
    expect(second?.totalPoints).toBe(1.5);
    expect(second?.firstPlaceSolo).toBe(1);
  });

  it('excludes unapproved athletes from season best ranking', () => {
    const seasonBest = computeSeasonBestRatings(
      athletes,
      coaches,
      competitions,
      results,
      approvals,
      '2026–2027',
    );
    expect(seasonBest.some((row) => row.athlete.id === 'ath-1')).toBe(true);
    expect(seasonBest.some((row) => row.athlete.id === 'ath-2')).toBe(false);
  });

  it('computes coach rating as sum of their athletes tournament points', () => {
    const coachRatings = computeCoachRatings(coaches, athletes, competitions, results, '2026–2027');
    expect(coachRatings.length).toBe(1);
    expect(coachRatings[0]?.totalPoints).toBe(10.5);
  });

  it('handles boundary category count and empty results', () => {
    expect(calculateCompetitionPoints(1, 0)).toBe(1.5);
    const emptyRatings = computeAthleteRatings(
      athletes,
      coaches,
      competitions,
      [],
      approvals,
      '2026–2027',
    );
    expect(emptyRatings.every((row) => row.totalPoints === 0 && row.entriesCount === 0)).toBe(true);
  });

  it('aggregates across ALL_SEASONS including multiple seasons', () => {
    const multiCompetitions: readonly Competition[] = [
      ...competitions,
      {
        id: 'comp-prev',
        name: 'Турнір минулого сезону',
        season: '2025–2026',
        startDate: '2026-04-10',
        endDate: '2026-04-10',
        location: 'Одеса',
        level: 'regional',
        registrationDeadline: '2026-04-01',
        status: 'completed',
        description: '',
      },
    ];
    const multiResults: readonly CompetitionResult[] = [
      ...results,
      {
        id: 'r6',
        competitionId: 'comp-prev',
        athleteId: 'ath-2',
        discipline: 'tul',
        placement: 1,
        categoryAthletesCount: 5,
        categoryLabel: '',
      },
    ];

    const ratings = computeAthleteRatings(
      athletes,
      coaches,
      multiCompetitions,
      multiResults,
      approvals,
      ALL_SEASONS,
    );
    const second = ratings.find((row) => row.athlete.id === 'ath-2');
    expect(second?.competitionsCount).toBe(2);
    expect(second?.totalPoints).toBe(4.5);
  });

  it('orders by distinct competitions count, then totalPoints, then entriesCount', () => {
    const extraComp: Competition = {
      id: 'comp-3',
      name: 'Турнір 3',
      season: '2026–2027',
      startDate: '2026-12-01',
      endDate: '2026-12-01',
      location: 'Київ',
      level: 'club',
      registrationDeadline: '2026-11-25',
      status: 'completed',
      description: '',
    };
    const tieAthletes: readonly Athlete[] = [
      ...athletes,
      {
        id: 'ath-3',
        fullName: 'Спортсмен 3',
        birthDate: '2013-01-01',
        weightKg: 40,
        beltRank: '5_gup',
        coachId: 'coach-1',
        active: true,
        phone: '',
        notes: '',
      },
    ];
    const tieResults: readonly CompetitionResult[] = [
      {
        id: 't1',
        competitionId: 'comp-1',
        athleteId: 'ath-1',
        discipline: 'sparring',
        placement: 1,
        categoryAthletesCount: 4,
        categoryLabel: '',
      },
      {
        id: 't2',
        competitionId: 'comp-2',
        athleteId: 'ath-1',
        discipline: 'sparring',
        placement: 2,
        categoryAthletesCount: 4,
        categoryLabel: '',
      },
      {
        id: 't3',
        competitionId: 'comp-1',
        athleteId: 'ath-2',
        discipline: 'sparring',
        placement: 1,
        categoryAthletesCount: 4,
        categoryLabel: '',
      },
      {
        id: 't4',
        competitionId: 'comp-2',
        athleteId: 'ath-2',
        discipline: 'sparring',
        placement: 2,
        categoryAthletesCount: 4,
        categoryLabel: '',
      },
      {
        id: 't5',
        competitionId: 'comp-2',
        athleteId: 'ath-2',
        discipline: 'tul',
        placement: 'none',
        categoryAthletesCount: 4,
        categoryLabel: '',
      },
      {
        id: 't6',
        competitionId: 'comp-1',
        athleteId: 'ath-3',
        discipline: 'tul',
        placement: 'none',
        categoryAthletesCount: 4,
        categoryLabel: '',
      },
      {
        id: 't7',
        competitionId: 'comp-2',
        athleteId: 'ath-3',
        discipline: 'tul',
        placement: 'none',
        categoryAthletesCount: 4,
        categoryLabel: '',
      },
      {
        id: 't8',
        competitionId: 'comp-3',
        athleteId: 'ath-3',
        discipline: 'tul',
        placement: 'none',
        categoryAthletesCount: 4,
        categoryLabel: '',
      },
    ];

    const ratings = computeAthleteRatings(
      tieAthletes,
      coaches,
      [...competitions, extraComp],
      tieResults,
      approvals,
      '2026–2027',
    );
    const sorted = [...ratings].sort(compareByCompetitionsCount);
    expect(sorted.map((r) => r.athlete.id)).toEqual(['ath-3', 'ath-2', 'ath-1']);
  });
});
