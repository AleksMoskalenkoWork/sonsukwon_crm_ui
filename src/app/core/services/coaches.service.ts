import { computed, effect, inject, Injectable, signal } from '@angular/core';

import { BeltRank, isBeltRank } from '../models/belt.model';
import { ActionResult, Coach } from '../models/crm.models';
import { extractErrorMessage } from '../utils/error.util';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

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

interface CoachRow {
  readonly id: string;
  readonly full_name: string;
  readonly belt_rank: BeltRank;
  readonly experience_years: number;
  readonly specialization: string;
  readonly bio: string;
  readonly phone: string;
  readonly gym_location: string;
  readonly active: boolean;
}

const COACH_COLUMNS =
  'id, full_name, belt_rank, experience_years, specialization, bio, phone, gym_location, active';

function isCoachRow(value: unknown): value is CoachRow {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return (
    'id' in value &&
    typeof value.id === 'string' &&
    'full_name' in value &&
    typeof value.full_name === 'string' &&
    'belt_rank' in value &&
    isBeltRank(value.belt_rank) &&
    'experience_years' in value &&
    typeof value.experience_years === 'number' &&
    'specialization' in value &&
    typeof value.specialization === 'string' &&
    'bio' in value &&
    typeof value.bio === 'string' &&
    'phone' in value &&
    typeof value.phone === 'string' &&
    'gym_location' in value &&
    typeof value.gym_location === 'string' &&
    'active' in value &&
    typeof value.active === 'boolean'
  );
}

function mapCoachRow(row: CoachRow): Coach {
  return {
    id: row.id,
    fullName: row.full_name,
    beltRank: row.belt_rank,
    experienceYears: row.experience_years,
    specialization: row.specialization,
    bio: row.bio,
    phone: row.phone,
    gymLocation: row.gym_location,
    active: row.active,
  };
}

function sortCoaches(list: readonly Coach[]): Coach[] {
  return [...list].sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk'));
}

@Injectable({ providedIn: 'root' })
export class CoachesService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);

  private readonly coachesSignal = signal<Coach[]>([]);
  private readonly loadingSignal = signal(false);
  private readonly errorSignal = signal<string | null>(null);

  readonly coaches = this.coachesSignal.asReadonly();
  readonly activeCoaches = computed(() => this.coachesSignal().filter((c) => c.active));
  readonly loading = this.loadingSignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        void this.loadCoaches();
      } else {
        this.clear();
      }
    });
  }

  getCoachById(coachId: string): Coach | undefined {
    return this.coachesSignal().find((coach) => coach.id === coachId);
  }

  clear(): void {
    this.coachesSignal.set([]);
    this.errorSignal.set(null);
    this.loadingSignal.set(false);
  }

  async loadCoaches(): Promise<void> {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    try {
      const { data, error } = await this.supabase.client
        .from('coaches')
        .select(COACH_COLUMNS)
        .order('full_name', { ascending: true });

      if (error) {
        this.errorSignal.set(error.message);
        return;
      }

      const rows = Array.isArray(data) ? data.filter(isCoachRow) : [];
      this.coachesSignal.set(sortCoaches(rows.map(mapCoachRow)));
    } catch (err: unknown) {
      this.errorSignal.set(extractErrorMessage(err, 'Не вдалося завантажити тренерів.'));
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async createCoach(payload: CoachPayload): Promise<ActionResult> {
    if (!this.auth.canManageCoaches()) {
      return { ok: false, error: 'Додавати тренерів може лише Головний адмін.' };
    }
    const fullName = payload.fullName.trim();
    if (fullName.length < 2) {
      return { ok: false, error: 'Вкажіть ПІБ тренера (щонайменше 2 символи).' };
    }
    const experienceYears = Number(payload.experienceYears);
    if (!Number.isFinite(experienceYears) || experienceYears < 0 || experienceYears > 60) {
      return { ok: false, error: 'Стаж має бути від 0 до 60 років.' };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('coaches')
        .insert({
          full_name: fullName,
          belt_rank: payload.beltRank,
          experience_years: Math.trunc(experienceYears),
          specialization: payload.specialization.trim(),
          bio: payload.bio.trim(),
          phone: payload.phone.trim(),
          gym_location: payload.gymLocation.trim(),
          active: payload.active,
        })
        .select(COACH_COLUMNS)
        .single();

      if (error || !isCoachRow(data)) {
        return { ok: false, error: error?.message ?? 'Не вдалося додати тренера.' };
      }

      const created = mapCoachRow(data);
      this.coachesSignal.update((list) => sortCoaches([...list, created]));
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося додати тренера.') };
    }
  }

  async updateCoach(coachId: string, payload: CoachPayload): Promise<ActionResult> {
    if (!this.auth.canManageCoaches()) {
      return { ok: false, error: 'Редагувати дані тренерів може лише Головний адмін.' };
    }
    const fullName = payload.fullName.trim();
    if (fullName.length < 2) {
      return { ok: false, error: 'Вкажіть ПІБ тренера (щонайменше 2 символи).' };
    }
    const experienceYears = Number(payload.experienceYears);
    if (!Number.isFinite(experienceYears) || experienceYears < 0 || experienceYears > 60) {
      return { ok: false, error: 'Стаж має бути від 0 до 60 років.' };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('coaches')
        .update({
          full_name: fullName,
          belt_rank: payload.beltRank,
          experience_years: Math.trunc(experienceYears),
          specialization: payload.specialization.trim(),
          bio: payload.bio.trim(),
          phone: payload.phone.trim(),
          gym_location: payload.gymLocation.trim(),
          active: payload.active,
        })
        .eq('id', coachId)
        .select(COACH_COLUMNS)
        .single();

      if (error || !isCoachRow(data)) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити дані тренера.' };
      }

      const updated = mapCoachRow(data);
      this.coachesSignal.update((list) =>
        sortCoaches(list.map((item) => (item.id === coachId ? updated : item))),
      );
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити дані тренера.') };
    }
  }

  async deleteCoach(coachId: string): Promise<ActionResult> {
    if (!this.auth.canManageCoaches()) {
      return { ok: false, error: 'Видаляти тренерів може лише Головний адмін.' };
    }

    try {
      const { error } = await this.supabase.client.from('coaches').delete().eq('id', coachId);

      if (error) {
        if (error.code === '23503') {
          return {
            ok: false,
            error:
              'Неможливо видалити тренера, за яким закріплені спортсмени. Спочатку переведіть спортсменів до іншого тренера.',
          };
        }
        return { ok: false, error: error.message };
      }

      this.coachesSignal.update((list) => list.filter((item) => item.id !== coachId));
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося видалити тренера.') };
    }
  }
}
