import {
  ApplicationStatus,
  Athlete,
  AthleteRatingRow,
  AttestationOutcome,
  AttestationStatus,
  Coach,
  CoachRatingRow,
  Competition,
  CompetitionDiscipline,
  CompetitionLevel,
  CompetitionPlacement,
  CompetitionResult,
  CompetitionStatus,
  SeasonRatingApproval,
} from '../models/crm.models';

export const ALL_SEASONS = 'all';

export function calculateCompetitionPoints(
  placement: CompetitionPlacement,
  categoryAthletesCount: number,
): number {
  if (placement === 1) {
    return categoryAthletesCount >= 2 ? 3 : 1.5;
  }
  if (placement === 2) {
    return 2;
  }
  if (placement === 3) {
    return 1;
  }
  return 0.5;
}

export function formatPoints(points: number): string {
  return Number.isInteger(points) ? String(points) : points.toFixed(1).replace('.', ',');
}

export function computeAthleteRatings(
  athletes: readonly Athlete[],
  coaches: readonly Coach[],
  competitions: readonly Competition[],
  results: readonly CompetitionResult[],
  approvals: readonly SeasonRatingApproval[],
  season: string,
): readonly AthleteRatingRow[] {
  const coachNameMap = new Map(coaches.map((coach) => [coach.id, coach.fullName]));
  const matchingCompetitionIds = new Set(
    season === ALL_SEASONS
      ? competitions.map((comp) => comp.id)
      : competitions.filter((comp) => comp.season === season).map((comp) => comp.id),
  );
  const seasonResults = results.filter((res) => matchingCompetitionIds.has(res.competitionId));
  const approvedSet = new Set(
    season === ALL_SEASONS
      ? []
      : approvals
          .filter((item) => item.season === season && item.approved)
          .map((item) => item.athleteId),
  );

  const rows: AthleteRatingRow[] = athletes.map((athlete) => {
    const athleteResults = seasonResults.filter((res) => res.athleteId === athlete.id);
    let totalPoints = 0;
    let firstPlaceMulti = 0;
    let firstPlaceSolo = 0;
    let secondPlace = 0;
    let thirdPlace = 0;
    let noPlace = 0;
    const competitionIds = new Set<string>();

    for (const res of athleteResults) {
      competitionIds.add(res.competitionId);
      totalPoints += calculateCompetitionPoints(res.placement, res.categoryAthletesCount);
      if (res.placement === 1) {
        if (res.categoryAthletesCount >= 2) {
          firstPlaceMulti += 1;
        } else {
          firstPlaceSolo += 1;
        }
      } else if (res.placement === 2) {
        secondPlace += 1;
      } else if (res.placement === 3) {
        thirdPlace += 1;
      } else {
        noPlace += 1;
      }
    }

    return {
      athlete,
      coachName: coachNameMap.get(athlete.coachId) ?? 'Не призначено',
      totalPoints,
      firstPlaceMulti,
      firstPlaceSolo,
      secondPlace,
      thirdPlace,
      noPlace,
      competitionsCount: competitionIds.size,
      entriesCount: athleteResults.length,
      isApprovedForSeason: approvedSet.has(athlete.id),
    };
  });

  return rows.sort(compareByPlacementScore);
}

export function compareByPlacementScore(a: AthleteRatingRow, b: AthleteRatingRow): number {
  if (b.totalPoints !== a.totalPoints) {
    return b.totalPoints - a.totalPoints;
  }
  const aGold = a.firstPlaceMulti + a.firstPlaceSolo;
  const bGold = b.firstPlaceMulti + b.firstPlaceSolo;
  if (bGold !== aGold) {
    return bGold - aGold;
  }
  if (b.secondPlace !== a.secondPlace) {
    return b.secondPlace - a.secondPlace;
  }
  if (b.thirdPlace !== a.thirdPlace) {
    return b.thirdPlace - a.thirdPlace;
  }
  if (b.competitionsCount !== a.competitionsCount) {
    return b.competitionsCount - a.competitionsCount;
  }
  return a.athlete.fullName.localeCompare(b.athlete.fullName, 'uk');
}

export function compareByCompetitionsCount(a: AthleteRatingRow, b: AthleteRatingRow): number {
  if (b.competitionsCount !== a.competitionsCount) {
    return b.competitionsCount - a.competitionsCount;
  }
  if (b.entriesCount !== a.entriesCount) {
    return b.entriesCount - a.entriesCount;
  }
  return compareByPlacementScore(a, b);
}

export function computeSeasonBestRatings(
  athletes: readonly Athlete[],
  coaches: readonly Coach[],
  competitions: readonly Competition[],
  results: readonly CompetitionResult[],
  approvals: readonly SeasonRatingApproval[],
  season: string,
): readonly AthleteRatingRow[] {
  return computeAthleteRatings(athletes, coaches, competitions, results, approvals, season).filter(
    (row) => row.isApprovedForSeason,
  );
}

