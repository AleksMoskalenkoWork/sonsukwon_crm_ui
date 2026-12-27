import { BeltRank } from './belt.model';

export type UserRole = 'head_admin' | 'coach';

export interface ActiveUser {
  readonly id: string;
  readonly name: string;
  readonly role: UserRole;
  readonly coachId: string | null;
  readonly title: string;
}

export interface Coach {
  readonly id: string;
  readonly fullName: string;
  readonly beltRank: BeltRank;
  readonly experienceYears: number;
  readonly specialization: string;
  readonly bio: string;
  readonly phone: string;
  readonly gymLocation: string;
  readonly active: boolean;
}

export interface Athlete {
  readonly id: string;
  readonly fullName: string;
  readonly birthDate: string;
  readonly weightKg: number;
  readonly beltRank: BeltRank;
  readonly coachId: string;
  readonly active: boolean;
  readonly phone: string;
  readonly notes: string;
}

export type CompetitionLevel = 'club' | 'regional' | 'national' | 'international';
export type CompetitionStatus = 'upcoming' | 'registration_open' | 'completed';
export type CompetitionDiscipline = 'tul' | 'sparring' | 'special_technique' | 'power_test';
export type CompetitionPlacement = 1 | 2 | 3 | 'none';

export interface Competition {
  readonly id: string;
  readonly name: string;
  readonly season: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly location: string;
  readonly level: CompetitionLevel;
  readonly registrationDeadline: string;
  readonly status: CompetitionStatus;
  readonly description: string;
}

export interface CompetitionResult {
  readonly id: string;
  readonly competitionId: string;
  readonly athleteId: string;
  readonly discipline: CompetitionDiscipline;
  readonly placement: CompetitionPlacement;
  readonly categoryAthletesCount: number;
  readonly categoryLabel: string;
}

export type ApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface TournamentApplication {
  readonly id: string;
  readonly competitionId: string;
  readonly athleteId: string;
  readonly submittedByCoachId: string | null;
  readonly submittedByName: string;
  readonly disciplines: readonly CompetitionDiscipline[];
  readonly weightKg: number;
  readonly status: ApplicationStatus;
  readonly comment: string;
  readonly createdAt: string;
}

export type AttestationStatus = 'scheduled' | 'completed';
export type AttestationOutcome = 'registered' | 'passed' | 'failed';

export interface AttestationSession {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly location: string;
  readonly examiner: string;
  readonly status: AttestationStatus;
}

export interface AttestationCandidate {
  readonly id: string;
  readonly sessionId: string;
  readonly athleteId: string;
  readonly currentBelt: BeltRank;
  readonly targetBelt: BeltRank;
  readonly outcome: AttestationOutcome;
  readonly beltApplied: boolean;
  readonly notes: string;
}

export interface SeasonRatingApproval {
  readonly season: string;
  readonly athleteId: string;
  readonly approved: boolean;
  readonly approvedAt: string;
  readonly approvedBy: string;
}

export interface CrmState {
  readonly version: number;
  readonly seasons: readonly string[];
  readonly coaches: readonly Coach[];
  readonly athletes: readonly Athlete[];
  readonly competitions: readonly Competition[];
  readonly results: readonly CompetitionResult[];
  readonly applications: readonly TournamentApplication[];
  readonly attestationSessions: readonly AttestationSession[];
  readonly attestationCandidates: readonly AttestationCandidate[];
  readonly seasonApprovals: readonly SeasonRatingApproval[];
}

export interface AthleteRatingRow {
  readonly athlete: Athlete;
  readonly coachName: string;
  readonly totalPoints: number;
  readonly firstPlaceMulti: number;
  readonly firstPlaceSolo: number;
  readonly secondPlace: number;
  readonly thirdPlace: number;
  readonly noPlace: number;
  readonly competitionsCount: number;
  readonly entriesCount: number;
  readonly isApprovedForSeason: boolean;
}

export interface CoachRatingRow {
  readonly coach: Coach;
  readonly totalPoints: number;
  readonly firstPlaceMulti: number;
  readonly firstPlaceSolo: number;
  readonly secondPlace: number;
  readonly thirdPlace: number;
  readonly noPlace: number;
  readonly totalEntries: number;
  readonly activeAthletesCount: number;
  readonly totalAthletesCount: number;
}

export interface ActionResult {
  readonly ok: boolean;
  readonly error?: string;
}
