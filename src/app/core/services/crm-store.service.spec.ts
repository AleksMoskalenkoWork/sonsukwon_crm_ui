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

  it('allows only head admin to create, update, and delete training groups', () => {
    const coach1 = store.getCoachById('coach-1')!;
    auth.switchToCoach(coach1);
    expect(
      store.addGroup({
        name: 'Несанкціонована група',
        coachIds: ['coach-1'],
        athleteIds: ['ath-1'],
        schedule: 'Пн',
        gymLocation: 'Зал',
        ageCategory: '',
        description: '',
        active: true,
      }).ok,
    ).toBe(false);
    expect(store.deleteGroup('grp-1').ok).toBe(false);

    auth.switchToHeadAdmin();
    const created = store.addGroup({
      name: 'Вечірня група',
      coachIds: ['coach-2'],
      athleteIds: ['ath-5', 'ath-6'],
      schedule: 'Пн, Пт · 19:00',
      gymLocation: 'Зал «Оболонь»',
      ageCategory: '10–14 років',
      description: 'Тест',
      active: true,
    });
    expect(created.ok).toBe(true);
    const group = store.trainingGroups().find((g) => g.name === 'Вечірня група')!;
    expect(group).toBeDefined();

    const updated = store.updateGroup(group.id, {
      name: 'Вечірня група (оновлено)',
      coachIds: ['coach-2', 'coach-3'],
      athleteIds: ['ath-5'],
      schedule: 'Вт, Чт · 19:00',
      gymLocation: 'Зал «Оболонь»',
      ageCategory: '10–14 років',
      description: '',
      active: true,
    });
    expect(updated.ok).toBe(true);
    expect(store.getGroupById(group.id)?.coachIds).toEqual(['coach-2', 'coach-3']);

    // Delete cascades attendance sessions
    expect(
      store.saveAttendanceSession({
        groupId: group.id,
        date: '2026-12-26',
        topic: 'Тест',
        records: [{ athleteId: 'ath-5', status: 'present', note: '' }],
      }).ok,
    ).toBe(true);
    expect(store.attendanceSessions().some((s) => s.groupId === group.id)).toBe(true);
    expect(store.deleteGroup(group.id).ok).toBe(true);
    expect(store.attendanceSessions().some((s) => s.groupId === group.id)).toBe(false);
  });

  it('allows only assigned coaches or admin to mark attendance and upserts by group+date', () => {
    // coach-2 is NOT assigned to grp-1 (assigned: coach-1, coach-3)
    const coach2 = store.getCoachById('coach-2')!;
    auth.switchToCoach(coach2);
    const blocked = store.saveAttendanceSession({
      groupId: 'grp-1',
      date: '2026-12-27',
      topic: 'Спроба без доступу',
      records: [{ athleteId: 'ath-1', status: 'present', note: '' }],
    });
    expect(blocked.ok).toBe(false);

    // coach-3 IS assigned to grp-1
    const coach3 = store.getCoachById('coach-3')!;
    auth.switchToCoach(coach3);
    const first = store.saveAttendanceSession({
      groupId: 'grp-1',
      date: '2026-12-27',
      topic: 'Перший запис',
      records: [
        { athleteId: 'ath-1', status: 'present', note: '' },
        { athleteId: 'ath-2', status: 'absent', note: 'Хвороба' },
      ],
    });
    expect(first.ok).toBe(true);

    // Re-saving same group+date updates instead of duplicating
    const second = store.saveAttendanceSession({
      groupId: 'grp-1',
      date: '2026-12-27',
      topic: 'Оновлений запис',
      records: [
        { athleteId: 'ath-1', status: 'late', note: '5 хв' },
        { athleteId: 'ath-2', status: 'excused', note: 'Довідка' },
      ],
    });
    expect(second.ok).toBe(true);
    const matches = store
      .attendanceSessions()
      .filter((s) => s.groupId === 'grp-1' && s.date === '2026-12-27');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.topic).toBe('Оновлений запис');
    expect(matches[0]?.records[0]?.status).toBe('late');

    // Archived group blocks marking even for head admin
    auth.switchToHeadAdmin();
    expect(store.toggleGroupActive('grp-1').ok).toBe(true);
    expect(
      store.saveAttendanceSession({
        groupId: 'grp-1',
        date: '2026-12-28',
        topic: 'Архівна група',
        records: [{ athleteId: 'ath-1', status: 'present', note: '' }],
      }).ok,
    ).toBe(false);
  });

  it('removes deleted athlete from training groups and attendance records', () => {
    auth.switchToHeadAdmin();
    expect(store.getGroupById('grp-1')?.athleteIds).toContain('ath-1');
    expect(
      store.attendanceSessions().some((s) => s.records.some((r) => r.athleteId === 'ath-1')),
    ).toBe(true);

    expect(store.deleteAthlete('ath-1').ok).toBe(true);
    expect(store.getGroupById('grp-1')?.athleteIds).not.toContain('ath-1');
    expect(
      store.attendanceSessions().some((s) => s.records.some((r) => r.athleteId === 'ath-1')),
    ).toBe(false);
  });

  it('enforces competition date ordering and result placement vs category size', () => {
    auth.switchToHeadAdmin();

    expect(
      store.addCompetition({
        name: 'Некоректний турнір',
        season: '2026–2027',
        startDate: '2027-03-10',
        endDate: '2027-03-09',
        registrationDeadline: '2027-03-01',
        location: 'Київ',
        level: 'club',
        status: 'upcoming',
        description: '',
      }).ok,
    ).toBe(false);

    expect(
      store.addCompetition({
        name: 'Некоректний дедлайн',
        season: '2026–2027',
        startDate: '2027-03-10',
        endDate: '2027-03-11',
        registrationDeadline: '2027-03-12',
        location: 'Київ',
        level: 'club',
        status: 'upcoming',
        description: '',
      }).ok,
    ).toBe(false);

    expect(
      store.addResult({
        competitionId: 'comp-1',
        athleteId: 'ath-1',
        discipline: 'sparring',
        placement: 2,
        categoryAthletesCount: 1,
        categoryLabel: 'Соло',
      }).ok,
    ).toBe(false);

    expect(
      store.addResult({
        competitionId: 'comp-1',
        athleteId: 'ath-1',
        discipline: 'sparring',
        placement: 3,
        categoryAthletesCount: 2,
        categoryLabel: 'Пара',
      }).ok,
    ).toBe(false);
  });

  it('blocks applications to completed competitions and candidates on completed attestations', () => {
    auth.switchToHeadAdmin();

    // comp-1 is completed in seed data
    expect(
      store.submitApplication({
        competitionId: 'comp-1',
        athleteId: 'ath-3',
        disciplines: ['sparring'],
        weightKg: 62.5,
        comment: '',
      }).ok,
    ).toBe(false);

    // att-sess-1 is completed in seed data
    expect(store.addAttestationCandidate('att-sess-1', 'ath-3', 'Спроба').ok).toBe(false);
  });

  it('rolls back athlete belt when removing an already-passed attestation candidate', () => {
    auth.switchToHeadAdmin();
    expect(store.getAthleteById('ath-2')?.beltRank).toBe('1_gup');

    expect(store.setAttestationOutcome('cand-3', 'passed').ok).toBe(true);
    expect(store.getAthleteById('ath-2')?.beltRank).toBe('1_dan');

    expect(store.removeAttestationCandidate('cand-3').ok).toBe(true);
    expect(store.getAthleteById('ath-2')?.beltRank).toBe('1_gup');
  });

  it('removes empty attendance sessions after deleting the only athlete in that session', () => {
    auth.switchToHeadAdmin();
    expect(
      store.addGroup({
        name: 'Індивідуальна група',
        coachIds: ['coach-1'],
        athleteIds: ['ath-4'],
        schedule: 'Сб · 10:00',
        gymLocation: 'Зал «Центр»',
        ageCategory: '12–14',
        description: '',
        active: true,
      }).ok,
    ).toBe(true);
    const group = store.trainingGroups().find((g) => g.name === 'Індивідуальна група')!;
    expect(
      store.saveAttendanceSession({
        groupId: group.id,
        date: '2026-12-27',
        topic: 'Індивідуальне тренування',
        records: [{ athleteId: 'ath-4', status: 'present', note: '' }],
      }).ok,
    ).toBe(true);
    expect(store.attendanceSessions().some((s) => s.groupId === group.id)).toBe(true);

    expect(store.deleteAthlete('ath-4').ok).toBe(true);
    expect(store.attendanceSessions().some((s) => s.groupId === group.id)).toBe(false);
  });
});
