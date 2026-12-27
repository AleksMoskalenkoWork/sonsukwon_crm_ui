import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { AuthService } from './auth.service';
import { CrmStoreService } from './crm-store.service';
import { computeSeasonBestRatings } from '../utils/scoring.util';

describe('CrmStoreService permissions & workflows', () => {
  let store: CrmStoreService;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    auth = TestBed.inject(AuthService);
    store = TestBed.inject(CrmStoreService);
    store.resetDemoData();
  });

  it('forces 10_gup belt and own coachId when a coach creates a new athlete', () => {
    const coach2 = store.getCoachById('coach-2');
    expect(coach2).toBeDefined();
    auth.switchToCoach(coach2!);

    const res = store.addAthlete({
      fullName: 'Тестовий Учень',
      birthDate: '2016-05-05',
      weightKg: 28,
      beltRank: '1_dan', // coach attempts to assign higher belt
      coachId: 'coach-1', // coach attempts to assign another coach
      active: true,
      phone: '',
      notes: '',
    });

    expect(res.ok).toBe(true);
    const created = store.athletes().find((ath) => ath.fullName === 'Тестовий Учень');
    expect(created?.beltRank).toBe('10_gup');
    expect(created?.coachId).toBe('coach-2');
  });

  it('prevents a coach from changing belt or coach on own athlete profile', () => {
    const coach1 = store.getCoachById('coach-1')!;
    auth.switchToCoach(coach1);

    const existing = store.getAthleteById('ath-2')!;
    const res = store.updateAthlete(existing.id, {
      fullName: existing.fullName,
      birthDate: existing.birthDate,
      weightKg: 47.5,
      beltRank: '1_dan', // forbidden for coach
      coachId: 'coach-3', // forbidden for coach
      active: true,
      phone: existing.phone,
      notes: 'Оновлена вага',
    });

    expect(res.ok).toBe(true);
    const updated = store.getAthleteById('ath-2')!;
    expect(updated.weightKg).toBe(47.5);
    expect(updated.notes).toBe('Оновлена вага');
    expect(updated.beltRank).toBe('1_gup');
    expect(updated.coachId).toBe('coach-1');
  });

  it('prevents a coach from editing another coach athlete', () => {
    const coach2 = store.getCoachById('coach-2')!;
    auth.switchToCoach(coach2);

    const otherAthlete = store.getAthleteById('ath-1')!;
    const res = store.updateAthlete(otherAthlete.id, {
      fullName: 'Змінено',
      birthDate: otherAthlete.birthDate,
      weightKg: 55,
      beltRank: otherAthlete.beltRank,
      coachId: otherAthlete.coachId,
      active: true,
      phone: '',
      notes: '',
    });

    expect(res.ok).toBe(false);
    expect(store.getAthleteById('ath-1')?.fullName).toBe(otherAthlete.fullName);
  });

  it('promotes athlete belt when head admin marks attestation passed and blocks coach evaluation', () => {
    const coach1 = store.getCoachById('coach-1')!;
    auth.switchToCoach(coach1);
    const blocked = store.setAttestationOutcome('cand-3', 'passed');
    expect(blocked.ok).toBe(false);
    expect(store.getAthleteById('ath-2')?.beltRank).toBe('1_gup');

    auth.switchToHeadAdmin();
    const approved = store.setAttestationOutcome('cand-3', 'passed');
    expect(approved.ok).toBe(true);
    expect(store.getAthleteById('ath-2')?.beltRank).toBe('1_dan');
  });

  it('updates season best ranking only when head admin approves athlete', () => {
    const coach3 = store.getCoachById('coach-3')!;
    auth.switchToCoach(coach3);
    expect(store.setSeasonRatingApproval('2026–2027', 'ath-9', true).ok).toBe(false);

    auth.switchToHeadAdmin();
    expect(store.setSeasonRatingApproval('2026–2027', 'ath-9', true).ok).toBe(true);
    const ranking = computeSeasonBestRatings(
      store.athletes(),
      store.coaches(),
      store.competitions(),
      store.results(),
      store.seasonApprovals(),
      '2026–2027',
    );
    expect(ranking.some((row) => row.athlete.id === 'ath-9')).toBe(true);
  });
});
