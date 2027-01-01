import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from './auth.service';
import { CoachesService, CoachPayload } from './coaches.service';
import { SupabaseService } from './supabase.service';

interface MockCoachRow {
  readonly id: string;
  readonly full_name: string;
  readonly belt_rank: string;
  readonly experience_years: number;
  readonly specialization: string;
  readonly bio: string;
  readonly phone: string;
  readonly gym_location: string;
  readonly active: boolean;
}

describe('CoachesService', () => {
  let service: CoachesService;
  let isAuthenticatedSig: ReturnType<typeof signal<boolean>>;
  let canManageCoachesSig: ReturnType<typeof signal<boolean>>;
  let dbRows: MockCoachRow[];
  let throwOnSelect: Error | null;
  let throwOnInsert: Error | null;
  let throwOnUpdate: Error | null;
  let throwOnDelete: Error | null;
  let nextIdSeq: number;

  const samplePayload: CoachPayload = {
    fullName: 'Іван Петренко',
    beltRank: '3_dan',
    experienceYears: 8,
    specialization: 'Спаринг',
    bio: 'Досвідчений тренер',
    phone: '+380671234567',
    gymLocation: 'Зал Центр',
    active: true,
  };

  beforeEach(() => {
    dbRows = [];
    nextIdSeq = 0;
    throwOnSelect = null;
    throwOnInsert = null;
    throwOnUpdate = null;
    throwOnDelete = null;
    isAuthenticatedSig = signal(false);
    canManageCoachesSig = signal(true);

    const mockSupabase = {
      client: {
        from: vi.fn(() => ({
          select: vi.fn(() => ({
            order: vi.fn(async () => {
              if (throwOnSelect) {
                throw throwOnSelect;
              }
              return { data: dbRows, error: null };
            }),
          })),
          insert: vi.fn((payload: Record<string, unknown>) => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => {
                if (throwOnInsert) {
                  throw throwOnInsert;
                }
                const row: MockCoachRow = {
                  id: `coach-uuid-${++nextIdSeq}`,
                  full_name: String(payload['full_name']),
                  belt_rank: String(payload['belt_rank']),
                  experience_years: Number(payload['experience_years']),
                  specialization: String(payload['specialization']),
                  bio: String(payload['bio']),
                  phone: String(payload['phone']),
                  gym_location: String(payload['gym_location']),
                  active: Boolean(payload['active']),
                };
                dbRows = [...dbRows, row];
                return { data: row, error: null };
              }),
            })),
          })),
          update: vi.fn((payload: Record<string, unknown>) => ({
            eq: vi.fn((_col: string, id: string) => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => {
                  if (throwOnUpdate) {
                    throw throwOnUpdate;
                  }
                  const existing = dbRows.find((r) => r.id === id);
                  if (!existing) {
                    return { data: null, error: { message: 'Not found' } };
                  }
                  const updated: MockCoachRow = {
                    ...existing,
                    full_name: String(payload['full_name']),
                    belt_rank: String(payload['belt_rank']),
                    experience_years: Number(payload['experience_years']),
                    specialization: String(payload['specialization']),
                    bio: String(payload['bio']),
                    phone: String(payload['phone']),
                    gym_location: String(payload['gym_location']),
                    active: Boolean(payload['active']),
                  };
                  dbRows = dbRows.map((r) => (r.id === id ? updated : r));
                  return { data: updated, error: null };
                }),
              })),
            })),
          })),
          delete: vi.fn(() => ({
            eq: vi.fn(async (_col: string, id: string) => {
              if (throwOnDelete) {
                throw throwOnDelete;
              }
              dbRows = dbRows.filter((r) => r.id !== id);
              return { error: null };
            }),
          })),
        })),
      },
    };

    const mockAuth = {
      isAuthenticated: isAuthenticatedSig.asReadonly(),
      canManageCoaches: () => canManageCoachesSig(),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: SupabaseService, useValue: mockSupabase },
        { provide: AuthService, useValue: mockAuth },
      ],
    });
    service = TestBed.inject(CoachesService);
  });

  it('loads, creates, updates, and deletes coaches in Supabase', async () => {
    await service.loadCoaches();
    expect(service.coaches()).toEqual([]);

    const createRes = await service.createCoach(samplePayload);
    expect(createRes.ok).toBe(true);
    expect(service.coaches().length).toBe(1);
    const createdCoach = service.coaches()[0];
    if (!createdCoach) {
      throw new Error('Expected created coach to exist.');
    }
    expect(createdCoach.fullName).toBe('Іван Петренко');

    const updateRes = await service.updateCoach(createdCoach.id, {
      ...samplePayload,
      specialization: 'Туль і спаринг',
      active: false,
    });
    expect(updateRes.ok).toBe(true);
    expect(service.coaches()[0]?.specialization).toBe('Туль і спаринг');
    expect(service.activeCoaches().length).toBe(0);

    const deleteRes = await service.deleteCoach(createdCoach.id);
    expect(deleteRes.ok).toBe(true);
    expect(service.coaches()).toEqual([]);
  });

  it('blocks create, update, and delete when user lacks manage coaches permission', async () => {
    canManageCoachesSig.set(false);
    expect((await service.createCoach(samplePayload)).ok).toBe(false);
    expect((await service.updateCoach('coach-uuid-1', samplePayload)).ok).toBe(false);
    expect((await service.deleteCoach('coach-uuid-1')).ok).toBe(false);
  });

  it('validates coach name length before calling Supabase', async () => {
    const res = await service.createCoach({ ...samplePayload, fullName: 'А' });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('щонайменше 2 символи');
  });

  it('enforces experienceYears boundaries (0..60)', async () => {
    expect((await service.createCoach({ ...samplePayload, experienceYears: -1 })).ok).toBe(false);
    expect((await service.createCoach({ ...samplePayload, experienceYears: 61 })).ok).toBe(false);
    expect((await service.createCoach({ ...samplePayload, experienceYears: 0 })).ok).toBe(true);
    expect((await service.createCoach({ ...samplePayload, experienceYears: 60 })).ok).toBe(true);
    expect(service.coaches().length).toBe(2);

    const firstCoach = service.coaches()[0];
    if (!firstCoach) {
      throw new Error('Expected coach to exist.');
    }
    expect(
      (await service.updateCoach(firstCoach.id, { ...samplePayload, experienceYears: -1 })).ok,
    ).toBe(false);
    expect(
      (await service.updateCoach(firstCoach.id, { ...samplePayload, experienceYears: 61 })).ok,
    ).toBe(false);
  });

  it('handles thrown exceptions gracefully across load, create, update, and delete', async () => {
    throwOnSelect = new Error('Network down on select');
    await service.loadCoaches();
    expect(service.error()).toBe('Network down on select');
    expect(service.loading()).toBe(false);

    throwOnInsert = new Error('Insert failed');
    const createRes = await service.createCoach(samplePayload);
    expect(createRes).toEqual({ ok: false, error: 'Insert failed' });

    throwOnUpdate = new Error('Update failed');
    const updateRes = await service.updateCoach('coach-uuid-1', samplePayload);
    expect(updateRes).toEqual({ ok: false, error: 'Update failed' });

    throwOnDelete = new Error('Delete failed');
    const deleteRes = await service.deleteCoach('coach-uuid-1');
    expect(deleteRes).toEqual({ ok: false, error: 'Delete failed' });
  });
});
