import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Coach } from '../models/crm.models';
import { AuthService } from './auth.service';
import { CoachesService } from './coaches.service';
import { CrmStoreService } from './crm-store.service';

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

    const athleteId = store.athletes()[0]!.id;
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
});
