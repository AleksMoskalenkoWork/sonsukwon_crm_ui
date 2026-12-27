import { describe, expect, it } from 'vitest';

import { createSeedData } from '../data/seed-data';
import {
  calculateCompetitionPoints,
  computeAthleteRatings,
  computeCoachRatings,
  computeSeasonBestRatings,
} from './scoring.util';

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
    const seed = createSeedData();
    const ratings = computeAthleteRatings(
      seed.athletes,
      seed.coaches,
      seed.competitions,
      seed.results,
      seed.seasonApprovals,
      '2026–2027',
    );
    const artem = ratings.find((row) => row.athlete.id === 'ath-1');
    expect(artem).toBeDefined();
    // comp-1: 1st (>=2)=3 + 2nd=2; comp-2: 1st (>=2)=3 + 3rd=1 => 9 points, 2 competitions, 4 entries
    expect(artem?.totalPoints).toBe(9);
    expect(artem?.competitionsCount).toBe(2);
    expect(artem?.entriesCount).toBe(4);
    expect(artem?.firstPlaceMulti).toBe(2);
    expect(artem?.firstPlaceSolo).toBe(0);

    const sofia = ratings.find((row) => row.athlete.id === 'ath-2');
    expect(sofia).toBeDefined();
    // comp-1: 1st (>=2)=3 + 1st (solo)=1.5; comp-2: 2nd=2 => 6.5 points
    expect(sofia?.totalPoints).toBe(6.5);
    expect(sofia?.firstPlaceSolo).toBe(1);
  });

  it('excludes unapproved athletes from season best ranking', () => {
    const seed = createSeedData();
    // ath-9 has points in 2026-2027 but is NOT approved in seed data
    const seasonBest = computeSeasonBestRatings(
      seed.athletes,
      seed.coaches,
      seed.competitions,
      seed.results,
      seed.seasonApprovals,
      '2026–2027',
    );
    expect(seasonBest.some((row) => row.athlete.id === 'ath-1')).toBe(true);
    expect(seasonBest.some((row) => row.athlete.id === 'ath-9')).toBe(false);
  });

  it('computes coach rating as sum of their athletes tournament points', () => {
    const seed = createSeedData();
    const coachRatings = computeCoachRatings(
      seed.coaches,
      seed.athletes,
      seed.competitions,
      seed.results,
      '2026–2027',
    );
    expect(coachRatings.length).toBe(3);
    // coach-1 athletes: ath-1 (9) + ath-2 (6.5) + ath-3 (1 + 0.5) + ath-4 (1) = 18
    const coach1 = coachRatings.find((row) => row.coach.id === 'coach-1');
    expect(coach1?.totalPoints).toBe(18);
  });
});
