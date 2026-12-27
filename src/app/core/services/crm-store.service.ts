import { computed, inject, Injectable, signal } from '@angular/core';

import { createSeedData, CURRENT_SCHEMA_VERSION } from '../data/seed-data';
import { BeltRank, getNextBeltRank } from '../models/belt.model';
import {
  ActionResult,
  ApplicationStatus,
  Athlete,
  AttestationCandidate,
  AttestationOutcome,
  AttestationSession,
  Coach,
  Competition,
  CompetitionDiscipline,
  CompetitionPlacement,
  CompetitionResult,
  CrmState,
  TournamentApplication,
} from '../models/crm.models';
import { ALL_SEASONS } from '../utils/scoring.util';
import { AuthService } from './auth.service';

const CRM_STATE_STORAGE_KEY = 'sonsukwon_crm_state_v1';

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

export interface CoachPayload {
  readonly fullName: string;
  readonly beltRank: BeltRank;
  readonly experienceYears: number;
  readonly specialization: string;
  readonly bio: string;
  readonly phone: string;
  readonly gymLocation: string;
  readonly active: boolean;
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

function isValidCrmState(value: unknown): value is CrmState {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate['version'] === CURRENT_SCHEMA_VERSION &&
    Array.isArray(candidate['seasons']) &&
    Array.isArray(candidate['coaches']) &&
    Array.isArray(candidate['athletes']) &&
    Array.isArray(candidate['competitions']) &&
    Array.isArray(candidate['results']) &&
    Array.isArray(candidate['applications']) &&
    Array.isArray(candidate['attestationSessions']) &&
    Array.isArray(candidate['attestationCandidates']) &&
    Array.isArray(candidate['seasonApprovals'])
  );
}

function loadState(): CrmState {
  try {
    if (typeof localStorage === 'undefined') {
      return createSeedData();
    }
    const raw = localStorage.getItem(CRM_STATE_STORAGE_KEY);
    if (!raw) {
      return createSeedData();
    }
    const parsed: unknown = JSON.parse(raw);
    return isValidCrmState(parsed) ? parsed : createSeedData();
  } catch {
    return createSeedData();
  }
}

function generateId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}

@Injectable({ providedIn: 'root' })
export class CrmStoreService {
  private readonly auth = inject(AuthService);
  private readonly stateSignal = signal<CrmState>(loadState());
  private readonly selectedSeasonSignal = signal<string>(
    this.stateSignal().seasons[0] ?? '2026–2027',
  );