export function computeCoachRatings(
  coaches: readonly Coach[],
  athletes: readonly Athlete[],
  competitions: readonly Competition[],
  results: readonly CompetitionResult[],
  season: string,
): readonly CoachRatingRow[] {
  const athleteRows = computeAthleteRatings(athletes, coaches, competitions, results, [], season);

  const rows: CoachRatingRow[] = coaches.map((coach) => {
    const coachAthletes = athletes.filter((athlete) => athlete.coachId === coach.id);
    const coachRows = athleteRows.filter((row) => row.athlete.coachId === coach.id);

    let totalPoints = 0;
    let firstPlaceMulti = 0;
    let firstPlaceSolo = 0;
    let secondPlace = 0;
    let thirdPlace = 0;
    let noPlace = 0;
    let totalEntries = 0;

    for (const row of coachRows) {
      totalPoints += row.totalPoints;
      firstPlaceMulti += row.firstPlaceMulti;
      firstPlaceSolo += row.firstPlaceSolo;
      secondPlace += row.secondPlace;
      thirdPlace += row.thirdPlace;
      noPlace += row.noPlace;
      totalEntries += row.entriesCount;
    }

    return {
      coach,
      totalPoints,
      firstPlaceMulti,
      firstPlaceSolo,
      secondPlace,
      thirdPlace,
      noPlace,
      totalEntries,
      activeAthletesCount: coachAthletes.filter((athlete) => athlete.active).length,
      totalAthletesCount: coachAthletes.length,
    };
  });

  return rows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) {
      return b.totalPoints - a.totalPoints;
    }
    const aGold = a.firstPlaceMulti + a.firstPlaceSolo;
    const bGold = b.firstPlaceMulti + b.firstPlaceSolo;
    if (bGold !== aGold) {
      return bGold - aGold;
    }
    if (b.activeAthletesCount !== a.activeAthletesCount) {
      return b.activeAthletesCount - a.activeAthletesCount;
    }
    return a.coach.fullName.localeCompare(b.coach.fullName, 'uk');
  });
}

export function calculateAge(birthDateIso: string, referenceDate: Date = new Date()): number {
  const parts = birthDateIso.split('-');
  if (parts.length !== 3) {
    return 0;
  }
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) {
    return 0;
  }
  let age = referenceDate.getFullYear() - year;
  const monthDiff = referenceDate.getMonth() - month;
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getDate() < day)) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function getDisciplineLabel(discipline: CompetitionDiscipline): string {
  switch (discipline) {
    case 'tul':
      return 'Туль';
    case 'sparring':
      return 'Спаринг';
    case 'special_technique':
      return 'Спецтехніка';
    case 'power_test':
      return 'Силовий тест';
  }
}

export const ALL_DISCIPLINES: readonly {
  readonly value: CompetitionDiscipline;
  readonly label: string;
}[] = [
  { value: 'tul', label: 'Туль' },
  { value: 'sparring', label: 'Спаринг' },
  { value: 'special_technique', label: 'Спецтехніка' },
  { value: 'power_test', label: 'Силовий тест' },
];

export function getCompetitionLevelLabel(level: CompetitionLevel): string {
  switch (level) {
    case 'club':
      return 'Клубний';
    case 'regional':
      return 'Обласний';
    case 'national':
      return 'Всеукраїнський';
    case 'international':
      return 'Міжнародний';
  }
}

export function getCompetitionStatusLabel(status: CompetitionStatus): string {
  switch (status) {
    case 'upcoming':
      return 'Заплановано';
    case 'registration_open':
      return 'Відкрита реєстрація';
    case 'completed':
      return 'Завершено';
  }
}

export function getApplicationStatusLabel(status: ApplicationStatus): string {
  switch (status) {
    case 'pending':
      return 'На розгляді';
    case 'approved':
      return 'Підтверджено';
    case 'rejected':
      return 'Відхилено';
  }
}

export function getAttestationStatusLabel(status: AttestationStatus): string {
  switch (status) {
    case 'scheduled':
      return 'Запланована';
    case 'completed':
      return 'Завершена';
  }
}

export function getAttestationOutcomeLabel(outcome: AttestationOutcome): string {
  switch (outcome) {
    case 'registered':
      return 'Зареєстровано';
    case 'passed':
      return 'Склав(ла)';
    case 'failed':
      return 'Не склав(ла)';
  }
}

export function getPlacementLabel(
  placement: CompetitionPlacement,
  categoryAthletesCount: number,
): string {
  if (placement === 1) {
    return categoryAthletesCount >= 2 ? '1 місце (≥2 уч.)' : '1 місце (1 уч.)';
  }
  if (placement === 2) {
    return '2 місце';
  }
  if (placement === 3) {
    return '3 місце';
  }
  return 'Без місця';
}
