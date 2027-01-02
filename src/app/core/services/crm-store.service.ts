import { computed, effect, inject, Injectable, signal } from '@angular/core';

import { BeltRank, getNextBeltRank, isBeltRank } from '../models/belt.model';
import {
  ActionResult,
  ApplicationStatus,
  Athlete,
  AttendanceRecord,
  AttendanceSession,
  AttendanceStatus,
  AttestationCandidate,
  AttestationOutcome,
  AttestationSession,
  AttestationStatus,
  Coach,
  Competition,
  CompetitionDiscipline,
  CompetitionLevel,
  CompetitionPlacement,
  CompetitionResult,
  CompetitionStatus,
  MonthlyAthleteAmount,
  SeasonRatingApproval,
  TournamentApplication,
  TrainingGroup,
} from '../models/crm.models';
import { extractErrorMessage } from '../utils/error.util';
import { ALL_SEASONS } from '../utils/scoring.util';
import { AuthService } from './auth.service';
import { CoachPayload, CoachesService } from './coaches.service';
import { RbacStoreService, RoleModelPayload, UserAccountPayload } from './rbac-store.service';
import { SupabaseService } from './supabase.service';

export type { CoachPayload } from './coaches.service';

export const DEFAULT_SEASON = '2026–2027';

export interface AthletePayload {
  readonly fullName: string;
  readonly birthDate: string;
  readonly weightKg: number;
  readonly beltRank: BeltRank;
  readonly coachId: string;
  readonly active: boolean;
  readonly phone: string;
  readonly notes: string;
}

export interface CompetitionPayload {
  readonly name: string;
  readonly season: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly location: string;
  readonly level: Competition['level'];
  readonly registrationDeadline: string;
  readonly status: Competition['status'];
  readonly description: string;
}

export interface ResultPayload {
  readonly competitionId: string;
  readonly athleteId: string;
  readonly discipline: CompetitionDiscipline;
  readonly placement: CompetitionPlacement;
  readonly categoryAthletesCount: number;
  readonly categoryLabel: string;
}

export interface ApplicationPayload {
  readonly competitionId: string;
  readonly athleteId: string;
  readonly disciplines: readonly CompetitionDiscipline[];
  readonly weightKg: number;
  readonly comment: string;
}

export interface AttestationSessionPayload {
  readonly title: string;
  readonly date: string;
  readonly location: string;
  readonly examiner: string;
  readonly status: AttestationSession['status'];
}

export interface TrainingGroupPayload {
  readonly name: string;
  readonly coachIds: readonly string[];
  readonly athleteIds: readonly string[];
  readonly schedule: string;
  readonly gymLocation: string;
  readonly ageCategory: string;
  readonly description: string;
  readonly sessionPrice: number;
  readonly active: boolean;
}

export interface SaveAttendanceSessionPayload {
  readonly groupId: string;
  readonly month?: string;
  readonly slotNumber?: number;
  readonly date: string;
  readonly topic: string;
  readonly records: readonly AttendanceRecord[];
}

// --- Row shapes & type guards ---

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function isCompetitionLevel(value: unknown): value is CompetitionLevel {
  return (
    value === 'club' || value === 'regional' || value === 'national' || value === 'international'
  );
}

function isCompetitionStatus(value: unknown): value is CompetitionStatus {
  return value === 'upcoming' || value === 'registration_open' || value === 'completed';
}

function isCompetitionDiscipline(value: unknown): value is CompetitionDiscipline {
  return (
    value === 'tul' ||
    value === 'sparring' ||
    value === 'special_technique' ||
    value === 'power_test'
  );
}

function parsePlacement(value: unknown): CompetitionPlacement | null {
  if (value === '1' || value === 1) {
    return 1;
  }
  if (value === '2' || value === 2) {
    return 2;
  }
  if (value === '3' || value === 3) {
    return 3;
  }
  if (value === 'none') {
    return 'none';
  }
  return null;
}

function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return value === 'pending' || value === 'approved' || value === 'rejected';
}

function isAttestationStatus(value: unknown): value is AttestationStatus {
  return value === 'scheduled' || value === 'completed';
}

function isAttestationOutcome(value: unknown): value is AttestationOutcome {
  return value === 'registered' || value === 'passed' || value === 'failed';
}

function isAttendanceStatus(value: unknown): value is AttendanceStatus {
  return value === 'present' || value === 'late' || value === 'excused' || value === 'absent';
}

const ATHLETE_COLUMNS =
  'id, full_name, birth_date, weight_kg, belt_rank, coach_id, active, phone, notes';
const COMPETITION_COLUMNS =
  'id, name, season, start_date, end_date, location, level, registration_deadline, status, description';
const RESULT_COLUMNS =
  'id, competition_id, athlete_id, discipline, placement, category_athletes_count, category_label';
const APPLICATION_COLUMNS =
  'id, competition_id, athlete_id, submitted_by_coach_id, submitted_by_name, disciplines, weight_kg, status, comment, created_at';
const ATTESTATION_SESSION_COLUMNS = 'id, title, date, location, examiner, status';
const ATTESTATION_CANDIDATE_COLUMNS =
  'id, session_id, athlete_id, current_belt, target_belt, outcome, belt_applied, notes';
const SEASON_APPROVAL_COLUMNS = 'season, athlete_id, approved, approved_at, approved_by';
const TRAINING_GROUP_SELECT =
  'id, name, schedule, gym_location, age_category, description, session_price, active, training_group_coaches(coach_id), training_group_athletes(athlete_id)';
const ATTENDANCE_SESSION_SELECT =
  'id, group_id, month, slot_number, date, topic, marked_by_user_id, marked_by_name, updated_at, attendance_records(athlete_id, status, note)';
const MONTHLY_AMOUNT_COLUMNS = 'group_id, month, athlete_id, amount';

function mapAthleteRow(value: unknown): Athlete | null {
  if (!isRecord(value)) {
    return null;
  }
  const weightKg = toFiniteNumber(value['weight_kg']);
  if (
    typeof value['id'] !== 'string' ||
    typeof value['full_name'] !== 'string' ||
    typeof value['birth_date'] !== 'string' ||
    weightKg === null ||
    !isBeltRank(value['belt_rank']) ||
    typeof value['coach_id'] !== 'string' ||
    typeof value['active'] !== 'boolean' ||
    typeof value['phone'] !== 'string' ||
    typeof value['notes'] !== 'string'
  ) {
    return null;
  }
  return {
    id: value['id'],
    fullName: value['full_name'],
    birthDate: value['birth_date'],
    weightKg,
    beltRank: value['belt_rank'],
    coachId: value['coach_id'],
    active: value['active'],
    phone: value['phone'],
    notes: value['notes'],
  };
}

function mapCompetitionRow(value: unknown): Competition | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value['id'] !== 'string' ||
    typeof value['name'] !== 'string' ||
    typeof value['season'] !== 'string' ||
    typeof value['start_date'] !== 'string' ||
    typeof value['end_date'] !== 'string' ||
    typeof value['location'] !== 'string' ||
    !isCompetitionLevel(value['level']) ||
    typeof value['registration_deadline'] !== 'string' ||
    !isCompetitionStatus(value['status']) ||
    typeof value['description'] !== 'string'
  ) {
    return null;
  }
  return {
    id: value['id'],
    name: value['name'],
    season: value['season'],
    startDate: value['start_date'],
    endDate: value['end_date'],
    location: value['location'],
    level: value['level'],
    registrationDeadline: value['registration_deadline'],
    status: value['status'],
    description: value['description'],
  };
}

function mapResultRow(value: unknown): CompetitionResult | null {
  if (!isRecord(value)) {
    return null;
  }
  const placement = parsePlacement(value['placement']);
  const count = toFiniteNumber(value['category_athletes_count']);
  if (
    typeof value['id'] !== 'string' ||
    typeof value['competition_id'] !== 'string' ||
    typeof value['athlete_id'] !== 'string' ||
    !isCompetitionDiscipline(value['discipline']) ||
    placement === null ||
    count === null ||
    typeof value['category_label'] !== 'string'
  ) {
    return null;
  }
  return {
    id: value['id'],
    competitionId: value['competition_id'],
    athleteId: value['athlete_id'],
    discipline: value['discipline'],
    placement,
    categoryAthletesCount: Math.max(1, Math.round(count)),
    categoryLabel: value['category_label'],
  };
}

function mapApplicationRow(value: unknown): TournamentApplication | null {
  if (!isRecord(value)) {
    return null;
  }
  const weightKg = toFiniteNumber(value['weight_kg']);
  const rawDisciplines = value['disciplines'];
  if (
    typeof value['id'] !== 'string' ||
    typeof value['competition_id'] !== 'string' ||
    typeof value['athlete_id'] !== 'string' ||
    !(
      typeof value['submitted_by_coach_id'] === 'string' || value['submitted_by_coach_id'] === null
    ) ||
    typeof value['submitted_by_name'] !== 'string' ||
    !Array.isArray(rawDisciplines) ||
    weightKg === null ||
    !isApplicationStatus(value['status']) ||
    typeof value['comment'] !== 'string' ||
    typeof value['created_at'] !== 'string'
  ) {
    return null;
  }
  const disciplines = rawDisciplines.filter(isCompetitionDiscipline);
  return {
    id: value['id'],
    competitionId: value['competition_id'],
    athleteId: value['athlete_id'],
    submittedByCoachId: value['submitted_by_coach_id'],
    submittedByName: value['submitted_by_name'],
    disciplines,
    weightKg,
    status: value['status'],
    comment: value['comment'],
    createdAt: value['created_at'],
  };
}

