import { computed, inject, Injectable, signal } from '@angular/core';

import { createEmptyCrmState, CURRENT_SCHEMA_VERSION } from '../data/seed-data';
import { BeltRank, getNextBeltRank } from '../models/belt.model';
import {
  ActionResult,
  ApplicationStatus,
  Athlete,
  AttendanceRecord,
  AttendanceSession,
  AttestationCandidate,
  AttestationOutcome,
  AttestationSession,
  Coach,
  Competition,
  CompetitionDiscipline,
  CompetitionPlacement,
  CompetitionResult,
  CrmState,
  MonthlyAthleteAmount,
  TournamentApplication,
  TrainingGroup,
} from '../models/crm.models';
import { ALL_SEASONS } from '../utils/scoring.util';
import { AuthService } from './auth.service';
import { CoachPayload, CoachesService } from './coaches.service';
import {
  RbacStoreService,
  RoleModelPayload,
  UserAccountPayload,
} from './rbac-store.service';

export type { CoachPayload } from './coaches.service';

const CRM_STATE_STORAGE_KEY = 'sonsukwon_crm_state_v2';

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

function isValidCrmState(value: unknown): value is CrmState {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('version' in value) ||
    !('seasons' in value) ||
    !('coaches' in value) ||
    !('athletes' in value) ||
    !('competitions' in value) ||
    !('results' in value) ||
    !('applications' in value) ||
    !('attestationSessions' in value) ||
    !('attestationCandidates' in value) ||
    !('seasonApprovals' in value) ||
    !('trainingGroups' in value) ||
    !('attendanceSessions' in value) ||
    !('monthlyAmounts' in value)
  ) {
    return false;
  }
  return (
    value.version === CURRENT_SCHEMA_VERSION &&
    Array.isArray(value.seasons) &&
    Array.isArray(value.coaches) &&
    Array.isArray(value.athletes) &&
    Array.isArray(value.competitions) &&
    Array.isArray(value.results) &&
    Array.isArray(value.applications) &&
    Array.isArray(value.attestationSessions) &&
    Array.isArray(value.attestationCandidates) &&
    Array.isArray(value.seasonApprovals) &&
    Array.isArray(value.trainingGroups) &&
    Array.isArray(value.attendanceSessions) &&
    Array.isArray(value.monthlyAmounts)
  );
}

function loadState(): CrmState {
  try {
    if (typeof localStorage === 'undefined') {
      return createEmptyCrmState();
    }
    const raw = localStorage.getItem(CRM_STATE_STORAGE_KEY);
    if (!raw) {
      return createEmptyCrmState();
    }
    const parsed: unknown = JSON.parse(raw);
    return isValidCrmState(parsed) ? parsed : createEmptyCrmState();
  } catch {
    return createEmptyCrmState();
  }
}

function generateId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}

@Injectable({ providedIn: 'root' })
export class CrmStoreService {
  private readonly auth = inject(AuthService);
  private readonly coachesService = inject(CoachesService);
  private readonly rbacStore = inject(RbacStoreService);
  private readonly stateSignal = signal<CrmState>(loadState());
  private readonly selectedSeasonSignal = signal<string>(
    this.stateSignal().seasons[0] ?? '2026–2027',
  );

  readonly coaches = this.coachesService.coaches;
  readonly activeCoaches = this.coachesService.activeCoaches;
  readonly athletes = computed(() => this.stateSignal().athletes);
  readonly competitions = computed(() => this.stateSignal().competitions);
  readonly results = computed(() => this.stateSignal().results);
  readonly applications = computed(() => this.stateSignal().applications);
  readonly attestationSessions = computed(() => this.stateSignal().attestationSessions);
  readonly attestationCandidates = computed(() => this.stateSignal().attestationCandidates);
  readonly seasonApprovals = computed(() => this.stateSignal().seasonApprovals);
  readonly trainingGroups = computed(() => this.stateSignal().trainingGroups);
  readonly activeTrainingGroups = computed(() =>
    this.stateSignal().trainingGroups.filter((group) => group.active),
  );
  readonly attendanceSessions = computed(() => this.stateSignal().attendanceSessions);
  readonly monthlyAmounts = computed(() => this.stateSignal().monthlyAmounts);
  readonly seasons = computed(() => this.stateSignal().seasons);
  readonly selectedSeason = this.selectedSeasonSignal.asReadonly();

