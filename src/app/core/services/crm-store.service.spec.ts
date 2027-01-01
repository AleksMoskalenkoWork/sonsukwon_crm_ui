import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Coach } from '../models/crm.models';
import { AuthService } from './auth.service';
import { CoachesService } from './coaches.service';
import { CrmStoreService } from './crm-store.service';

function requireDefined<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Expected ${label} to be defined.`);
  }
  return value;
}

describe('CrmStoreService (clean production state)', () => {
  let store: CrmStoreService;
  let isHeadAdminSig: ReturnType<typeof signal<boolean>>;
  let coachesSig: ReturnType<typeof signal<Coach[]>>;

  const coach1: Coach = {
    id: 'coach-1',
    fullName: 'Тренер Один',
    beltRank: '4_dan',
    experienceYears: 10,
    specialization: 'Спаринг',
    bio: '',
    phone: '',
    gymLocation: 'Зал 1',
    active: true,
  };

  beforeEach(() => {
    localStorage.clear();
    isHeadAdminSig = signal(true);
    coachesSig = signal([coach1]);

    const mockAuth = {
      isAuthenticated: () => true,
      isHeadAdmin: isHeadAdminSig.asReadonly(),
      currentCoachId: () => (isHeadAdminSig() ? null : 'coach-1'),
      currentUser: () => ({
        id: 'admin-uuid',
        name: 'Сергій Герасименко',
        role: 'head_admin' as const,
        coachId: null,
        title: 'Головний адмін · V Дан',
        roleModelId: null,
        roleModelName: 'Головний адмін',
      }),
      canCreateAthlete: () => isHeadAdminSig(),
      canEditAthlete: () => isHeadAdminSig(),
      canDeleteAthlete: () => isHeadAdminSig(),
      canChangeBelt: () => isHeadAdminSig(),
      canReassignAthleteCoach: () => isHeadAdminSig(),
      canManageCoaches: () => isHeadAdminSig(),
      canManageCompetitions: () => isHeadAdminSig(),
      canManageCompetitionResults: () => isHeadAdminSig(),
      canSubmitApplicationFor: () => isHeadAdminSig(),
      canApproveApplications: () => isHeadAdminSig(),
      canWithdrawApplication: () => isHeadAdminSig(),
      canManageAttestationSessions: () => isHeadAdminSig(),
      canAddAttestationCandidateFor: () => isHeadAdminSig(),
      canEvaluateAttestation: () => isHeadAdminSig(),
      canApproveSeasonRating: () => isHeadAdminSig(),
      canManageGroups: () => isHeadAdminSig(),
      canManageAccess: () => isHeadAdminSig(),
    };

    const mockCoachesService = {
      coaches: coachesSig.asReadonly(),
      activeCoaches: () => coachesSig().filter((c) => c.active),
      getCoachById: (id: string) => coachesSig().find((c) => c.id === id),
      createCoach: vi.fn(async () => ({ ok: true })),
      updateCoach: vi.fn(async () => ({ ok: true })),
      deleteCoach: vi.fn(async () => ({ ok: true })),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: mockAuth },
        { provide: CoachesService, useValue: mockCoachesService },
      ],
    });
    store = TestBed.inject(CrmStoreService);
  });

  it('starts with empty CRM collections and no demo data', () => {
    expect(store.athletes()).toEqual([]);
    expect(store.competitions()).toEqual([]);
    expect(store.results()).toEqual([]);
    expect(store.applications()).toEqual([]);
    expect(store.attestationSessions()).toEqual([]);
    expect(store.attestationCandidates()).toEqual([]);
    expect(store.trainingGroups()).toEqual([]);
    expect(store.attendanceSessions()).toEqual([]);
    expect(store.monthlyAmounts()).toEqual([]);
    expect(store.seasons()).toEqual(['2026–2027']);
  });

  it('allows head admin to add and remove an athlete linked to a Supabase coach', () => {
    const addRes = store.addAthlete({
      fullName: 'Новий Спортсмен',
      birthDate: '2012-05-10',
      weightKg: 48,
      beltRank: '6_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    });
    expect(addRes.ok).toBe(true);
    expect(store.athletes().length).toBe(1);

    const athleteId = requireDefined(store.athletes()[0], 'athlete').id;
    const delRes = store.deleteAthlete(athleteId);
    expect(delRes.ok).toBe(true);
    expect(store.athletes()).toEqual([]);
  });

  it('blocks athlete creation without permission', () => {
    isHeadAdminSig.set(false);
    const res = store.addAthlete({
      fullName: 'Недозволений',
      birthDate: '2015-01-01',
      weightKg: 32,
      beltRank: '10_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    });
    expect(res.ok).toBe(false);
  });

  it('rejects athlete with out-of-range weight or too-short name', () => {
    const base = {
      fullName: 'Валідне Імʼя',
      birthDate: '2014-01-01',
      weightKg: 40,
      beltRank: '8_gup' as const,
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    };
    expect(store.addAthlete({ ...base, weightKg: 9 }).ok).toBe(false);
    expect(store.addAthlete({ ...base, weightKg: 181 }).ok).toBe(false);
    expect(store.addAthlete({ ...base, fullName: 'А' }).ok).toBe(false);
    expect(store.athletes()).toEqual([]);
  });

  it('rejects competition with invalid date ordering', () => {
    const base = {
      name: 'Чемпіонат',
      season: '2026–2027',
      level: 'regional' as const,
      startDate: '2027-03-10',
      endDate: '2027-03-11',
      registrationDeadline: '2027-03-01',
      status: 'upcoming' as const,
      location: 'Київ',
      description: '',
    };
    expect(store.addCompetition({ ...base, endDate: '2027-03-09' }).ok).toBe(false);
    expect(store.addCompetition({ ...base, registrationDeadline: '2027-03-12' }).ok).toBe(false);
    expect(store.addCompetition(base).ok).toBe(true);
    expect(store.competitions().length).toBe(1);
  });

  it('rejects tournament results where placement exceeds category size', () => {
    store.addAthlete({
      fullName: 'Боєць Тест',
      birthDate: '2012-01-01',
      weightKg: 45,
      beltRank: '5_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    });
    store.addCompetition({
      name: 'Турнір',
      season: '2026–2027',
      level: 'club',
      startDate: '2027-04-01',
      endDate: '2027-04-01',
      registrationDeadline: '2027-03-25',
      status: 'completed',
      location: 'Київ',
      description: '',
    });
    const athleteId = requireDefined(store.athletes()[0], 'athlete').id;
    const competitionId = requireDefined(store.competitions()[0], 'competition').id;

    expect(
      store.addResult({
        competitionId,
        athleteId,
        discipline: 'sparring',
        placement: 2,
        categoryAthletesCount: 1,
        categoryLabel: 'Юнаки -45',
      }).ok,
    ).toBe(false);

    expect(
      store.addResult({
        competitionId,
        athleteId,
        discipline: 'sparring',
        placement: 3,
        categoryAthletesCount: 2,
        categoryLabel: 'Юнаки -45',
      }).ok,
    ).toBe(false);

    expect(
      store.addResult({
        competitionId,
        athleteId,
        discipline: 'sparring',
        placement: 3,
        categoryAthletesCount: 3,
        categoryLabel: 'Юнаки -45',
      }).ok,
    ).toBe(true);
  });

  it('blocks duplicate active applications and inactive athletes', () => {
    store.addAthlete({
      fullName: 'Активний Боєць',
      birthDate: '2012-02-02',
      weightKg: 50,
      beltRank: '4_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    });
    store.addAthlete({
      fullName: 'Неактивний Боєць',
      birthDate: '2012-02-02',
      weightKg: 50,
      beltRank: '4_gup',
      coachId: 'coach-1',
      active: false,
      phone: '',
      notes: '',
    });
    store.addCompetition({
      name: 'Відкритий Кубок',
      season: '2026–2027',
      level: 'regional',
      startDate: '2027-05-01',
      endDate: '2027-05-02',
      registrationDeadline: '2027-04-20',
      status: 'registration_open',
      location: 'Львів',
      description: '',
    });
    const activeId = requireDefined(
      store.athletes().find((a) => a.active),
      'active athlete',
    ).id;
    const inactiveId = requireDefined(
      store.athletes().find((a) => !a.active),
      'inactive athlete',
    ).id;
    const competitionId = requireDefined(store.competitions()[0], 'competition').id;

    expect(
      store.submitApplication({
        competitionId,
        athleteId: inactiveId,
        disciplines: ['sparring'],
        weightKg: 50,
        comment: '',
      }).ok,
    ).toBe(false);

    expect(
      store.submitApplication({
        competitionId,
        athleteId: activeId,
        disciplines: ['sparring'],
        weightKg: 50,
        comment: '',
      }).ok,
    ).toBe(true);

    expect(
      store.submitApplication({
        competitionId,
        athleteId: activeId,
        disciplines: ['tul'],
        weightKg: 50,
        comment: '',
      }).ok,
    ).toBe(false);
  });

  it('automatically promotes athlete belt when attestation outcome is passed', () => {
    store.addAthlete({
      fullName: 'Кандидат Атестації',
      birthDate: '2013-03-03',
      weightKg: 38,
      beltRank: '10_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    });
    const athleteId = requireDefined(store.athletes()[0], 'athlete').id;

    expect(
      store.addAttestationSession({
        title: 'Весняна атестація',
        date: '2027-03-20',
        location: 'Зал Центр',
        examiner: 'Сергій Герасименко',
        status: 'scheduled',
      }).ok,
    ).toBe(true);
    const sessionId = requireDefined(store.attestationSessions()[0], 'attestation session').id;

    expect(store.addAttestationCandidate(sessionId, athleteId, '').ok).toBe(true);
    const candidateId = requireDefined(
      store.attestationCandidates()[0],
      'attestation candidate',
    ).id;

    expect(store.setAttestationOutcome(candidateId, 'passed').ok).toBe(true);
    expect(store.getAthleteById(athleteId)?.beltRank).toBe('9_gup');
  });
});