function mapAttestationSessionRow(value: unknown): AttestationSession | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value['id'] !== 'string' ||
    typeof value['title'] !== 'string' ||
    typeof value['date'] !== 'string' ||
    typeof value['location'] !== 'string' ||
    typeof value['examiner'] !== 'string' ||
    !isAttestationStatus(value['status'])
  ) {
    return null;
  }
  return {
    id: value['id'],
    title: value['title'],
    date: value['date'],
    location: value['location'],
    examiner: value['examiner'],
    status: value['status'],
  };
}

function mapAttestationCandidateRow(value: unknown): AttestationCandidate | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value['id'] !== 'string' ||
    typeof value['session_id'] !== 'string' ||
    typeof value['athlete_id'] !== 'string' ||
    !isBeltRank(value['current_belt']) ||
    !isBeltRank(value['target_belt']) ||
    !isAttestationOutcome(value['outcome']) ||
    typeof value['belt_applied'] !== 'boolean' ||
    typeof value['notes'] !== 'string'
  ) {
    return null;
  }
  return {
    id: value['id'],
    sessionId: value['session_id'],
    athleteId: value['athlete_id'],
    currentBelt: value['current_belt'],
    targetBelt: value['target_belt'],
    outcome: value['outcome'],
    beltApplied: value['belt_applied'],
    notes: value['notes'],
  };
}

function mapSeasonApprovalRow(value: unknown): SeasonRatingApproval | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value['season'] !== 'string' ||
    typeof value['athlete_id'] !== 'string' ||
    typeof value['approved'] !== 'boolean' ||
    typeof value['approved_at'] !== 'string' ||
    typeof value['approved_by'] !== 'string'
  ) {
    return null;
  }
  return {
    season: value['season'],
    athleteId: value['athlete_id'],
    approved: value['approved'],
    approvedAt: value['approved_at'],
    approvedBy: value['approved_by'],
  };
}

function extractStringIds(raw: unknown, key: string): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const ids: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      ids.push(item);
    } else if (isRecord(item) && typeof item[key] === 'string') {
      ids.push(item[key]);
    }
  }
  return ids;
}

function mapTrainingGroupRow(value: unknown): TrainingGroup | null {
  if (!isRecord(value)) {
    return null;
  }
  const sessionPrice = toFiniteNumber(value['session_price']);
  if (
    typeof value['id'] !== 'string' ||
    typeof value['name'] !== 'string' ||
    typeof value['schedule'] !== 'string' ||
    typeof value['gym_location'] !== 'string' ||
    typeof value['age_category'] !== 'string' ||
    typeof value['description'] !== 'string' ||
    sessionPrice === null ||
    typeof value['active'] !== 'boolean'
  ) {
    return null;
  }
  const coachIds =
    value['coach_ids'] !== undefined
      ? extractStringIds(value['coach_ids'], 'coach_id')
      : extractStringIds(value['training_group_coaches'], 'coach_id');
  const athleteIds =
    value['athlete_ids'] !== undefined
      ? extractStringIds(value['athlete_ids'], 'athlete_id')
      : extractStringIds(value['training_group_athletes'], 'athlete_id');
  return {
    id: value['id'],
    name: value['name'],
    coachIds,
    athleteIds,
    schedule: value['schedule'],
    gymLocation: value['gym_location'],
    ageCategory: value['age_category'],
    description: value['description'],
    sessionPrice: Math.max(0, Math.round(sessionPrice)),
    active: value['active'],
  };
}

function mapAttendanceRecord(value: unknown): AttendanceRecord | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value['athlete_id'] !== 'string' ||
    !isAttendanceStatus(value['status']) ||
    typeof value['note'] !== 'string'
  ) {
    return null;
  }
  return {
    athleteId: value['athlete_id'],
    status: value['status'],
    note: value['note'],
  };
}

function mapAttendanceSessionRow(value: unknown): AttendanceSession | null {
  if (!isRecord(value)) {
    return null;
  }
  const slotNumber = toFiniteNumber(value['slot_number']);
  if (
    typeof value['id'] !== 'string' ||
    typeof value['group_id'] !== 'string' ||
    typeof value['month'] !== 'string' ||
    slotNumber === null ||
    typeof value['date'] !== 'string' ||
    typeof value['topic'] !== 'string' ||
    typeof value['marked_by_name'] !== 'string' ||
    typeof value['updated_at'] !== 'string'
  ) {
    return null;
  }
  const rawRecords = value['attendance_records'];
  const records = Array.isArray(rawRecords)
    ? rawRecords.map(mapAttendanceRecord).filter((r): r is AttendanceRecord => r !== null)
    : [];
  return {
    id: value['id'],
    groupId: value['group_id'],
    month: value['month'],
    slotNumber: Math.trunc(slotNumber),
    date: value['date'],
    topic: value['topic'],
    markedByUserId:
      typeof value['marked_by_user_id'] === 'string' ? value['marked_by_user_id'] : '',
    markedByName: value['marked_by_name'],
    updatedAt: value['updated_at'],
    records,
  };
}

function mapMonthlyAmountRow(value: unknown): MonthlyAthleteAmount | null {
  if (!isRecord(value)) {
    return null;
  }
  const amount = toFiniteNumber(value['amount']);
  if (
    typeof value['group_id'] !== 'string' ||
    typeof value['month'] !== 'string' ||
    typeof value['athlete_id'] !== 'string' ||
    amount === null
  ) {
    return null;
  }
  return {
    groupId: value['group_id'],
    month: value['month'],
    athleteId: value['athlete_id'],
    amount: Math.max(0, Math.round(amount)),
  };
}

function mapRows<T>(data: unknown, mapper: (value: unknown) => T | null): T[] {
  if (!Array.isArray(data)) {
    return [];
  }
  return data.map(mapper).filter((item): item is T => item !== null);
}

