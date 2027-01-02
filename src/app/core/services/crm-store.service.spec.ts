import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Coach } from '../models/crm.models';
import { formatIsoMonthLocal } from '../utils/attendance.util';
import { AuthService } from './auth.service';
import { CoachesService } from './coaches.service';
import { CrmStoreService } from './crm-store.service';
import { SupabaseService } from './supabase.service';

function requireDefined<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Expected ${label} to be defined.`);
  }
  return value;
}

type Row = Record<string, unknown>;

describe('CrmStoreService (Supabase-backed)', () => {
  let store: CrmStoreService;
  let isHeadAdminSig: ReturnType<typeof signal<boolean>>;
  let coachesSig: ReturnType<typeof signal<Coach[]>>;
  let tables: Record<string, Row[]>;
  let seq: number;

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

  function makeTableBuilder(table: string) {
    const getRows = () => (tables[table] ??= []);

    const makeFilterChain = (filters: { col: string; val: unknown; inVals?: unknown[] }[]) => {
      const matches = (row: Row) =>
        filters.every((f) => (f.inVals ? f.inVals.includes(row[f.col]) : row[f.col] === f.val));
      return {
        eq: (col: string, val: unknown) => makeFilterChain([...filters, { col, val }]),
        in: (col: string, vals: unknown[]) =>
          makeFilterChain([...filters, { col, val: null, inVals: vals }]),
        select: () => ({
          single: async () => {
            const row = getRows().find(matches) ?? null;
            return row
              ? { data: row, error: null }
              : { data: null, error: { message: 'Not found' } };
          },
        }),
        then: (onFulfilled: (v: { data: Row[]; error: null }) => unknown) =>
          Promise.resolve({ data: getRows().filter(matches), error: null }).then(onFulfilled),
      };
    };

    const makeMutationChain = (run: () => Row[]) => {
      const chain = {
        eq: (col: string, val: unknown) => {
          const filtered = () => run().filter((r) => r[col] === val);
          return makeMutationFilter(filtered, [{ col, val }]);
        },
        select: () => ({
          single: async () => {
            const rows = run();
            return rows[0]
              ? { data: rows[0], error: null }
              : { data: null, error: { message: 'Failed' } };
          },
        }),
        then: (onFulfilled: (v: { data: Row[]; error: null }) => unknown) =>
          Promise.resolve({ data: run(), error: null }).then(onFulfilled),
      };
      return chain;
    };

    const makeMutationFilter = (
      _match: () => Row[],
      filters: { col: string; val: unknown; inVals?: unknown[] }[],
    ) => {
      const matches = (row: Row) =>
        filters.every((f) => (f.inVals ? f.inVals.includes(row[f.col]) : row[f.col] === f.val));
      return {
        eq: (col: string, val: unknown) => makeMutationFilter(_match, [...filters, { col, val }]),
        in: (col: string, vals: unknown[]) =>
          makeMutationFilter(_match, [...filters, { col, val: null, inVals: vals }]),
        select: () => ({
          single: async () => {
            const row = getRows().find(matches) ?? null;
            return row
              ? { data: row, error: null }
              : { data: null, error: { message: 'Not found' } };
          },
        }),
        then: (onFulfilled: (v: { data: Row[]; error: null }) => unknown) =>
          Promise.resolve({ data: _match(), error: null }).then(onFulfilled),
      };
    };

    return {
      select: () => {
        const p = Promise.resolve({ data: [...getRows()], error: null });
        return Object.assign(p, {
          order: async () => ({ data: [...getRows()], error: null }),
          eq: (col: string, val: unknown) => makeFilterChain([{ col, val }]),
        });
      },
      insert: (payload: Row | Row[]) => {
        const items = Array.isArray(payload) ? payload : [payload];
        const inserted = items.map((item) => {
          const row: Row = {
            id: typeof item['id'] === 'string' ? item['id'] : `${table}-${++seq}`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...item,
          };
          getRows().push(row);
          return row;
        });
        return makeMutationChain(() => inserted);
      },
      upsert: (payload: Row | Row[], opts?: { onConflict?: string }) => {
        const items = Array.isArray(payload) ? payload : [payload];
        const conflictCols = opts?.onConflict ? opts.onConflict.split(',') : [];
        const saved: Row[] = [];
        for (const item of items) {
          const existingIdx =
            conflictCols.length > 0
              ? getRows().findIndex((row) => conflictCols.every((c) => row[c] === item[c]))
              : -1;
          if (existingIdx >= 0) {
            const next = {
              ...getRows()[existingIdx]!,
              ...item,
              updated_at: new Date().toISOString(),
            };
            getRows()[existingIdx] = next;
            saved.push(next);
          } else {
            const next: Row = {
              id: `${table}-${++seq}`,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...item,
            };
            getRows().push(next);
            saved.push(next);
          }
        }
        return makeMutationChain(() => saved);
      },
      update: (patch: Row) => {
        const makeUpdateChain = (filters: { col: string; val: unknown }[]) => ({
          eq: (col: string, val: unknown) => makeUpdateChain([...filters, { col, val }]),
          select: () => ({
            single: async () => {
              const idx = getRows().findIndex((r) => filters.every((f) => r[f.col] === f.val));
              if (idx === -1) {
                return { data: null, error: { message: 'Not found' } };
              }
              const updated = {
                ...getRows()[idx]!,
                ...patch,
                updated_at: new Date().toISOString(),
              };
              getRows()[idx] = updated;
              return { data: updated, error: null };
            },
          }),
          then: (onFulfilled: (v: { error: null }) => unknown) => {
            tables[table] = getRows().map((r) =>
              filters.every((f) => r[f.col] === f.val)
                ? { ...r, ...patch, updated_at: new Date().toISOString() }
                : r,
            );
            return Promise.resolve({ error: null }).then(onFulfilled);
          },
        });
        return makeUpdateChain([]);
      },
      delete: () => {
        const makeDeleteChain = (filters: { col: string; val: unknown; inVals?: unknown[] }[]) => ({
          eq: (col: string, val: unknown) => makeDeleteChain([...filters, { col, val }]),
          in: (col: string, vals: unknown[]) =>
            makeDeleteChain([...filters, { col, val: null, inVals: vals }]),
          then: (onFulfilled: (v: { error: null }) => unknown) => {
            tables[table] = getRows().filter(
              (r) =>
                !filters.every((f) =>
                  f.inVals ? f.inVals.includes(r[f.col]) : r[f.col] === f.val,
                ),
            );
            return Promise.resolve({ error: null }).then(onFulfilled);
          },
        });
        return makeDeleteChain([]);
      },
    };
  }

  beforeEach(async () => {
    seq = 0;
    tables = {
      athletes: [],
      competitions: [],
      competition_results: [],
      tournament_applications: [],
      attestation_sessions: [],
      attestation_candidates: [],
      season_rating_approvals: [],
      training_groups: [],
      attendance_sessions: [],
      attendance_records: [],
      monthly_athlete_amounts: [],
    };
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
      canMarkAttendanceForGroup: () => isHeadAdminSig(),
      canMarkAttendanceInMonth: () => isHeadAdminSig(),
      canViewAthleteInGroup: () => isHeadAdminSig(),
      canEditAttendanceAmounts: () => isHeadAdminSig(),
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

    const mockSupabase = {
      client: {
        from: vi.fn((table: string) => makeTableBuilder(table)),
        rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
          if (fn === 'set_attestation_outcome') {
            const candidateId = String(args['p_candidate_id']);
            const outcome = String(args['p_outcome']);
            const cand = (tables['attestation_candidates'] ?? []).find(
              (c) => c['id'] === candidateId,
            );
            if (!cand) {
              return { data: null, error: { message: 'Candidate not found' } };
            }
            const ath = (tables['athletes'] ?? []).find((a) => a['id'] === cand['athlete_id']);
            let beltApplied = Boolean(cand['belt_applied']);
            let athleteBelt = String(ath?.['belt_rank'] ?? cand['current_belt']);
            if (outcome === 'passed' && !beltApplied) {
              athleteBelt = String(cand['target_belt']);
              beltApplied = true;
            } else if (outcome !== 'passed' && beltApplied) {
              athleteBelt = String(cand['current_belt']);
              beltApplied = false;
            }
            cand['outcome'] = outcome;
            cand['belt_applied'] = beltApplied;
            if (ath) {
              ath['belt_rank'] = athleteBelt;
            }
            return {
              data: { candidate: { ...cand }, athlete_belt_rank: athleteBelt },
              error: null,
            };
          }
          if (fn === 'remove_attestation_candidate') {
            const candidateId = String(args['p_candidate_id']);
            const cand = (tables['attestation_candidates'] ?? []).find(
              (c) => c['id'] === candidateId,
            );
            tables['attestation_candidates'] = (tables['attestation_candidates'] ?? []).filter(
              (c) => c['id'] !== candidateId,
            );
            return {
              data: { athlete_id: cand?.['athlete_id'], athlete_belt_rank: cand?.['current_belt'] },
              error: null,
            };
          }
          if (fn === 'save_training_group') {
            const id = typeof args['p_group_id'] === 'string' ? args['p_group_id'] : `grp-${++seq}`;
            const row: Row = {
              id,
              name: args['p_name'],
              schedule: args['p_schedule'],
              gym_location: args['p_gym_location'],
              age_category: args['p_age_category'],
              description: args['p_description'],
              session_price: args['p_session_price'],
              active: args['p_active'],
              coach_ids: args['p_coach_ids'],
              athlete_ids: args['p_athlete_ids'],
            };
            const list = tables['training_groups'] ?? [];
            const idx = list.findIndex((g) => g['id'] === id);
            if (idx >= 0) {
              list[idx] = row;
            } else {
              list.push(row);
            }
            return { data: row, error: null };
          }
          return { data: null, error: { message: `Unknown RPC: ${fn}` } };
        }),
      },
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: mockAuth },
        { provide: CoachesService, useValue: mockCoachesService },
        { provide: SupabaseService, useValue: mockSupabase },
      ],
    });
    store = TestBed.inject(CrmStoreService);
    await store.loadAll();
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

  it('allows head admin to add and remove an athlete linked to a Supabase coach', async () => {
    const addRes = await store.addAthlete({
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
    const delRes = await store.deleteAthlete(athleteId);
    expect(delRes.ok).toBe(true);
    expect(store.athletes()).toEqual([]);
  });

  it('blocks athlete creation without permission', async () => {
    isHeadAdminSig.set(false);
    const res = await store.addAthlete({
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

  it('rejects athlete with out-of-range weight or too-short name', async () => {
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
    expect((await store.addAthlete({ ...base, weightKg: 9 })).ok).toBe(false);
    expect((await store.addAthlete({ ...base, weightKg: 181 })).ok).toBe(false);
    expect((await store.addAthlete({ ...base, fullName: 'А' })).ok).toBe(false);
    expect(store.athletes()).toEqual([]);
  });

  it('rejects competition with invalid date ordering', async () => {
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
    expect((await store.addCompetition({ ...base, endDate: '2027-03-09' })).ok).toBe(false);
    expect((await store.addCompetition({ ...base, registrationDeadline: '2027-03-12' })).ok).toBe(
      false,
    );
    expect((await store.addCompetition(base)).ok).toBe(true);
    expect(store.competitions().length).toBe(1);
  });

  it('rejects tournament results where placement exceeds category size', async () => {
    await store.addAthlete({
      fullName: 'Боєць Тест',
      birthDate: '2012-01-01',
      weightKg: 45,
      beltRank: '5_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    });
    await store.addCompetition({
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
      (
        await store.addResult({
          competitionId,
          athleteId,
          discipline: 'sparring',
          placement: 2,
          categoryAthletesCount: 1,
          categoryLabel: 'Юнаки -45',
        })
      ).ok,
    ).toBe(false);

    expect(
      (
        await store.addResult({
          competitionId,
          athleteId,
          discipline: 'sparring',
          placement: 3,
          categoryAthletesCount: 2,
          categoryLabel: 'Юнаки -45',
        })
      ).ok,
    ).toBe(false);

    expect(
      (
        await store.addResult({
          competitionId,
          athleteId,
          discipline: 'sparring',
          placement: 3,
          categoryAthletesCount: 3,
          categoryLabel: 'Юнаки -45',
        })
      ).ok,
    ).toBe(true);
  });

  it('blocks duplicate active applications and inactive athletes', async () => {
    await store.addAthlete({
      fullName: 'Активний Боєць',
      birthDate: '2012-02-02',
      weightKg: 50,
      beltRank: '4_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    });
    await store.addAthlete({
      fullName: 'Неактивний Боєць',
      birthDate: '2012-02-02',
      weightKg: 50,
      beltRank: '4_gup',
      coachId: 'coach-1',
      active: false,
      phone: '',
      notes: '',
    });
    await store.addCompetition({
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
      (
        await store.submitApplication({
          competitionId,
          athleteId: inactiveId,
          disciplines: ['sparring'],
          weightKg: 50,
          comment: '',
        })
      ).ok,
    ).toBe(false);

    expect(
      (
        await store.submitApplication({
          competitionId,
          athleteId: activeId,
          disciplines: ['sparring'],
          weightKg: 50,
          comment: '',
        })
      ).ok,
    ).toBe(true);

    expect(
      (
        await store.submitApplication({
          competitionId,
          athleteId: activeId,
          disciplines: ['tul'],
          weightKg: 50,
          comment: '',
        })
      ).ok,
    ).toBe(false);
  });

  it('automatically promotes athlete belt when attestation outcome is passed', async () => {
    await store.addAthlete({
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
      (
        await store.addAttestationSession({
          title: 'Весняна атестація',
          date: '2027-03-20',
          location: 'Зал Центр',
          examiner: 'Сергій Герасименко',
          status: 'scheduled',
        })
      ).ok,
    ).toBe(true);
    const sessionId = requireDefined(store.attestationSessions()[0], 'attestation session').id;

    expect((await store.addAttestationCandidate(sessionId, athleteId, '')).ok).toBe(true);
    const candidateId = requireDefined(
      store.attestationCandidates()[0],
      'attestation candidate',
    ).id;

    expect((await store.setAttestationOutcome(candidateId, 'passed')).ok).toBe(true);
    expect(store.getAthleteById(athleteId)?.beltRank).toBe('9_gup');
  });

  it('creates and updates training groups linked to Supabase coaches and tracks attendance & monthly amounts', async () => {
    await store.addAthlete({
      fullName: 'Учень Групи',
      birthDate: '2014-06-01',
      weightKg: 36,
      beltRank: '8_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    });
    const athleteId = requireDefined(store.athletes()[0], 'athlete').id;

    const addGroupRes = await store.addGroup({
      name: 'Дитяча група',
      coachIds: ['coach-1'],
      athleteIds: [athleteId],
      schedule: 'Пн, Ср, Пт',
      gymLocation: 'Зал 1',
      ageCategory: '8–12',
      description: '',
      sessionPrice: 250,
      active: true,
    });
    expect(addGroupRes.ok).toBe(true);
    const groupId = requireDefined(store.trainingGroups()[0], 'training group').id;

    const updGroupRes = await store.updateGroup(groupId, {
      name: 'Дитяча група (оновлено)',
      coachIds: ['coach-1'],
      athleteIds: [athleteId],
      schedule: 'Вт, Чт',
      gymLocation: 'Зал 1',
      ageCategory: '8–12',
      description: 'Базова підготовка',
      sessionPrice: 300,
      active: true,
    });
    expect(updGroupRes.ok).toBe(true);
    expect(store.getGroupById(groupId)?.name).toBe('Дитяча група (оновлено)');

    const month = formatIsoMonthLocal();
    expect((await store.toggleAttendanceCell(groupId, month, 1, athleteId, true)).ok).toBe(true);
    expect(store.attendanceSessions().length).toBe(1);
    expect(store.attendanceSessions()[0]?.records.length).toBe(1);

    expect((await store.setMonthlyAthleteAmount(groupId, month, athleteId, 1200)).ok).toBe(true);
    expect(store.monthlyAmounts()[0]?.amount).toBe(1200);

    expect((await store.setMonthlyAthleteAmount(groupId, month, athleteId, null)).ok).toBe(true);
    expect(store.monthlyAmounts()).toEqual([]);

    expect((await store.toggleAttendanceCell(groupId, month, 1, athleteId, false)).ok).toBe(true);
    expect(store.attendanceSessions()).toEqual([]);
  });
});