  readonly coaches = computed(() => this.stateSignal().coaches);
  readonly activeCoaches = computed(() => this.stateSignal().coaches.filter((c) => c.active));
  readonly athletes = computed(() => this.stateSignal().athletes);
  readonly competitions = computed(() => this.stateSignal().competitions);
  readonly results = computed(() => this.stateSignal().results);
  readonly applications = computed(() => this.stateSignal().applications);
  readonly attestationSessions = computed(() => this.stateSignal().attestationSessions);
  readonly attestationCandidates = computed(() => this.stateSignal().attestationCandidates);
  readonly seasonApprovals = computed(() => this.stateSignal().seasonApprovals);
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
    return this.stateSignal().coaches.find((coach) => coach.id === coachId);
  }

  getAthleteById(athleteId: string): Athlete | undefined {
    return this.stateSignal().athletes.find((athlete) => athlete.id === athleteId);
  }

  getCompetitionById(competitionId: string): Competition | undefined {
    return this.stateSignal().competitions.find((comp) => comp.id === competitionId);
  }

  addAthlete(payload: AthletePayload): ActionResult {
    const isAdmin = this.auth.isHeadAdmin();
    const coachId = isAdmin ? payload.coachId : this.auth.currentCoachId();
    if (!coachId) {
      return { ok: false, error: 'Не визначено тренера для нового спортсмена.' };
    }
    const beltRank: BeltRank = isAdmin ? payload.beltRank : '10_gup';
    const newAthlete: Athlete = {
      id: generateId('ath'),
      fullName: payload.fullName.trim(),
      birthDate: payload.birthDate,
      weightKg: Number(payload.weightKg),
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
      return { ok: false, error: 'Ви можете редагувати анкети лише власних спортсменів.' };
    }
    const isAdmin = this.auth.isHeadAdmin();
    const updated: Athlete = {
      ...existing,
      fullName: payload.fullName.trim(),
      birthDate: payload.birthDate,
      weightKg: Number(payload.weightKg),
      // Coaches can never change belt rank or reassign coach.
      beltRank: isAdmin ? payload.beltRank : existing.beltRank,
      coachId: isAdmin ? payload.coachId : existing.coachId,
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
    }));
    return { ok: true };
  }

  addCoach(payload: CoachPayload): ActionResult {
    if (!this.auth.canManageCoaches()) {
      return { ok: false, error: 'Додавати тренерів може лише Головний адмін.' };
    }
    const newCoach: Coach = {
      id: generateId('coach'),
      fullName: payload.fullName.trim(),
      beltRank: payload.beltRank,
      experienceYears: Number(payload.experienceYears),
      specialization: payload.specialization.trim(),
      bio: payload.bio.trim(),
      phone: payload.phone.trim(),
      gymLocation: payload.gymLocation.trim(),
      active: payload.active,
    };
    this.updateState((state) => ({
      ...state,
      coaches: [...state.coaches, newCoach],
    }));
    return { ok: true };
  }

  updateCoach(coachId: string, payload: CoachPayload): ActionResult {
    if (!this.auth.canManageCoaches()) {
      return { ok: false, error: 'Редагувати дані тренерів може лише Головний адмін.' };
    }
    const existing = this.getCoachById(coachId);
    if (!existing) {
      return { ok: false, error: 'Тренера не знайдено.' };
    }
    const updated: Coach = {
      ...existing,
      fullName: payload.fullName.trim(),
      beltRank: payload.beltRank,
      experienceYears: Number(payload.experienceYears),
      specialization: payload.specialization.trim(),
      bio: payload.bio.trim(),
      phone: payload.phone.trim(),
      gymLocation: payload.gymLocation.trim(),
      active: payload.active,
    };
    this.updateState((state) => ({
      ...state,
      coaches: state.coaches.map((item) => (item.id === coachId ? updated : item)),
    }));
    return { ok: true };
  }

  addCompetition(payload: CompetitionPayload): ActionResult {
    if (!this.auth.canManageCompetitions()) {
      return { ok: false, error: 'Створювати змагання може лише Головний адмін.' };
    }
    const newCompetition: Competition = {
      id: generateId('comp'),
      name: payload.name.trim(),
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
    const updated: Competition = {
      ...existing,
      name: payload.name.trim(),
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
    if (!this.auth.canManageCompetitions()) {
      return { ok: false, error: 'Вносити результати може лише Головний адмін.' };
    }
    const newResult: CompetitionResult = {
      id: generateId('res'),
      competitionId: payload.competitionId,
      athleteId: payload.athleteId,
      discipline: payload.discipline,
      placement: payload.placement,
      categoryAthletesCount: Math.max(1, Math.round(Number(payload.categoryAthletesCount))),
      categoryLabel: payload.categoryLabel.trim(),
    };
    this.updateState((state) => ({
      ...state,
      results: [...state.results, newResult],
    }));
    return { ok: true };
  }

  updateResult(resultId: string, payload: ResultPayload): ActionResult {
    if (!this.auth.canManageCompetitions()) {
      return { ok: false, error: 'Редагувати результати може лише Головний адмін.' };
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
              categoryAthletesCount: Math.max(1, Math.round(Number(payload.categoryAthletesCount))),
              categoryLabel: payload.categoryLabel.trim(),
            }
          : item,
      ),
    }));
    return { ok: true };
  }

  deleteResult(resultId: string): ActionResult {
    if (!this.auth.canManageCompetitions()) {
      return { ok: false, error: 'Видаляти результати може лише Головний адмін.' };
    }
    this.updateState((state) => ({
      ...state,
      results: state.results.filter((item) => item.id !== resultId),
    }));
    return { ok: true };
  }

  submitApplication(payload: ApplicationPayload): ActionResult {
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
      weightKg: Number(payload.weightKg),
      status: this.auth.isHeadAdmin() ? 'approved' : 'pending',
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
    if (!this.auth.canWithdrawApplication(existing)) {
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
    const athlete = this.getAthleteById(athleteId);
    if (!athlete) {
      return { ok: false, error: 'Спортсмена не знайдено.' };
    }
    if (!athlete.active) {
      return { ok: false, error: 'Неактивний спортсмен не може бути доданий на атестацію.' };
    }
    if (!this.auth.canEditAthlete(athlete)) {
      return { ok: false, error: 'Ви можете подавати на атестацію лише власних спортсменів.' };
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
    if (!this.auth.isHeadAdmin()) {
      if (!athlete || !this.auth.canEditAthlete(athlete) || candidate.outcome !== 'registered') {
        return { ok: false, error: 'Недостатньо прав для видалення цього кандидата.' };
      }
    }
    this.updateState((state) => ({
      ...state,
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

  resetDemoData(): void {
    const seed = createSeedData();
    this.stateSignal.set(seed);
    this.selectedSeasonSignal.set(seed.seasons[0] ?? '2026–2027');
    this.persist(seed);
    this.auth.switchToHeadAdmin();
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