@Injectable({ providedIn: 'root' })
export class CrmStoreService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);
  private readonly coachesService = inject(CoachesService);
  private readonly rbacStore = inject(RbacStoreService);

  private readonly athletesSignal = signal<Athlete[]>([]);
  private readonly competitionsSignal = signal<Competition[]>([]);
  private readonly resultsSignal = signal<CompetitionResult[]>([]);
  private readonly applicationsSignal = signal<TournamentApplication[]>([]);
  private readonly attestationSessionsSignal = signal<AttestationSession[]>([]);
  private readonly attestationCandidatesSignal = signal<AttestationCandidate[]>([]);
  private readonly seasonApprovalsSignal = signal<SeasonRatingApproval[]>([]);
  private readonly trainingGroupsSignal = signal<TrainingGroup[]>([]);
  private readonly attendanceSessionsSignal = signal<AttendanceSession[]>([]);
  private readonly monthlyAmountsSignal = signal<MonthlyAthleteAmount[]>([]);
  private readonly selectedSeasonSignal = signal<string>(DEFAULT_SEASON);
  private readonly loadingSignal = signal(false);
  private readonly errorSignal = signal<string | null>(null);

  readonly coaches = this.coachesService.coaches;
  readonly activeCoaches = this.coachesService.activeCoaches;
  readonly athletes = this.athletesSignal.asReadonly();
  readonly competitions = this.competitionsSignal.asReadonly();
  readonly results = this.resultsSignal.asReadonly();
  readonly applications = this.applicationsSignal.asReadonly();
  readonly attestationSessions = this.attestationSessionsSignal.asReadonly();
  readonly attestationCandidates = this.attestationCandidatesSignal.asReadonly();
  readonly seasonApprovals = this.seasonApprovalsSignal.asReadonly();
  readonly trainingGroups = this.trainingGroupsSignal.asReadonly();
  readonly activeTrainingGroups = computed(() =>
    this.trainingGroupsSignal().filter((group) => group.active),
  );
  readonly attendanceSessions = this.attendanceSessionsSignal.asReadonly();
  readonly monthlyAmounts = this.monthlyAmountsSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();

  readonly seasons = computed<readonly string[]>(() => {
    const set = new Set<string>([DEFAULT_SEASON]);
    for (const comp of this.competitionsSignal()) {
      if (comp.season.trim()) {
        set.add(comp.season);
      }
    }
    for (const approval of this.seasonApprovalsSignal()) {
      if (approval.season.trim()) {
        set.add(approval.season);
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a, 'uk'));
  });

  readonly selectedSeason = this.selectedSeasonSignal.asReadonly();

  readonly pendingApplicationsCount = computed(
    () => this.applicationsSignal().filter((app) => app.status === 'pending').length,
  );

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        void this.loadAll();
      } else {
        this.clear();
      }
    });
  }

  clear(): void {
    this.athletesSignal.set([]);
    this.competitionsSignal.set([]);
    this.resultsSignal.set([]);
    this.applicationsSignal.set([]);
    this.attestationSessionsSignal.set([]);
    this.attestationCandidatesSignal.set([]);
    this.seasonApprovalsSignal.set([]);
    this.trainingGroupsSignal.set([]);
    this.attendanceSessionsSignal.set([]);
    this.monthlyAmountsSignal.set([]);
    this.loadingSignal.set(false);
    this.errorSignal.set(null);
  }

  async loadAll(): Promise<void> {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    try {
      const client = this.supabase.client;
      const [
        athletesRes,
        competitionsRes,
        resultsRes,
        applicationsRes,
        attSessionsRes,
        attCandidatesRes,
        approvalsRes,
        groupsRes,
        attendanceRes,
        amountsRes,
      ] = await Promise.all([
        client.from('athletes').select(ATHLETE_COLUMNS).order('full_name', { ascending: true }),
        client
          .from('competitions')
          .select(COMPETITION_COLUMNS)
          .order('start_date', { ascending: false }),
        client.from('competition_results').select(RESULT_COLUMNS),
        client
          .from('tournament_applications')
          .select(APPLICATION_COLUMNS)
          .order('created_at', { ascending: false }),
        client
          .from('attestation_sessions')
          .select(ATTESTATION_SESSION_COLUMNS)
          .order('date', { ascending: false }),
        client.from('attestation_candidates').select(ATTESTATION_CANDIDATE_COLUMNS),
        client.from('season_rating_approvals').select(SEASON_APPROVAL_COLUMNS),
        client
          .from('training_groups')
          .select(TRAINING_GROUP_SELECT)
          .order('name', { ascending: true }),
        client.from('attendance_sessions').select(ATTENDANCE_SESSION_SELECT),
        client.from('monthly_athlete_amounts').select(MONTHLY_AMOUNT_COLUMNS),
      ]);

      const firstError =
        athletesRes.error ??
        competitionsRes.error ??
        resultsRes.error ??
        applicationsRes.error ??
        attSessionsRes.error ??
        attCandidatesRes.error ??
        approvalsRes.error ??
        groupsRes.error ??
        attendanceRes.error ??
        amountsRes.error;

      if (firstError) {
        this.errorSignal.set(firstError.message);
      }

      this.athletesSignal.set(mapRows(athletesRes.data, mapAthleteRow));
      this.competitionsSignal.set(mapRows(competitionsRes.data, mapCompetitionRow));
      this.resultsSignal.set(mapRows(resultsRes.data, mapResultRow));
      this.applicationsSignal.set(mapRows(applicationsRes.data, mapApplicationRow));
      this.attestationSessionsSignal.set(mapRows(attSessionsRes.data, mapAttestationSessionRow));
      this.attestationCandidatesSignal.set(
        mapRows(attCandidatesRes.data, mapAttestationCandidateRow),
      );
      this.seasonApprovalsSignal.set(mapRows(approvalsRes.data, mapSeasonApprovalRow));
      this.trainingGroupsSignal.set(mapRows(groupsRes.data, mapTrainingGroupRow));
      this.attendanceSessionsSignal.set(mapRows(attendanceRes.data, mapAttendanceSessionRow));
      this.monthlyAmountsSignal.set(mapRows(amountsRes.data, mapMonthlyAmountRow));
    } catch (err: unknown) {
      this.errorSignal.set(extractErrorMessage(err, 'Не вдалося завантажити дані CRM.'));
    } finally {
      this.loadingSignal.set(false);
    }
  }

  setSelectedSeason(season: string): void {
    if (season === ALL_SEASONS) {
      return;
    }
    this.selectedSeasonSignal.set(season);
  }

  getCoachById(coachId: string): Coach | undefined {
    return this.coachesService.getCoachById(coachId);
  }

  getAthleteById(athleteId: string): Athlete | undefined {
    return this.athletesSignal().find((athlete) => athlete.id === athleteId);
  }

  getCompetitionById(competitionId: string): Competition | undefined {
    return this.competitionsSignal().find((comp) => comp.id === competitionId);
  }

  getGroupById(groupId: string): TrainingGroup | undefined {
    return this.trainingGroupsSignal().find((group) => group.id === groupId);
  }

  // --- Athletes ---

  async addAthlete(payload: AthletePayload): Promise<ActionResult> {
    if (!this.auth.canCreateAthlete()) {
      return { ok: false, error: 'Недостатньо прав для додавання спортсменів.' };
    }
    const fullName = payload.fullName.trim();
    if (fullName.length < 2) {
      return { ok: false, error: 'Вкажіть ПІБ спортсмена (щонайменше 2 символи).' };
    }
    const weightKg = Number(payload.weightKg);
    if (!Number.isFinite(weightKg) || weightKg < 10 || weightKg > 180) {
      return { ok: false, error: 'Вкажіть коректну вагу від 10 до 180 кг.' };
    }
    const canReassign = this.auth.canReassignAthleteCoach();
    const canChangeBelt = this.auth.canChangeBelt();
    const coachId = canReassign ? payload.coachId : this.auth.currentCoachId();
    if (!coachId || !this.coachesService.getCoachById(coachId)) {
      return { ok: false, error: 'Не визначено тренера для нового спортсмена.' };
    }
    const beltRank: BeltRank = canChangeBelt ? payload.beltRank : '10_gup';

    try {
      const { data, error } = await this.supabase.client
        .from('athletes')
        .insert({
          full_name: fullName,
          birth_date: payload.birthDate,
          weight_kg: weightKg,
          belt_rank: beltRank,
          coach_id: coachId,
          active: payload.active,
          phone: payload.phone.trim(),
          notes: payload.notes.trim(),
        })
        .select(ATHLETE_COLUMNS)
        .single();

      const created = mapAthleteRow(data);
      if (error || !created) {
        return { ok: false, error: error?.message ?? 'Не вдалося додати спортсмена.' };
      }
      this.athletesSignal.update((list) =>
        [...list, created].sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk')),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося додати спортсмена.') };
    }
  }

  async updateAthlete(athleteId: string, payload: AthletePayload): Promise<ActionResult> {
    const existing = this.getAthleteById(athleteId);
    if (!existing) {
      return { ok: false, error: 'Спортсмена не знайдено.' };
    }
    if (!this.auth.canEditAthlete(existing)) {
      return { ok: false, error: 'Недостатньо прав для редагування анкети цього спортсмена.' };
    }
    const fullName = payload.fullName.trim();
    if (fullName.length < 2) {
      return { ok: false, error: 'Вкажіть ПІБ спортсмена (щонайменше 2 символи).' };
    }
    const weightKg = Number(payload.weightKg);
    if (!Number.isFinite(weightKg) || weightKg < 10 || weightKg > 180) {
      return { ok: false, error: 'Вкажіть коректну вагу від 10 до 180 кг.' };
    }
    const canReassign = this.auth.canReassignAthleteCoach();
    const canChangeBelt = this.auth.canChangeBelt();
    const nextCoachId = canReassign ? payload.coachId : existing.coachId;
    if (!this.coachesService.getCoachById(nextCoachId)) {
      return { ok: false, error: 'Обраного тренера не знайдено.' };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('athletes')
        .update({
          full_name: fullName,
          birth_date: payload.birthDate,
          weight_kg: weightKg,
          belt_rank: canChangeBelt ? payload.beltRank : existing.beltRank,
          coach_id: nextCoachId,
          active: payload.active,
          phone: payload.phone.trim(),
          notes: payload.notes.trim(),
        })
        .eq('id', athleteId)
        .select(ATHLETE_COLUMNS)
        .single();

      const updated = mapAthleteRow(data);
      if (error || !updated) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити дані спортсмена.' };
      }
      this.athletesSignal.update((list) =>
        list
          .map((item) => (item.id === athleteId ? updated : item))
          .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk')),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити дані спортсмена.') };
    }
  }

  async deleteAthlete(athleteId: string): Promise<ActionResult> {
    if (!this.auth.canDeleteAthlete()) {
      return { ok: false, error: 'Видаляти спортсменів може лише Головний адмін.' };
    }
    try {
      const { error } = await this.supabase.client.from('athletes').delete().eq('id', athleteId);
      if (error) {
        return { ok: false, error: error.message };
      }
      this.athletesSignal.update((list) => list.filter((item) => item.id !== athleteId));
      this.resultsSignal.update((list) => list.filter((res) => res.athleteId !== athleteId));
      this.applicationsSignal.update((list) => list.filter((app) => app.athleteId !== athleteId));
      this.attestationCandidatesSignal.update((list) =>
        list.filter((cand) => cand.athleteId !== athleteId),
      );
      this.seasonApprovalsSignal.update((list) =>
        list.filter((appr) => appr.athleteId !== athleteId),
      );
      this.trainingGroupsSignal.update((list) =>
        list.map((group) => ({
          ...group,
          athleteIds: group.athleteIds.filter((id) => id !== athleteId),
        })),
      );
      this.attendanceSessionsSignal.update((list) =>
        list
          .map((session) => ({
            ...session,
            records: session.records.filter((record) => record.athleteId !== athleteId),
          }))
          .filter((session) => session.records.length > 0),
      );
      this.monthlyAmountsSignal.update((list) =>
        list.filter((item) => item.athleteId !== athleteId),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося видалити спортсмена.') };
    }
  }

  // --- Coaches ---

  addCoach(payload: CoachPayload): Promise<ActionResult> {
    return this.coachesService.createCoach(payload);
  }

  updateCoach(coachId: string, payload: CoachPayload): Promise<ActionResult> {
    return this.coachesService.updateCoach(coachId, payload);
  }

  deleteCoach(coachId: string): Promise<ActionResult> {
    return this.coachesService.deleteCoach(coachId);
  }

  // --- Competitions & Results ---

  async addCompetition(payload: CompetitionPayload): Promise<ActionResult> {
    if (!this.auth.canManageCompetitions()) {
      return { ok: false, error: 'Створювати змагання може лише Головний адмін.' };
    }
    const name = payload.name.trim();
    if (name.length < 2) {
      return { ok: false, error: 'Вкажіть назву турніру (щонайменше 2 символи).' };
    }
    if (payload.endDate < payload.startDate) {
      return { ok: false, error: 'Дата завершення не може бути раніше дати початку.' };
    }
    if (payload.registrationDeadline > payload.startDate) {
      return { ok: false, error: 'Дедлайн заявок не може бути пізніше дати початку турніру.' };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('competitions')
        .insert({
          name,
          season: payload.season.trim(),
          start_date: payload.startDate,
          end_date: payload.endDate,
          location: payload.location.trim(),
          level: payload.level,
          registration_deadline: payload.registrationDeadline,
          status: payload.status,
          description: payload.description.trim(),
        })
        .select(COMPETITION_COLUMNS)
        .single();

      const created = mapCompetitionRow(data);
      if (error || !created) {
        return { ok: false, error: error?.message ?? 'Не вдалося створити змагання.' };
      }
      this.competitionsSignal.update((list) => [created, ...list]);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося створити змагання.') };
    }
  }

  async updateCompetition(
    competitionId: string,
    payload: CompetitionPayload,
  ): Promise<ActionResult> {
    if (!this.auth.canManageCompetitions()) {
      return { ok: false, error: 'Редагувати змагання може лише Головний адмін.' };
    }
    if (!this.getCompetitionById(competitionId)) {
      return { ok: false, error: 'Змагання не знайдено.' };
    }
    const name = payload.name.trim();
    if (name.length < 2) {
      return { ok: false, error: 'Вкажіть назву турніру (щонайменше 2 символи).' };
    }
    if (payload.endDate < payload.startDate) {
      return { ok: false, error: 'Дата завершення не може бути раніше дати початку.' };
    }
    if (payload.registrationDeadline > payload.startDate) {
      return { ok: false, error: 'Дедлайн заявок не може бути пізніше дати початку турніру.' };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('competitions')
        .update({
          name,
          season: payload.season.trim(),
          start_date: payload.startDate,
          end_date: payload.endDate,
          location: payload.location.trim(),
          level: payload.level,
          registration_deadline: payload.registrationDeadline,
          status: payload.status,
          description: payload.description.trim(),
        })
        .eq('id', competitionId)
        .select(COMPETITION_COLUMNS)
        .single();

      const updated = mapCompetitionRow(data);
      if (error || !updated) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити змагання.' };
      }
      this.competitionsSignal.update((list) =>
        list.map((item) => (item.id === competitionId ? updated : item)),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити змагання.') };
    }
  }

  async addResult(payload: ResultPayload): Promise<ActionResult> {
    if (!this.auth.canManageCompetitionResults()) {
      return { ok: false, error: 'Недостатньо прав для внесення результатів змагань.' };
    }
    if (!this.getCompetitionById(payload.competitionId)) {
      return { ok: false, error: 'Змагання не знайдено.' };
    }
    if (!this.getAthleteById(payload.athleteId)) {
      return { ok: false, error: 'Спортсмена не знайдено.' };
    }
    const categoryAthletesCount = Math.max(1, Math.round(Number(payload.categoryAthletesCount)));
    if (payload.placement === 2 && categoryAthletesCount < 2) {
      return {
        ok: false,
        error: 'Для 2-го місця у категорії має бути щонайменше 2 спортсмени.',
      };
    }
    if (payload.placement === 3 && categoryAthletesCount < 3) {
      return {
        ok: false,
        error: 'Для 3-го місця у категорії має бути щонайменше 3 спортсмени.',
      };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('competition_results')
        .insert({
          competition_id: payload.competitionId,
          athlete_id: payload.athleteId,
          discipline: payload.discipline,
          placement: String(payload.placement),
          category_athletes_count: categoryAthletesCount,
          category_label: payload.categoryLabel.trim(),
        })
        .select(RESULT_COLUMNS)
        .single();

      const created = mapResultRow(data);
      if (error || !created) {
        return { ok: false, error: error?.message ?? 'Не вдалося додати результат.' };
      }
      this.resultsSignal.update((list) => [...list, created]);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося додати результат.') };
    }
  }

  async updateResult(resultId: string, payload: ResultPayload): Promise<ActionResult> {
    if (!this.auth.canManageCompetitionResults()) {
      return { ok: false, error: 'Недостатньо прав для редагування результатів змагань.' };
    }
    if (!this.getCompetitionById(payload.competitionId)) {
      return { ok: false, error: 'Змагання не знайдено.' };
    }
    if (!this.getAthleteById(payload.athleteId)) {
      return { ok: false, error: 'Спортсмена не знайдено.' };
    }
    const categoryAthletesCount = Math.max(1, Math.round(Number(payload.categoryAthletesCount)));
    if (payload.placement === 2 && categoryAthletesCount < 2) {
      return {
        ok: false,
        error: 'Для 2-го місця у категорії має бути щонайменше 2 спортсмени.',
      };
    }
    if (payload.placement === 3 && categoryAthletesCount < 3) {
      return {
        ok: false,
        error: 'Для 3-го місця у категорії має бути щонайменше 3 спортсмени.',
      };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('competition_results')
        .update({
          athlete_id: payload.athleteId,
          discipline: payload.discipline,
          placement: String(payload.placement),
          category_athletes_count: categoryAthletesCount,
          category_label: payload.categoryLabel.trim(),
        })
        .eq('id', resultId)
        .select(RESULT_COLUMNS)
        .single();

      const updated = mapResultRow(data);
      if (error || !updated) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити результат.' };
      }
      this.resultsSignal.update((list) =>
        list.map((item) => (item.id === resultId ? updated : item)),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити результат.') };
    }
  }

  async deleteResult(resultId: string): Promise<ActionResult> {
    if (!this.auth.canManageCompetitionResults()) {
      return { ok: false, error: 'Недостатньо прав для видалення результатів змагань.' };
    }
    try {
      const { error } = await this.supabase.client
        .from('competition_results')
        .delete()
        .eq('id', resultId);
      if (error) {
        return { ok: false, error: error.message };
      }
      this.resultsSignal.update((list) => list.filter((item) => item.id !== resultId));
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося видалити результат.') };
    }
  }

  // --- Tournament Applications ---

  async submitApplication(payload: ApplicationPayload): Promise<ActionResult> {
    const competition = this.getCompetitionById(payload.competitionId);
    if (!competition) {
      return { ok: false, error: 'Змагання не знайдено.' };
    }
    if (competition.status === 'completed') {
      return { ok: false, error: 'Подача заявок на завершений турнір закрита.' };
    }
    const athlete = this.getAthleteById(payload.athleteId);
    if (!athlete) {
      return { ok: false, error: 'Спортсмена не знайдено.' };
    }
    if (!athlete.active) {
      return { ok: false, error: 'Неактивний спортсмен не може бути заявлений на турнір.' };
    }
    if (!this.auth.canSubmitApplicationFor(athlete)) {
      return { ok: false, error: 'Ви можете заявляти лише власних активних спортсменів.' };
    }
    if (payload.disciplines.length === 0) {
      return { ok: false, error: 'Оберіть хоча б одну дисципліну.' };
    }
    const weightKg = Number(payload.weightKg);
    if (!Number.isFinite(weightKg) || weightKg < 10 || weightKg > 180) {
      return { ok: false, error: 'Вкажіть коректну вагу від 10 до 180 кг.' };
    }
    const duplicate = this.applicationsSignal().some(
      (app) =>
        app.competitionId === payload.competitionId &&
        app.athleteId === payload.athleteId &&
        app.status !== 'rejected',
    );
    if (duplicate) {
      return { ok: false, error: 'Для цього спортсмена вже є активна заявка на обраний турнір.' };
    }
    const user = this.auth.currentUser();
    if (!user) {
      return { ok: false, error: 'Необхідно увійти в систему.' };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('tournament_applications')
        .insert({
          competition_id: payload.competitionId,
          athlete_id: payload.athleteId,
          submitted_by_coach_id: user.coachId,
          submitted_by_name: user.name,
          disciplines: [...payload.disciplines],
          weight_kg: weightKg,
          status: this.auth.canApproveApplications() ? 'approved' : 'pending',
          comment: payload.comment.trim(),
        })
        .select(APPLICATION_COLUMNS)
        .single();

      const created = mapApplicationRow(data);
      if (error || !created) {
        if (error?.code === '23505') {
          return {
            ok: false,
            error: 'Для цього спортсмена вже є активна заявка на обраний турнір.',
          };
        }
        return { ok: false, error: error?.message ?? 'Не вдалося подати заявку.' };
      }
      this.applicationsSignal.update((list) => [created, ...list]);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося подати заявку.') };
    }
  }

  async updateApplicationStatus(
    applicationId: string,
    status: ApplicationStatus,
  ): Promise<ActionResult> {
    if (!this.auth.canApproveApplications()) {
      return { ok: false, error: 'Змінювати статус заявки може лише Головний адмін.' };
    }
    try {
      const { data, error } = await this.supabase.client
        .from('tournament_applications')
        .update({ status })
        .eq('id', applicationId)
        .select(APPLICATION_COLUMNS)
        .single();

      const updated = mapApplicationRow(data);
      if (error || !updated) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити статус заявки.' };
      }
      this.applicationsSignal.update((list) =>
        list.map((item) => (item.id === applicationId ? updated : item)),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити статус заявки.') };
    }
  }

  async withdrawApplication(applicationId: string): Promise<ActionResult> {
    const existing = this.applicationsSignal().find((item) => item.id === applicationId);
    if (!existing) {
      return { ok: false, error: 'Заявку не знайдено.' };
    }
    const athlete = this.getAthleteById(existing.athleteId);
    if (!this.auth.canWithdrawApplication(existing, athlete)) {
      return { ok: false, error: 'Недостатньо прав для відкликання цієї заявки.' };
    }
    try {
      const { error } = await this.supabase.client
        .from('tournament_applications')
        .delete()
        .eq('id', applicationId);
      if (error) {
        return { ok: false, error: error.message };
      }
      this.applicationsSignal.update((list) => list.filter((item) => item.id !== applicationId));
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося відкликати заявку.') };
    }
  }

  // --- Attestations ---

  async addAttestationSession(payload: AttestationSessionPayload): Promise<ActionResult> {
    if (!this.auth.canManageAttestationSessions()) {
      return { ok: false, error: 'Створювати сесії атестації може лише Головний адмін.' };
    }
    try {
      const { data, error } = await this.supabase.client
        .from('attestation_sessions')
        .insert({
          title: payload.title.trim(),
          date: payload.date,
          location: payload.location.trim(),
          examiner: payload.examiner.trim(),
          status: payload.status,
        })
        .select(ATTESTATION_SESSION_COLUMNS)
        .single();

      const created = mapAttestationSessionRow(data);
      if (error || !created) {
        return { ok: false, error: error?.message ?? 'Не вдалося створити сесію атестації.' };
      }
      this.attestationSessionsSignal.update((list) => [created, ...list]);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося створити сесію атестації.') };
    }
  }

  async updateAttestationSessionStatus(
    sessionId: string,
    status: AttestationSession['status'],
  ): Promise<ActionResult> {
    if (!this.auth.canManageAttestationSessions()) {
      return { ok: false, error: 'Змінювати статус атестації може лише Головний адмін.' };
    }
    try {
      const { data, error } = await this.supabase.client
        .from('attestation_sessions')
        .update({ status })
        .eq('id', sessionId)
        .select(ATTESTATION_SESSION_COLUMNS)
        .single();

      const updated = mapAttestationSessionRow(data);
      if (error || !updated) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити статус атестації.' };
      }
      this.attestationSessionsSignal.update((list) =>
        list.map((item) => (item.id === sessionId ? updated : item)),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити статус атестації.') };
    }
  }

  async addAttestationCandidate(
    sessionId: string,
    athleteId: string,
    notes: string,
  ): Promise<ActionResult> {
    const session = this.attestationSessionsSignal().find((item) => item.id === sessionId);
    if (!session) {
      return { ok: false, error: 'Сесію атестації не знайдено.' };
    }
    if (session.status === 'completed') {
      return { ok: false, error: 'Неможливо додати кандидата до завершеної атестації.' };
    }
    const athlete = this.getAthleteById(athleteId);
    if (!athlete) {
      return { ok: false, error: 'Спортсмена не знайдено.' };
    }
    if (!athlete.active) {
      return { ok: false, error: 'Неактивний спортсмен не може бути доданий на атестацію.' };
    }
    if (!this.auth.canAddAttestationCandidateFor(athlete)) {
      return { ok: false, error: 'Недостатньо прав для подання цього спортсмена на атестацію.' };
    }
    const targetBelt = getNextBeltRank(athlete.beltRank);
    if (!targetBelt) {
      return { ok: false, error: 'Для цього спортсмена вже досягнуто максимальний ранг.' };
    }
    const alreadyExists = this.attestationCandidatesSignal().some(
      (item) => item.sessionId === sessionId && item.athleteId === athleteId,
    );
    if (alreadyExists) {
      return { ok: false, error: 'Цей спортсмен уже доданий до обраної сесії атестації.' };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('attestation_candidates')
        .insert({
          session_id: sessionId,
          athlete_id: athleteId,
          current_belt: athlete.beltRank,
          target_belt: targetBelt,
          outcome: 'registered',
          belt_applied: false,
          notes: notes.trim(),
        })
        .select(ATTESTATION_CANDIDATE_COLUMNS)
        .single();

      const created = mapAttestationCandidateRow(data);
      if (error || !created) {
        return { ok: false, error: error?.message ?? 'Не вдалося додати кандидата.' };
      }
      this.attestationCandidatesSignal.update((list) => [...list, created]);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося додати кандидата.') };
    }
  }

  async setAttestationOutcome(
    candidateId: string,
    outcome: AttestationOutcome,
  ): Promise<ActionResult> {
    if (!this.auth.canEvaluateAttestation()) {
      return {
        ok: false,
        error: 'Оцінювати атестацію та присвоювати пояси може лише Головний адмін.',
      };
    }
    try {
      const { data, error } = await this.supabase.client.rpc('set_attestation_outcome', {
        p_candidate_id: candidateId,
        p_outcome: outcome,
      });

      if (error || !isRecord(data)) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити результат атестації.' };
      }

      const updatedCandidate = mapAttestationCandidateRow(data['candidate']);
      const nextBelt = data['athlete_belt_rank'];
      if (updatedCandidate) {
        this.attestationCandidatesSignal.update((list) =>
          list.map((item) => (item.id === candidateId ? updatedCandidate : item)),
        );
        if (isBeltRank(nextBelt)) {
          this.athletesSignal.update((list) =>
            list.map((athlete) =>
              athlete.id === updatedCandidate.athleteId
                ? { ...athlete, beltRank: nextBelt }
                : athlete,
            ),
          );
        }
      }
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: extractErrorMessage(err, 'Не вдалося оновити результат атестації.'),
      };
    }
  }

  async removeAttestationCandidate(candidateId: string): Promise<ActionResult> {
    const candidate = this.attestationCandidatesSignal().find((item) => item.id === candidateId);
    if (!candidate) {
      return { ok: false, error: 'Кандидата не знайдено.' };
    }
    const athlete = this.getAthleteById(candidate.athleteId);
    if (!this.auth.canRemoveAttestationCandidate(candidate, athlete)) {
      return { ok: false, error: 'Недостатньо прав для видалення цього кандидата.' };
    }

    try {
      const { data, error } = await this.supabase.client.rpc('remove_attestation_candidate', {
        p_candidate_id: candidateId,
      });

      if (error) {
        return { ok: false, error: error.message };
      }

      this.attestationCandidatesSignal.update((list) =>
        list.filter((item) => item.id !== candidateId),
      );
      if (isRecord(data) && isBeltRank(data['athlete_belt_rank'])) {
        const nextBelt = data['athlete_belt_rank'];
        this.athletesSignal.update((list) =>
          list.map((item) =>
            item.id === candidate.athleteId ? { ...item, beltRank: nextBelt } : item,
          ),
        );
      }
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося видалити кандидата.') };
    }
  }

  // --- Season Rating Approvals ---

  async setSeasonRatingApproval(
    season: string,
    athleteId: string,
    approved: boolean,
  ): Promise<ActionResult> {
    if (!this.auth.canApproveSeasonRating()) {
      return {
        ok: false,
        error: 'Підтверджувати участь у рейтингу сезону може лише Головний адмін.',
      };
    }
    const now = new Date().toISOString();
    const approver = this.auth.currentUser()?.name ?? 'Головний адмін';

    try {
      const { data, error } = await this.supabase.client
        .from('season_rating_approvals')
        .upsert(
          {
            season,
            athlete_id: athleteId,
            approved,
            approved_at: now,
            approved_by: approver,
          },
          { onConflict: 'season,athlete_id' },
        )
        .select(SEASON_APPROVAL_COLUMNS)
        .single();

      const saved = mapSeasonApprovalRow(data);
      if (error || !saved) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити допуск до рейтингу.' };
      }
      this.seasonApprovalsSignal.update((list) => {
        const exists = list.some((item) => item.season === season && item.athleteId === athleteId);
        if (!exists) {
          return [...list, saved];
        }
        return list.map((item) =>
          item.season === season && item.athleteId === athleteId ? saved : item,
        );
      });
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: extractErrorMessage(err, 'Не вдалося оновити допуск до рейтингу.'),
      };
    }
  }

  // --- Training Groups ---

  async addGroup(payload: TrainingGroupPayload): Promise<ActionResult> {
    if (!this.auth.canManageGroups()) {
      return { ok: false, error: 'Створювати групи може лише Головний адмін.' };
    }
    const name = payload.name.trim();
    if (!name) {
      return { ok: false, error: 'Вкажіть назву групи.' };
    }
    const validCoachIds = new Set(this.coachesService.coaches().map((coach) => coach.id));
    const coachIds = Array.from(new Set(payload.coachIds)).filter((id) => validCoachIds.has(id));
    if (coachIds.length === 0) {
      return { ok: false, error: 'Закріпіть хоча б одного тренера за групою.' };
    }
    const validAthleteIds = new Set(this.athletesSignal().map((athlete) => athlete.id));
    const athleteIds = Array.from(new Set(payload.athleteIds)).filter((id) =>
      validAthleteIds.has(id),
    );

    try {
      const { data, error } = await this.supabase.client.rpc('save_training_group', {
        p_group_id: null,
        p_name: name,
        p_coach_ids: coachIds,
        p_athlete_ids: athleteIds,
        p_schedule: payload.schedule.trim(),
        p_gym_location: payload.gymLocation.trim(),
        p_age_category: payload.ageCategory.trim(),
        p_description: payload.description.trim(),
        p_session_price: Math.max(0, Math.round(Number(payload.sessionPrice) || 0)),
        p_active: payload.active,
      });

      const created = mapTrainingGroupRow(data);
      if (error || !created) {
        return { ok: false, error: error?.message ?? 'Не вдалося створити групу.' };
      }
      this.trainingGroupsSignal.update((list) =>
        [...list, created].sort((a, b) => a.name.localeCompare(b.name, 'uk')),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося створити групу.') };
    }
  }

  async updateGroup(groupId: string, payload: TrainingGroupPayload): Promise<ActionResult> {
    if (!this.auth.canManageGroups()) {
      return { ok: false, error: 'Редагувати групи може лише Головний адмін.' };
    }
    if (!this.getGroupById(groupId)) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    const name = payload.name.trim();
    if (!name) {
      return { ok: false, error: 'Вкажіть назву групи.' };
    }
    const validCoachIds = new Set(this.coachesService.coaches().map((coach) => coach.id));
    const coachIds = Array.from(new Set(payload.coachIds)).filter((id) => validCoachIds.has(id));
    if (coachIds.length === 0) {
      return { ok: false, error: 'Закріпіть хоча б одного тренера за групою.' };
    }
    const validAthleteIds = new Set(this.athletesSignal().map((athlete) => athlete.id));
    const athleteIds = Array.from(new Set(payload.athleteIds)).filter((id) =>
      validAthleteIds.has(id),
    );

    try {
      const { data, error } = await this.supabase.client.rpc('save_training_group', {
        p_group_id: groupId,
        p_name: name,
        p_coach_ids: coachIds,
        p_athlete_ids: athleteIds,
        p_schedule: payload.schedule.trim(),
        p_gym_location: payload.gymLocation.trim(),
        p_age_category: payload.ageCategory.trim(),
        p_description: payload.description.trim(),
        p_session_price: Math.max(0, Math.round(Number(payload.sessionPrice) || 0)),
        p_active: payload.active,
      });

      const updated = mapTrainingGroupRow(data);
      if (error || !updated) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити групу.' };
      }
      this.trainingGroupsSignal.update((list) =>
        list
          .map((item) => (item.id === groupId ? updated : item))
          .sort((a, b) => a.name.localeCompare(b.name, 'uk')),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити групу.') };
    }
  }

  async toggleGroupActive(groupId: string): Promise<ActionResult> {
    if (!this.auth.canManageGroups()) {
      return { ok: false, error: 'Змінювати статус групи може лише Головний адмін.' };
    }
    const existing = this.getGroupById(groupId);
    if (!existing) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    const nextActive = !existing.active;
    try {
      const { error } = await this.supabase.client
        .from('training_groups')
        .update({ active: nextActive })
        .eq('id', groupId);
      if (error) {
        return { ok: false, error: error.message };
      }
      this.trainingGroupsSignal.update((list) =>
        list.map((item) => (item.id === groupId ? { ...item, active: nextActive } : item)),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося змінити статус групи.') };
    }
  }

  async deleteGroup(groupId: string): Promise<ActionResult> {
    if (!this.auth.canManageGroups()) {
      return { ok: false, error: 'Видаляти групи може лише Головний адмін.' };
    }
    try {
      const { error } = await this.supabase.client
        .from('training_groups')
        .delete()
        .eq('id', groupId);
      if (error) {
        return { ok: false, error: error.message };
      }
      this.trainingGroupsSignal.update((list) => list.filter((item) => item.id !== groupId));
      this.attendanceSessionsSignal.update((list) =>
        list.filter((session) => session.groupId !== groupId),
      );
      this.monthlyAmountsSignal.update((list) => list.filter((item) => item.groupId !== groupId));
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося видалити групу.') };
    }
  }

  // --- Attendance & Monthly Amounts ---

  async toggleAttendanceCell(
    groupId: string,
    month: string,
    slotNumber: number,
    athleteId: string,
    present: boolean,
  ): Promise<ActionResult> {
    const group = this.getGroupById(groupId);
    if (!group) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    if (!group.active) {
      return { ok: false, error: 'Неможливо відмічати присутність в архівній групі.' };
    }
    if (!this.auth.canMarkAttendanceForGroup(group)) {
      return {
        ok: false,
        error: 'Відмічати присутність можуть лише користувачі з відповідними правами доступу.',
      };
    }
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return { ok: false, error: 'Некоректний місяць табеля.' };
    }
    if (!this.auth.canMarkAttendanceInMonth(month)) {
      return {
        ok: false,
        error: 'Проставляти присутність дозволено лише за поточний місяць.',
      };
    }
    if (!Number.isInteger(slotNumber) || slotNumber < 1) {
      return { ok: false, error: 'Некоректний номер тренування.' };
    }
    const athlete = this.getAthleteById(athleteId);
    if (!athlete) {
      return { ok: false, error: 'Спортсмена не знайдено.' };
    }
    if (!this.auth.canViewAthleteInGroup(athlete)) {
      return {
        ok: false,
        error: 'Ви можете відмічати присутність лише для власних учнів.',
      };
    }
    const user = this.auth.currentUser();
    if (!user) {
      return { ok: false, error: 'Необхідно увійти в систему.' };
    }

    const updatedAt = new Date().toISOString();
    const existing = this.attendanceSessionsSignal().find(
      (session) =>
        session.groupId === groupId && session.month === month && session.slotNumber === slotNumber,
    );

    try {
      if (!existing) {
        if (!present) {
          return { ok: true };
        }
        const { data: sessionData, error: sessionError } = await this.supabase.client
          .from('attendance_sessions')
          .insert({
            group_id: groupId,
            month,
            slot_number: slotNumber,
            date: '',
            topic: '',
            marked_by_user_id: user.id,
            marked_by_name: user.name,
          })
          .select(
            'id, group_id, month, slot_number, date, topic, marked_by_user_id, marked_by_name, updated_at',
          )
          .single();

        if (sessionError || !isRecord(sessionData) || typeof sessionData['id'] !== 'string') {
          return {
            ok: false,
            error: sessionError?.message ?? 'Не вдалося створити запис тренування.',
          };
        }
        const sessionId = sessionData['id'];
        const { error: recError } = await this.supabase.client.from('attendance_records').upsert(
          {
            session_id: sessionId,
            athlete_id: athleteId,
            status: 'present',
            note: '',
          },
          { onConflict: 'session_id,athlete_id' },
        );
        if (recError) {
          await this.supabase.client.from('attendance_sessions').delete().eq('id', sessionId);
          return { ok: false, error: recError.message };
        }

        const created: AttendanceSession = {
          id: sessionId,
          groupId,
          month,
          slotNumber,
          date: '',
          topic: '',
          markedByUserId: user.id,
          markedByName: user.name,
          updatedAt:
            typeof sessionData['updated_at'] === 'string' ? sessionData['updated_at'] : updatedAt,
          records: [{ athleteId, status: 'present', note: '' }],
        };
        this.attendanceSessionsSignal.update((list) => [...list, created]);
        return { ok: true };
      }

      let nextRecords: AttendanceRecord[];
      if (present) {
        const hasExisting = existing.records.some((rec) => rec.athleteId === athleteId);
        nextRecords = hasExisting
          ? existing.records.map((rec) =>
              rec.athleteId === athleteId ? { ...rec, status: 'present' } : rec,
            )
          : [...existing.records, { athleteId, status: 'present', note: '' }];
      } else {
        nextRecords = existing.records.filter((rec) => rec.athleteId !== athleteId);
      }

      const hasAttended = nextRecords.some(
        (rec) => rec.status === 'present' || rec.status === 'late',
      );
      if (!hasAttended) {
        const { error } = await this.supabase.client
          .from('attendance_sessions')
          .delete()
          .eq('id', existing.id);
        if (error) {
          return { ok: false, error: error.message };
        }
        this.attendanceSessionsSignal.update((list) =>
          list.filter((session) => session.id !== existing.id),
        );
        return { ok: true };
      }

      if (present) {
        const { error: recError } = await this.supabase.client.from('attendance_records').upsert(
          {
            session_id: existing.id,
            athlete_id: athleteId,
            status: 'present',
            note: existing.records.find((r) => r.athleteId === athleteId)?.note ?? '',
          },
          { onConflict: 'session_id,athlete_id' },
        );
        if (recError) {
          return { ok: false, error: recError.message };
        }
      } else {
        const { error: recError } = await this.supabase.client
          .from('attendance_records')
          .delete()
          .eq('session_id', existing.id)
          .eq('athlete_id', athleteId);
        if (recError) {
          return { ok: false, error: recError.message };
        }
      }

      const { error: updError } = await this.supabase.client
        .from('attendance_sessions')
        .update({
          marked_by_user_id: user.id,
          marked_by_name: user.name,
        })
        .eq('id', existing.id);
      if (updError) {
        return { ok: false, error: updError.message };
      }

      const updatedSession: AttendanceSession = {
        ...existing,
        markedByUserId: user.id,
        markedByName: user.name,
        updatedAt,
        records: nextRecords,
      };
      this.attendanceSessionsSignal.update((list) =>
        list.map((session) => (session.id === existing.id ? updatedSession : session)),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити відвідуваність.') };
    }
  }

  async toggleAttendanceColumn(
    groupId: string,
    month: string,
    slotNumber: number,
    selectAll: boolean,
  ): Promise<ActionResult> {
    const group = this.getGroupById(groupId);
    if (!group) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    if (!group.active) {
      return { ok: false, error: 'Неможливо відмічати присутність в архівній групі.' };
    }
    if (!this.auth.canMarkAttendanceForGroup(group)) {
      return {
        ok: false,
        error: 'Відмічати присутність можуть лише користувачі з відповідними правами доступу.',
      };
    }
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return { ok: false, error: 'Некоректний місяць табеля.' };
    }
    if (!this.auth.canMarkAttendanceInMonth(month)) {
      return {
        ok: false,
        error: 'Проставляти присутність дозволено лише за поточний місяць.',
      };
    }
    if (!Number.isInteger(slotNumber) || slotNumber < 1) {
      return { ok: false, error: 'Некоректний номер тренування.' };
    }
    const user = this.auth.currentUser();
    if (!user) {
      return { ok: false, error: 'Необхідно увійти в систему.' };
    }

    const targetAthleteIds = group.athleteIds.filter((athleteId) => {
      const athlete = this.getAthleteById(athleteId);
      return Boolean(athlete && this.auth.canViewAthleteInGroup(athlete));
    });
    const targetSet = new Set(targetAthleteIds);
    const updatedAt = new Date().toISOString();
    const existing = this.attendanceSessionsSignal().find(
      (session) =>
        session.groupId === groupId && session.month === month && session.slotNumber === slotNumber,
    );

    try {
      if (!selectAll) {
        if (!existing) {
          return { ok: true };
        }
        const remainingRecords = existing.records.filter((rec) => !targetSet.has(rec.athleteId));
        const hasAttended = remainingRecords.some(
          (rec) => rec.status === 'present' || rec.status === 'late',
        );
        if (!hasAttended) {
          const { error } = await this.supabase.client
            .from('attendance_sessions')
            .delete()
            .eq('id', existing.id);
          if (error) {
            return { ok: false, error: error.message };
          }
          this.attendanceSessionsSignal.update((list) =>
            list.filter((session) => session.id !== existing.id),
          );
          return { ok: true };
        }

        if (targetAthleteIds.length > 0) {
          const { error: delErr } = await this.supabase.client
            .from('attendance_records')
            .delete()
            .eq('session_id', existing.id)
            .in('athlete_id', targetAthleteIds);
          if (delErr) {
            return { ok: false, error: delErr.message };
          }
        }
        const { error: updErr } = await this.supabase.client
          .from('attendance_sessions')
          .update({ marked_by_user_id: user.id, marked_by_name: user.name })
          .eq('id', existing.id);
        if (updErr) {
          return { ok: false, error: updErr.message };
        }

        this.attendanceSessionsSignal.update((list) =>
          list.map((session) =>
            session.id === existing.id
              ? {
                  ...session,
                  markedByUserId: user.id,
                  markedByName: user.name,
                  updatedAt,
                  records: remainingRecords,
                }
              : session,
          ),
        );
        return { ok: true };
      }

      if (targetAthleteIds.length === 0) {
        return { ok: true };
      }

      const targetRecords: AttendanceRecord[] = targetAthleteIds.map((athleteId) => ({
        athleteId,
        status: 'present',
        note: '',
      }));

      if (existing) {
        const { error: recErr } = await this.supabase.client.from('attendance_records').upsert(
          targetRecords.map((rec) => ({
            session_id: existing.id,
            athlete_id: rec.athleteId,
            status: rec.status,
            note: rec.note,
          })),
          { onConflict: 'session_id,athlete_id' },
        );
        if (recErr) {
          return { ok: false, error: recErr.message };
        }
        const { error: updErr } = await this.supabase.client
          .from('attendance_sessions')
          .update({ marked_by_user_id: user.id, marked_by_name: user.name })
          .eq('id', existing.id);
        if (updErr) {
          return { ok: false, error: updErr.message };
        }
        const preservedRecords = existing.records.filter((rec) => !targetSet.has(rec.athleteId));
        this.attendanceSessionsSignal.update((list) =>
          list.map((session) =>
            session.id === existing.id
              ? {
                  ...session,
                  markedByUserId: user.id,
                  markedByName: user.name,
                  updatedAt,
                  records: [...preservedRecords, ...targetRecords],
                }
              : session,
          ),
        );
        return { ok: true };
      }

      const { data: sessionData, error: sessionError } = await this.supabase.client
        .from('attendance_sessions')
        .insert({
          group_id: groupId,
          month,
          slot_number: slotNumber,
          date: '',
          topic: '',
          marked_by_user_id: user.id,
          marked_by_name: user.name,
        })
        .select(
          'id, group_id, month, slot_number, date, topic, marked_by_user_id, marked_by_name, updated_at',
        )
        .single();

      if (sessionError || !isRecord(sessionData) || typeof sessionData['id'] !== 'string') {
        return {
          ok: false,
          error: sessionError?.message ?? 'Не вдалося створити запис тренування.',
        };
      }
      const sessionId = sessionData['id'];
      const { error: recErr } = await this.supabase.client.from('attendance_records').upsert(
        targetRecords.map((rec) => ({
          session_id: sessionId,
          athlete_id: rec.athleteId,
          status: rec.status,
          note: rec.note,
        })),
        { onConflict: 'session_id,athlete_id' },
      );
      if (recErr) {
        await this.supabase.client.from('attendance_sessions').delete().eq('id', sessionId);
        return { ok: false, error: recErr.message };
      }

      const created: AttendanceSession = {
        id: sessionId,
        groupId,
        month,
        slotNumber,
        date: '',
        topic: '',
        markedByUserId: user.id,
        markedByName: user.name,
        updatedAt:
          typeof sessionData['updated_at'] === 'string' ? sessionData['updated_at'] : updatedAt,
        records: targetRecords,
      };
      this.attendanceSessionsSignal.update((list) => [...list, created]);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити відвідуваність.') };
    }
  }

  async setAttendanceSlotDate(
    groupId: string,
    month: string,
    slotNumber: number,
    date: string,
  ): Promise<ActionResult> {
    const group = this.getGroupById(groupId);
    if (!group) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    if (!group.active || !this.auth.canMarkAttendanceForGroup(group, month)) {
      return { ok: false, error: 'Недостатньо прав для зміни дати тренування.' };
    }
    const existing = this.attendanceSessionsSignal().find(
      (session) =>
        session.groupId === groupId && session.month === month && session.slotNumber === slotNumber,
    );
    if (!existing) {
      return { ok: true };
    }
    const trimmedDate = date.trim();
    try {
      const { error } = await this.supabase.client
        .from('attendance_sessions')
        .update({ date: trimmedDate })
        .eq('id', existing.id);
      if (error) {
        return { ok: false, error: error.message };
      }
      this.attendanceSessionsSignal.update((list) =>
        list.map((session) =>
          session.id === existing.id
            ? { ...session, date: trimmedDate, updatedAt: new Date().toISOString() }
            : session,
        ),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити дату тренування.') };
    }
  }

  async setMonthlyAthleteAmount(
    groupId: string,
    month: string,
    athleteId: string,
    amount: number | null,
  ): Promise<ActionResult> {
    const group = this.getGroupById(groupId);
    if (!group) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    if (!group.active) {
      return { ok: false, error: 'Неможливо змінювати суму в архівній групі.' };
    }
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return { ok: false, error: 'Некоректний місяць табеля.' };
    }
    if (!this.auth.canEditAttendanceAmounts(group, month)) {
      return {
        ok: false,
        error: 'Недостатньо прав для ручного редагування сум за цей період.',
      };
    }
    const athlete = this.getAthleteById(athleteId);
    if (!athlete || !this.auth.canViewAthleteInGroup(athlete)) {
      return {
        ok: false,
        error: 'Недостатньо прав для зміни суми цього спортсмена.',
      };
    }
    if (amount !== null && (Number.isNaN(amount) || amount < 0)) {
      return { ok: false, error: 'Сума не може бути відʼємною.' };
    }

    try {
      if (amount === null) {
        const { error } = await this.supabase.client
          .from('monthly_athlete_amounts')
          .delete()
          .eq('group_id', groupId)
          .eq('month', month)
          .eq('athlete_id', athleteId);
        if (error) {
          return { ok: false, error: error.message };
        }
        this.monthlyAmountsSignal.update((list) =>
          list.filter(
            (item) =>
              !(item.groupId === groupId && item.month === month && item.athleteId === athleteId),
          ),
        );
        return { ok: true };
      }

      const rounded = Math.round(amount);
      const { error } = await this.supabase.client.from('monthly_athlete_amounts').upsert(
        {
          group_id: groupId,
          month,
          athlete_id: athleteId,
          amount: rounded,
        },
        { onConflict: 'group_id,month,athlete_id' },
      );
      if (error) {
        return { ok: false, error: error.message };
      }
      const nextItem: MonthlyAthleteAmount = {
        groupId,
        month,
        athleteId,
        amount: rounded,
      };
      this.monthlyAmountsSignal.update((list) => [
        ...list.filter(
          (item) =>
            !(item.groupId === groupId && item.month === month && item.athleteId === athleteId),
        ),
        nextItem,
      ]);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося зберегти суму.') };
    }
  }

  async saveAttendanceSession(payload: SaveAttendanceSessionPayload): Promise<ActionResult> {
    const group = this.getGroupById(payload.groupId);
    if (!group) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    if (!group.active) {
      return { ok: false, error: 'Неможливо відмічати присутність в архівній групі.' };
    }
    if (!this.auth.canMarkAttendanceForGroup(group)) {
      return {
        ok: false,
        error: 'Відмічати присутність можуть лише закріплені за групою тренери або Головний адмін.',
      };
    }
    const date = payload.date.trim();
    const month =
      payload.month && /^\d{4}-\d{2}$/.test(payload.month)
        ? payload.month
        : /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date.slice(0, 7)
          : '';
    if (!month) {
      return { ok: false, error: 'Вкажіть коректну дату або місяць тренування.' };
    }
    if (!this.auth.canMarkAttendanceInMonth(month)) {
      return {
        ok: false,
        error: 'Проставляти присутність дозволено лише за поточний місяць.',
      };
    }
    const dedupMap = new Map<string, AttendanceRecord>();
    for (const record of payload.records) {
      const athlete = this.getAthleteById(record.athleteId);
      if (!athlete || !this.auth.canViewAthleteInGroup(athlete)) {
        return {
          ok: false,
          error: 'Ви можете відмічати присутність лише для власних учнів.',
        };
      }
      dedupMap.set(record.athleteId, {
        athleteId: record.athleteId,
        status: record.status,
        note: record.note.trim(),
      });
    }
    const records = Array.from(dedupMap.values());
    if (records.length === 0) {
      return { ok: false, error: 'У групі немає спортсменів для відмітки присутності.' };
    }
    const user = this.auth.currentUser();
    if (!user) {
      return { ok: false, error: 'Необхідно увійти в систему.' };
    }
    const updatedAt = new Date().toISOString();
    const topic = payload.topic.trim();

    const existing = this.attendanceSessionsSignal().find((session) => {
      if (session.groupId !== payload.groupId || session.month !== month) {
        return false;
      }
      if (payload.slotNumber !== undefined) {
        return session.slotNumber === payload.slotNumber;
      }
      return Boolean(date && session.date === date);
    });

    try {
      if (existing) {
        const nextDate = date || existing.date;
        const { error: updErr } = await this.supabase.client
          .from('attendance_sessions')
          .update({
            date: nextDate,
            topic,
            marked_by_user_id: user.id,
            marked_by_name: user.name,
          })
          .eq('id', existing.id);
        if (updErr) {
          return { ok: false, error: updErr.message };
        }
        const { error: recErr } = await this.supabase.client.from('attendance_records').upsert(
          records.map((rec) => ({
            session_id: existing.id,
            athlete_id: rec.athleteId,
            status: rec.status,
            note: rec.note,
          })),
          { onConflict: 'session_id,athlete_id' },
        );
        if (recErr) {
          return { ok: false, error: recErr.message };
        }
        const updatedSession: AttendanceSession = {
          ...existing,
          date: nextDate,
          topic,
          markedByUserId: user.id,
          markedByName: user.name,
          updatedAt,
          records,
        };
        this.attendanceSessionsSignal.update((list) =>
          list.map((session) => (session.id === existing.id ? updatedSession : session)),
        );
        return { ok: true };
      }

      const existingMonthSlots = this.attendanceSessionsSignal()
        .filter((s) => s.groupId === payload.groupId && s.month === month)
        .map((s) => s.slotNumber);
      const nextSlot =
        payload.slotNumber ??
        (existingMonthSlots.length > 0 ? Math.max(...existingMonthSlots) + 1 : 1);

      const { data: sessionData, error: sessionError } = await this.supabase.client
        .from('attendance_sessions')
        .insert({
          group_id: payload.groupId,
          month,
          slot_number: nextSlot,
          date,
          topic,
          marked_by_user_id: user.id,
          marked_by_name: user.name,
        })
        .select(
          'id, group_id, month, slot_number, date, topic, marked_by_user_id, marked_by_name, updated_at',
        )
        .single();

      if (sessionError || !isRecord(sessionData) || typeof sessionData['id'] !== 'string') {
        return {
          ok: false,
          error: sessionError?.message ?? 'Не вдалося зберегти тренування.',
        };
      }
      const sessionId = sessionData['id'];
      const { error: recErr } = await this.supabase.client.from('attendance_records').upsert(
        records.map((rec) => ({
          session_id: sessionId,
          athlete_id: rec.athleteId,
          status: rec.status,
          note: rec.note,
        })),
        { onConflict: 'session_id,athlete_id' },
      );
      if (recErr) {
        await this.supabase.client.from('attendance_sessions').delete().eq('id', sessionId);
        return { ok: false, error: recErr.message };
      }

      const created: AttendanceSession = {
        id: sessionId,
        groupId: payload.groupId,
        month,
        slotNumber: nextSlot,
        date,
        topic,
        markedByUserId: user.id,
        markedByName: user.name,
        updatedAt:
          typeof sessionData['updated_at'] === 'string' ? sessionData['updated_at'] : updatedAt,
        records,
      };
      this.attendanceSessionsSignal.update((list) => [created, ...list]);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося зберегти тренування.') };
    }
  }

  async deleteAttendanceSession(sessionId: string): Promise<ActionResult> {
    const existing = this.attendanceSessionsSignal().find((session) => session.id === sessionId);
    if (!existing) {
      return { ok: false, error: 'Запис тренування не знайдено.' };
    }
    const group = this.getGroupById(existing.groupId);
    if (!group) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    if (!this.auth.canMarkAttendanceForGroup(group, existing.month)) {
      return {
        ok: false,
        error: 'Недостатньо прав для видалення запису присутності за цей період.',
      };
    }
    try {
      const { error } = await this.supabase.client
        .from('attendance_sessions')
        .delete()
        .eq('id', sessionId);
      if (error) {
        return { ok: false, error: error.message };
      }
      this.attendanceSessionsSignal.update((list) =>
        list.filter((session) => session.id !== sessionId),
      );
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: extractErrorMessage(err, 'Не вдалося видалити запис тренування.'),
      };
    }
  }

  // --- RBAC Management (Head Admin only) ---

  async addRoleModel(payload: RoleModelPayload): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування моделями доступу доступне лише Головному адміну.' };
    }
    const name = payload.name.trim();
    if (name.length < 2) {
      return { ok: false, error: 'Вкажіть назву моделі керування (щонайменше 2 символи).' };
    }
    return this.rbacStore.createRoleModel(payload);
  }

  async updateRoleModel(roleModelId: string, payload: RoleModelPayload): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування моделями доступу доступне лише Головному адміну.' };
    }
    if (!this.rbacStore.getRoleModelById(roleModelId)) {
      return { ok: false, error: 'Модель керування не знайдено.' };
    }
    const name = payload.name.trim();
    if (name.length < 2) {
      return { ok: false, error: 'Вкажіть назву моделі керування (щонайменше 2 символи).' };
    }
    return this.rbacStore.updateRoleModel(roleModelId, payload);
  }

  async duplicateRoleModel(roleModelId: string): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування моделями доступу доступне лише Головному адміну.' };
    }
    const existing = this.rbacStore.getRoleModelById(roleModelId);
    if (!existing) {
      return { ok: false, error: 'Модель керування не знайдено.' };
    }
    return this.rbacStore.createRoleModel({
      name: `${existing.name} (копія)`,
      description: existing.description,
      permissions: existing.permissions,
    });
  }

  async deleteRoleModel(roleModelId: string): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування моделями доступу доступне лише Головному адміну.' };
    }
    const existing = this.rbacStore.getRoleModelById(roleModelId);
    if (!existing) {
      return { ok: false, error: 'Модель керування не знайдено.' };
    }
    if (existing.systemDefault) {
      return { ok: false, error: 'Системну модель керування не можна видалити.' };
    }
    const assignedCount = this.rbacStore.getAssignedUsersCount(roleModelId);
    if (assignedCount > 0) {
      return {
        ok: false,
        error: `Неможливо видалити модель: її призначено користувачам (${assignedCount}). Спочатку переведіть їх на іншу модель.`,
      };
    }
    return this.rbacStore.deleteRoleModel(roleModelId);
  }

  async addUserAccount(payload: UserAccountPayload): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування користувачами доступне лише Головному адміну.' };
    }
    const name = payload.name.trim();
    if (name.length < 2) {
      return { ok: false, error: 'Вкажіть ПІБ користувача (щонайменше 2 символи).' };
    }
    const email = payload.email.trim().toLowerCase();
    if (!email.includes('@')) {
      return { ok: false, error: 'Вкажіть коректний email.' };
    }
    if (this.rbacStore.getUserAccountByEmail(email)) {
      return { ok: false, error: 'Користувач із таким email уже існує.' };
    }
    const password = payload.password ?? '';
    if (password.length < 6) {
      return { ok: false, error: 'Пароль має містити щонайменше 6 символів.' };
    }
    if (!this.rbacStore.getRoleModelById(payload.roleModelId)) {
      return { ok: false, error: 'Обрану модель керування не знайдено.' };
    }
    if (payload.coachId && !this.getCoachById(payload.coachId)) {
      return { ok: false, error: 'Обраного тренера не знайдено.' };
    }
    return this.rbacStore.createUserAccount({
      ...payload,
      email,
      password,
      name,
      title: payload.title.trim() || 'Співробітник',
    });
  }

  async updateUserAccount(accountId: string, payload: UserAccountPayload): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування користувачами доступне лише Головному адміну.' };
    }
    const existing = this.rbacStore.getUserAccountById(accountId);
    if (!existing) {
      return { ok: false, error: 'Користувача не знайдено.' };
    }
    if (existing.isHeadAdmin) {
      return { ok: false, error: 'Обліковий запис Головного адміна захищено від змін.' };
    }
    const name = payload.name.trim();
    if (name.length < 2) {
      return { ok: false, error: 'Вкажіть ПІБ користувача (щонайменше 2 символи).' };
    }
    const email = payload.email.trim().toLowerCase();
    if (!email.includes('@')) {
      return { ok: false, error: 'Вкажіть коректний email.' };
    }
    const emailOwner = this.rbacStore.getUserAccountByEmail(email);
    if (emailOwner && emailOwner.id !== accountId) {
      return { ok: false, error: 'Цей email уже використовується іншим користувачем.' };
    }
    const password = payload.password ?? '';
    if (password.length > 0 && password.length < 6) {
      return { ok: false, error: 'Пароль має містити щонайменше 6 символів.' };
    }
    if (!this.rbacStore.getRoleModelById(payload.roleModelId)) {
      return { ok: false, error: 'Обрану модель керування не знайдено.' };
    }
    if (payload.coachId && !this.getCoachById(payload.coachId)) {
      return { ok: false, error: 'Обраного тренера не знайдено.' };
    }
    return this.rbacStore.updateUserAccount(accountId, {
      ...payload,
      email,
      password,
      name,
      title: payload.title.trim() || existing.title,
    });
  }

  async assignUserRoleModel(accountId: string, roleModelId: string): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Призначати моделі керування може лише Головний адмін.' };
    }
    const existing = this.rbacStore.getUserAccountById(accountId);
    if (!existing) {
      return { ok: false, error: 'Користувача не знайдено.' };
    }
    if (existing.isHeadAdmin) {
      return { ok: false, error: 'Головний адмін завжди має повний доступ.' };
    }
    if (!this.rbacStore.getRoleModelById(roleModelId)) {
      return { ok: false, error: 'Обрану модель керування не знайдено.' };
    }
    return this.rbacStore.updateUserProfileFields(accountId, { role_model_id: roleModelId });
  }

  async toggleUserAccountActive(accountId: string): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керувати статусом користувачів може лише Головний адмін.' };
    }
    const existing = this.rbacStore.getUserAccountById(accountId);
    if (!existing) {
      return { ok: false, error: 'Користувача не знайдено.' };
    }
    if (existing.isHeadAdmin) {
      return { ok: false, error: 'Неможливо деактивувати Головного адміна.' };
    }
    return this.rbacStore.updateUserProfileFields(accountId, { active: !existing.active });
  }

  async deleteUserAccount(accountId: string): Promise<ActionResult> {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Видаляти користувачів може лише Головний адмін.' };
    }
    const existing = this.rbacStore.getUserAccountById(accountId);
    if (!existing) {
      return { ok: false, error: 'Користувача не знайдено.' };
    }
    if (existing.isHeadAdmin) {
      return { ok: false, error: 'Неможливо видалити Головного адміна.' };
    }
    return this.rbacStore.deleteUserAccount(accountId);
  }
}