  readonly pendingApplicationsCount = computed(
    () => this.stateSignal().applications.filter((app) => app.status === 'pending').length,
  );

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
    return this.stateSignal().athletes.find((athlete) => athlete.id === athleteId);
  }

  getCompetitionById(competitionId: string): Competition | undefined {
    return this.stateSignal().competitions.find((comp) => comp.id === competitionId);
  }

  getGroupById(groupId: string): TrainingGroup | undefined {
    return this.stateSignal().trainingGroups.find((group) => group.id === groupId);
  }

  addAthlete(payload: AthletePayload): ActionResult {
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
    const newAthlete: Athlete = {
      id: generateId('ath'),
      fullName,
      birthDate: payload.birthDate,
      weightKg,
      beltRank,
      coachId,
      active: payload.active,
      phone: payload.phone.trim(),
      notes: payload.notes.trim(),
    };
    this.updateState((state) => ({
      ...state,
      athletes: [...state.athletes, newAthlete],
    }));
    return { ok: true };
  }

  updateAthlete(athleteId: string, payload: AthletePayload): ActionResult {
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
    const updated: Athlete = {
      ...existing,
      fullName,
      birthDate: payload.birthDate,
      weightKg,
      beltRank: canChangeBelt ? payload.beltRank : existing.beltRank,
      coachId: nextCoachId,
      active: payload.active,
      phone: payload.phone.trim(),
      notes: payload.notes.trim(),
    };
    this.updateState((state) => ({
      ...state,
      athletes: state.athletes.map((item) => (item.id === athleteId ? updated : item)),
    }));
    return { ok: true };
  }

  deleteAthlete(athleteId: string): ActionResult {
    if (!this.auth.canDeleteAthlete()) {
      return { ok: false, error: 'Видаляти спортсменів може лише Головний адмін.' };
    }
    this.updateState((state) => ({
      ...state,
      athletes: state.athletes.filter((item) => item.id !== athleteId),
      results: state.results.filter((res) => res.athleteId !== athleteId),
      applications: state.applications.filter((app) => app.athleteId !== athleteId),
      attestationCandidates: state.attestationCandidates.filter(
        (cand) => cand.athleteId !== athleteId,
      ),
      seasonApprovals: state.seasonApprovals.filter((appr) => appr.athleteId !== athleteId),
      trainingGroups: state.trainingGroups.map((group) => ({
        ...group,
        athleteIds: group.athleteIds.filter((id) => id !== athleteId),
      })),
      attendanceSessions: state.attendanceSessions
        .map((session) => ({
          ...session,
          records: session.records.filter((record) => record.athleteId !== athleteId),
        }))
        .filter((session) => session.records.length > 0),
      monthlyAmounts: state.monthlyAmounts.filter((item) => item.athleteId !== athleteId),
    }));
    return { ok: true };
  }

  addCoach(payload: CoachPayload): Promise<ActionResult> {
    return this.coachesService.createCoach(payload);
  }

  updateCoach(coachId: string, payload: CoachPayload): Promise<ActionResult> {
    return this.coachesService.updateCoach(coachId, payload);
  }

  deleteCoach(coachId: string): Promise<ActionResult> {
    return this.coachesService.deleteCoach(coachId);
  }

  addCompetition(payload: CompetitionPayload): ActionResult {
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
    const newCompetition: Competition = {
      id: generateId('comp'),
      name,
      season: payload.season,
      startDate: payload.startDate,
      endDate: payload.endDate,
      location: payload.location.trim(),
      level: payload.level,
      registrationDeadline: payload.registrationDeadline,
      status: payload.status,
      description: payload.description.trim(),
    };
    this.updateState((state) => ({
      ...state,
      seasons: state.seasons.includes(payload.season)
        ? state.seasons
        : [payload.season, ...state.seasons],
      competitions: [newCompetition, ...state.competitions],
    }));
    return { ok: true };
  }

  updateCompetition(competitionId: string, payload: CompetitionPayload): ActionResult {
    if (!this.auth.canManageCompetitions()) {
      return { ok: false, error: 'Редагувати змагання може лише Головний адмін.' };
    }
    const existing = this.getCompetitionById(competitionId);
    if (!existing) {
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
    const updated: Competition = {
      ...existing,
      name,
      season: payload.season,
      startDate: payload.startDate,
      endDate: payload.endDate,
      location: payload.location.trim(),
      level: payload.level,
      registrationDeadline: payload.registrationDeadline,
      status: payload.status,
      description: payload.description.trim(),
    };
    this.updateState((state) => ({
      ...state,
      seasons: state.seasons.includes(payload.season)
        ? state.seasons
        : [payload.season, ...state.seasons],
      competitions: state.competitions.map((item) =>
        item.id === competitionId ? updated : item,
      ),
    }));
    return { ok: true };
  }

  addResult(payload: ResultPayload): ActionResult {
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
    const newResult: CompetitionResult = {
      id: generateId('res'),
      competitionId: payload.competitionId,
      athleteId: payload.athleteId,
      discipline: payload.discipline,
      placement: payload.placement,
      categoryAthletesCount,
      categoryLabel: payload.categoryLabel.trim(),
    };
    this.updateState((state) => ({
      ...state,
      results: [...state.results, newResult],
    }));
    return { ok: true };
  }

  updateResult(resultId: string, payload: ResultPayload): ActionResult {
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
    this.updateState((state) => ({
      ...state,
      results: state.results.map((item) =>
        item.id === resultId
          ? {
              ...item,
              athleteId: payload.athleteId,
              discipline: payload.discipline,
              placement: payload.placement,
              categoryAthletesCount,
              categoryLabel: payload.categoryLabel.trim(),
            }
          : item,
      ),
    }));
    return { ok: true };
  }

  deleteResult(resultId: string): ActionResult {
    if (!this.auth.canManageCompetitionResults()) {
      return { ok: false, error: 'Недостатньо прав для видалення результатів змагань.' };
    }
    this.updateState((state) => ({
      ...state,
      results: state.results.filter((item) => item.id !== resultId),
    }));
    return { ok: true };
  }

  submitApplication(payload: ApplicationPayload): ActionResult {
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
    const duplicate = this.stateSignal().applications.some(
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
    const newApplication: TournamentApplication = {
      id: generateId('app'),
      competitionId: payload.competitionId,
      athleteId: payload.athleteId,
      submittedByCoachId: user.coachId,
      submittedByName: user.name,
      disciplines: [...payload.disciplines],
      weightKg,
      status: this.auth.canApproveApplications() ? 'approved' : 'pending',
      comment: payload.comment.trim(),
      createdAt: new Date().toISOString(),
    };
    this.updateState((state) => ({
      ...state,
      applications: [newApplication, ...state.applications],
    }));
    return { ok: true };
  }

  updateApplicationStatus(applicationId: string, status: ApplicationStatus): ActionResult {
    if (!this.auth.canApproveApplications()) {
      return { ok: false, error: 'Змінювати статус заявки може лише Головний адмін.' };
    }
    this.updateState((state) => ({
      ...state,
      applications: state.applications.map((item) =>
        item.id === applicationId ? { ...item, status } : item,
      ),
    }));
    return { ok: true };
  }

  withdrawApplication(applicationId: string): ActionResult {
    const existing = this.stateSignal().applications.find((item) => item.id === applicationId);
    if (!existing) {
      return { ok: false, error: 'Заявку не знайдено.' };
    }
    const athlete = this.getAthleteById(existing.athleteId);
    if (!this.auth.canWithdrawApplication(existing, athlete)) {
      return { ok: false, error: 'Недостатньо прав для відкликання цієї заявки.' };
    }
    this.updateState((state) => ({
      ...state,
      applications: state.applications.filter((item) => item.id !== applicationId),
    }));
    return { ok: true };
  }

  addAttestationSession(payload: AttestationSessionPayload): ActionResult {
    if (!this.auth.canManageAttestationSessions()) {
      return { ok: false, error: 'Створювати сесії атестації може лише Головний адмін.' };
    }
    const newSession: AttestationSession = {
      id: generateId('att-sess'),
      title: payload.title.trim(),
      date: payload.date,
      location: payload.location.trim(),
      examiner: payload.examiner.trim(),
      status: payload.status,
    };
    this.updateState((state) => ({
      ...state,
      attestationSessions: [newSession, ...state.attestationSessions],
    }));
    return { ok: true };
  }

  updateAttestationSessionStatus(
    sessionId: string,
    status: AttestationSession['status'],
  ): ActionResult {
    if (!this.auth.canManageAttestationSessions()) {
      return { ok: false, error: 'Змінювати статус атестації може лише Головний адмін.' };
    }
    this.updateState((state) => ({
      ...state,
      attestationSessions: state.attestationSessions.map((item) =>
        item.id === sessionId ? { ...item, status } : item,
      ),
    }));
    return { ok: true };
  }

  addAttestationCandidate(sessionId: string, athleteId: string, notes: string): ActionResult {
    const session = this.stateSignal().attestationSessions.find((item) => item.id === sessionId);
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
    const alreadyExists = this.stateSignal().attestationCandidates.some(
      (item) => item.sessionId === sessionId && item.athleteId === athleteId,
    );
    if (alreadyExists) {
      return { ok: false, error: 'Цей спортсмен уже доданий до обраної сесії атестації.' };
    }
    const newCandidate: AttestationCandidate = {
      id: generateId('cand'),
      sessionId,
      athleteId,
      currentBelt: athlete.beltRank,
      targetBelt,
      outcome: 'registered',
      beltApplied: false,
      notes: notes.trim(),
    };
    this.updateState((state) => ({
      ...state,
      attestationCandidates: [...state.attestationCandidates, newCandidate],
    }));
    return { ok: true };
  }

  setAttestationOutcome(candidateId: string, outcome: AttestationOutcome): ActionResult {
    if (!this.auth.canEvaluateAttestation()) {
      return {
        ok: false,
        error: 'Оцінювати атестацію та присвоювати пояси може лише Головний адмін.',
      };
    }
    const candidate = this.stateSignal().attestationCandidates.find(
      (item) => item.id === candidateId,
    );
    if (!candidate) {
      return { ok: false, error: 'Запис кандидата не знайдено.' };
    }

    this.updateState((state) => {
      let updatedAthletes = state.athletes;
      let beltApplied = candidate.beltApplied;

      if (outcome === 'passed' && !candidate.beltApplied) {
        updatedAthletes = state.athletes.map((athlete) =>
          athlete.id === candidate.athleteId
            ? { ...athlete, beltRank: candidate.targetBelt }
            : athlete,
        );
        beltApplied = true;
      } else if (outcome !== 'passed' && candidate.beltApplied) {
        updatedAthletes = state.athletes.map((athlete) =>
          athlete.id === candidate.athleteId && athlete.beltRank === candidate.targetBelt
            ? { ...athlete, beltRank: candidate.currentBelt }
            : athlete,
        );
        beltApplied = false;
      }

      return {
        ...state,
        athletes: updatedAthletes,
        attestationCandidates: state.attestationCandidates.map((item) =>
          item.id === candidateId ? { ...item, outcome, beltApplied } : item,
        ),
      };
    });

    return { ok: true };
  }

  removeAttestationCandidate(candidateId: string): ActionResult {
    const candidate = this.stateSignal().attestationCandidates.find(
      (item) => item.id === candidateId,
    );
    if (!candidate) {
      return { ok: false, error: 'Кандидата не знайдено.' };
    }
    const athlete = this.getAthleteById(candidate.athleteId);
    if (!this.auth.canRemoveAttestationCandidate(candidate, athlete)) {
      return { ok: false, error: 'Недостатньо прав для видалення цього кандидата.' };
    }
    this.updateState((state) => ({
      ...state,
      athletes: candidate.beltApplied
        ? state.athletes.map((item) =>
            item.id === candidate.athleteId && item.beltRank === candidate.targetBelt
              ? { ...item, beltRank: candidate.currentBelt }
              : item,
          )
        : state.athletes,
      attestationCandidates: state.attestationCandidates.filter((item) => item.id !== candidateId),
    }));
    return { ok: true };
  }

  setSeasonRatingApproval(season: string, athleteId: string, approved: boolean): ActionResult {
    if (!this.auth.canApproveSeasonRating()) {
      return {
        ok: false,
        error: 'Підтверджувати участь у рейтингу сезону може лише Головний адмін.',
      };
    }
    const now = new Date().toISOString();
    const approver = this.auth.currentUser()?.name ?? 'Головний адмін';

    this.updateState((state) => {
      const existingIndex = state.seasonApprovals.findIndex(
        (item) => item.season === season && item.athleteId === athleteId,
      );
      if (existingIndex === -1) {
        return {
          ...state,
          seasonApprovals: [
            ...state.seasonApprovals,
            {
              season,
              athleteId,
              approved,
              approvedAt: now,
              approvedBy: approver,
            },
          ],
        };
      }
      return {
        ...state,
        seasonApprovals: state.seasonApprovals.map((item, idx) =>
          idx === existingIndex
            ? { ...item, approved, approvedAt: now, approvedBy: approver }
            : item,
        ),
      };
    });
    return { ok: true };
  }

  addGroup(payload: TrainingGroupPayload): ActionResult {
    if (!this.auth.canManageGroups()) {
      return { ok: false, error: 'Створювати групи може лише Головний адмін.' };
    }
    const name = payload.name.trim();
    if (!name) {
      return { ok: false, error: 'Вкажіть назву групи.' };
    }
    const validCoachIds = new Set(this.stateSignal().coaches.map((coach) => coach.id));
    const coachIds = Array.from(new Set(payload.coachIds)).filter((id) => validCoachIds.has(id));
    if (coachIds.length === 0) {
      return { ok: false, error: 'Закріпіть хоча б одного тренера за групою.' };
    }
    const validAthleteIds = new Set(this.stateSignal().athletes.map((athlete) => athlete.id));
    const athleteIds = Array.from(new Set(payload.athleteIds)).filter((id) =>
      validAthleteIds.has(id),
    );
    const newGroup: TrainingGroup = {
      id: generateId('grp'),
      name,
      coachIds,
      athleteIds,
      schedule: payload.schedule.trim(),
      gymLocation: payload.gymLocation.trim(),
      ageCategory: payload.ageCategory.trim(),
      description: payload.description.trim(),
      sessionPrice: Math.max(0, Math.round(Number(payload.sessionPrice) || 0)),
      active: payload.active,
    };
    this.updateState((state) => ({
      ...state,
      trainingGroups: [...state.trainingGroups, newGroup],
    }));
    return { ok: true };
  }

  updateGroup(groupId: string, payload: TrainingGroupPayload): ActionResult {
    if (!this.auth.canManageGroups()) {
      return { ok: false, error: 'Редагувати групи може лише Головний адмін.' };
    }
    const existing = this.getGroupById(groupId);
    if (!existing) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    const name = payload.name.trim();
    if (!name) {
      return { ok: false, error: 'Вкажіть назву групи.' };
    }
    const validCoachIds = new Set(this.stateSignal().coaches.map((coach) => coach.id));
    const coachIds = Array.from(new Set(payload.coachIds)).filter((id) => validCoachIds.has(id));
    if (coachIds.length === 0) {
      return { ok: false, error: 'Закріпіть хоча б одного тренера за групою.' };
    }
    const validAthleteIds = new Set(this.stateSignal().athletes.map((athlete) => athlete.id));
    const athleteIds = Array.from(new Set(payload.athleteIds)).filter((id) =>
      validAthleteIds.has(id),
    );
    const updated: TrainingGroup = {
      ...existing,
      name,
      coachIds,
      athleteIds,
      schedule: payload.schedule.trim(),
      gymLocation: payload.gymLocation.trim(),
      ageCategory: payload.ageCategory.trim(),
      description: payload.description.trim(),
      sessionPrice: Math.max(0, Math.round(Number(payload.sessionPrice) || 0)),
      active: payload.active,
    };
    this.updateState((state) => ({
      ...state,
      trainingGroups: state.trainingGroups.map((item) => (item.id === groupId ? updated : item)),
    }));
    return { ok: true };
  }

  toggleGroupActive(groupId: string): ActionResult {
    if (!this.auth.canManageGroups()) {
      return { ok: false, error: 'Змінювати статус групи може лише Головний адмін.' };
    }
    const existing = this.getGroupById(groupId);
    if (!existing) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    this.updateState((state) => ({
      ...state,
      trainingGroups: state.trainingGroups.map((item) =>
        item.id === groupId ? { ...item, active: !item.active } : item,
      ),
    }));
    return { ok: true };
  }

  deleteGroup(groupId: string): ActionResult {
    if (!this.auth.canManageGroups()) {
      return { ok: false, error: 'Видаляти групи може лише Головний адмін.' };
    }
    this.updateState((state) => ({
      ...state,
      trainingGroups: state.trainingGroups.filter((item) => item.id !== groupId),
      attendanceSessions: state.attendanceSessions.filter((session) => session.groupId !== groupId),
      monthlyAmounts: state.monthlyAmounts.filter((item) => item.groupId !== groupId),
    }));
    return { ok: true };
  }

  toggleAttendanceCell(
    groupId: string,
    month: string,
    slotNumber: number,
    athleteId: string,
    present: boolean,
  ): ActionResult {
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
        error:
          'Відмічати присутність можуть лише користувачі з відповідними правами доступу.',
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

    this.updateState((state) => {
      const existing = state.attendanceSessions.find(
        (session) =>
          session.groupId === groupId &&
          session.month === month &&
          session.slotNumber === slotNumber,
      );

      if (!existing) {
        if (!present) {
          return state;
        }
        const created: AttendanceSession = {
          id: generateId('att'),
          groupId,
          month,
          slotNumber,
          date: '',
          topic: '',
          markedByUserId: user.id,
          markedByName: user.name,
          updatedAt,
          records: [{ athleteId, status: 'present', note: '' }],
        };
        return { ...state, attendanceSessions: [...state.attendanceSessions, created] };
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
        return {
          ...state,
          attendanceSessions: state.attendanceSessions.filter(
            (session) => session.id !== existing.id,
          ),
        };
      }

      const updatedSession: AttendanceSession = {
        ...existing,
        markedByUserId: user.id,
        markedByName: user.name,
        updatedAt,
        records: nextRecords,
      };
      return {
        ...state,
        attendanceSessions: state.attendanceSessions.map((session) =>
          session.id === existing.id ? updatedSession : session,
        ),
      };
    });

    return { ok: true };
  }

  toggleAttendanceColumn(
    groupId: string,
    month: string,
    slotNumber: number,
    selectAll: boolean,
  ): ActionResult {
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
        error:
          'Відмічати присутність можуть лише користувачі з відповідними правами доступу.',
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

    this.updateState((state) => {
      const existing = state.attendanceSessions.find(
        (session) =>
          session.groupId === groupId &&
          session.month === month &&
          session.slotNumber === slotNumber,
      );

      if (!selectAll) {
        if (!existing) {
          return state;
        }
        const remainingRecords = existing.records.filter((rec) => !targetSet.has(rec.athleteId));
        const hasAttended = remainingRecords.some(
          (rec) => rec.status === 'present' || rec.status === 'late',
        );
        if (!hasAttended) {
          return {
            ...state,
            attendanceSessions: state.attendanceSessions.filter(
              (session) => session.id !== existing.id,
            ),
          };
        }
        return {
          ...state,
          attendanceSessions: state.attendanceSessions.map((session) =>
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
        };
      }

      if (targetAthleteIds.length === 0) {
        return state;
      }

      const targetRecords: AttendanceRecord[] = targetAthleteIds.map((athleteId) => ({
        athleteId,
        status: 'present',
        note: '',
      }));

      if (existing) {
        const preservedRecords = existing.records.filter((rec) => !targetSet.has(rec.athleteId));
        const updatedSession: AttendanceSession = {
          ...existing,
          markedByUserId: user.id,
          markedByName: user.name,
          updatedAt,
          records: [...preservedRecords, ...targetRecords],
        };
        return {
          ...state,
          attendanceSessions: state.attendanceSessions.map((session) =>
            session.id === existing.id ? updatedSession : session,
          ),
        };
      }

      const created: AttendanceSession = {
        id: generateId('att'),
        groupId,
        month,
        slotNumber,
        date: '',
        topic: '',
        markedByUserId: user.id,
        markedByName: user.name,
        updatedAt,
        records: targetRecords,
      };
      return { ...state, attendanceSessions: [...state.attendanceSessions, created] };
    });

    return { ok: true };
  }

  setAttendanceSlotDate(
    groupId: string,
    month: string,
    slotNumber: number,
    date: string,
  ): ActionResult {
    const group = this.getGroupById(groupId);
    if (!group) {
      return { ok: false, error: 'Групу не знайдено.' };
    }
    if (!group.active || !this.auth.canMarkAttendanceForGroup(group, month)) {
      return { ok: false, error: 'Недостатньо прав для зміни дати тренування.' };
    }
    this.updateState((state) => ({
      ...state,
      attendanceSessions: state.attendanceSessions.map((session) =>
        session.groupId === groupId &&
        session.month === month &&
        session.slotNumber === slotNumber
          ? { ...session, date: date.trim(), updatedAt: new Date().toISOString() }
          : session,
      ),
    }));
    return { ok: true };
  }

  setMonthlyAthleteAmount(
    groupId: string,
    month: string,
    athleteId: string,
    amount: number | null,
  ): ActionResult {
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

    this.updateState((state) => {
      const filtered = state.monthlyAmounts.filter(
        (item) =>
          !(item.groupId === groupId && item.month === month && item.athleteId === athleteId),
      );
      if (amount === null) {
        return { ...state, monthlyAmounts: filtered };
      }
      const nextItem: MonthlyAthleteAmount = {
        groupId,
        month,
        athleteId,
        amount: Math.round(amount),
      };
      return { ...state, monthlyAmounts: [...filtered, nextItem] };
    });

    return { ok: true };
  }

  saveAttendanceSession(payload: SaveAttendanceSessionPayload): ActionResult {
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
        error:
          'Відмічати присутність можуть лише закріплені за групою тренери або Головний адмін.',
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

    this.updateState((state) => {
      const existing = state.attendanceSessions.find((session) => {
        if (session.groupId !== payload.groupId || session.month !== month) {
          return false;
        }
        if (payload.slotNumber !== undefined) {
          return session.slotNumber === payload.slotNumber;
        }
        return Boolean(date && session.date === date);
      });
      if (existing) {
        const updatedSession: AttendanceSession = {
          ...existing,
          date: date || existing.date,
          topic,
          markedByUserId: user.id,
          markedByName: user.name,
          updatedAt,
          records,
        };
        return {
          ...state,
          attendanceSessions: state.attendanceSessions.map((session) =>
            session.id === existing.id ? updatedSession : session,
          ),
        };
      }
      const existingMonthSlots = state.attendanceSessions
        .filter((s) => s.groupId === payload.groupId && s.month === month)
        .map((s) => s.slotNumber);
      const nextSlot =
        payload.slotNumber ??
        (existingMonthSlots.length > 0 ? Math.max(...existingMonthSlots) + 1 : 1);
      const newSession: AttendanceSession = {
        id: generateId('att'),
        groupId: payload.groupId,
        month,
        slotNumber: nextSlot,
        date,
        topic,
        markedByUserId: user.id,
        markedByName: user.name,
        updatedAt,
        records,
      };
      return {
        ...state,
        attendanceSessions: [newSession, ...state.attendanceSessions],
      };
    });

    return { ok: true };
  }

  deleteAttendanceSession(sessionId: string): ActionResult {
    const existing = this.stateSignal().attendanceSessions.find(
      (session) => session.id === sessionId,
    );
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
    this.updateState((state) => ({
      ...state,
      attendanceSessions: state.attendanceSessions.filter((session) => session.id !== sessionId),
    }));
    return { ok: true };
  }

  // --- RBAC Management (Head Admin only) ---

  addRoleModel(payload: RoleModelPayload): ActionResult {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування моделями доступу доступне лише Головному адміну.' };
    }
    const name = payload.name.trim();
    if (name.length < 2) {
      return { ok: false, error: 'Вкажіть назву моделі керування (щонайменше 2 символи).' };
    }
    this.rbacStore.addRoleModel(payload);
    return { ok: true };
  }

  updateRoleModel(roleModelId: string, payload: RoleModelPayload): ActionResult {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування моделями доступу доступне лише Головному адміну.' };
    }
    const existing = this.rbacStore.getRoleModelById(roleModelId);
    if (!existing) {
      return { ok: false, error: 'Модель керування не знайдено.' };
    }
    const name = payload.name.trim();
    if (name.length < 2) {
      return { ok: false, error: 'Вкажіть назву моделі керування (щонайменше 2 символи).' };
    }
    this.rbacStore.updateRoleModel(roleModelId, payload);
    return { ok: true };
  }

  duplicateRoleModel(roleModelId: string): ActionResult {
    if (!this.auth.canManageAccess()) {
      return { ok: false, error: 'Керування моделями доступу доступне лише Головному адміну.' };
    }
    const existing = this.rbacStore.getRoleModelById(roleModelId);
    if (!existing) {
      return { ok: false, error: 'Модель керування не знайдено.' };
    }
    this.rbacStore.addRoleModel({
      name: `${existing.name} (копія)`,
      description: existing.description,
      permissions: existing.permissions,
    });
    return { ok: true };
  }

  deleteRoleModel(roleModelId: string): ActionResult {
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
    this.rbacStore.deleteRoleModel(roleModelId);
    return { ok: true };
  }

  addUserAccount(payload: UserAccountPayload): ActionResult {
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
    if (payload.password.length < 4) {
      return { ok: false, error: 'Пароль має містити щонайменше 4 символи.' };
    }
    if (!this.rbacStore.getRoleModelById(payload.roleModelId)) {
      return { ok: false, error: 'Обрану модель керування не знайдено.' };
    }
    if (payload.coachId && !this.getCoachById(payload.coachId)) {
      return { ok: false, error: 'Обраного тренера не знайдено.' };
    }
    this.rbacStore.addUserAccount({
      ...payload,
      email,
      name,
      title: payload.title.trim() || 'Співробітник',
    });
    return { ok: true };
  }

  updateUserAccount(accountId: string, payload: UserAccountPayload): ActionResult {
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
    if (payload.password.length < 4) {
      return { ok: false, error: 'Пароль має містити щонайменше 4 символи.' };
    }
    if (!this.rbacStore.getRoleModelById(payload.roleModelId)) {
      return { ok: false, error: 'Обрану модель керування не знайдено.' };
    }
    if (payload.coachId && !this.getCoachById(payload.coachId)) {
      return { ok: false, error: 'Обраного тренера не знайдено.' };
    }
    this.rbacStore.updateUserAccount(accountId, {
      ...payload,
      email,
      name,
      title: payload.title.trim() || existing.title,
    });
    return { ok: true };
  }

  assignUserRoleModel(accountId: string, roleModelId: string): ActionResult {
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
    this.rbacStore.updateUserAccount(accountId, { roleModelId });
    return { ok: true };
  }

  toggleUserAccountActive(accountId: string): ActionResult {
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
    this.rbacStore.updateUserAccount(accountId, { active: !existing.active });
    return { ok: true };
  }

  deleteUserAccount(accountId: string): ActionResult {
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
    this.rbacStore.deleteUserAccount(accountId);
    return { ok: true };
  }

  private updateState(updater: (current: CrmState) => CrmState): void {
    const next = updater(this.stateSignal());
    this.stateSignal.set(next);
    this.persist(next);
  }

  private persist(state: CrmState): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CRM_STATE_STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      // Ignore storage quota errors.
    }
  }
}
