import { describe, expect, it } from 'vitest';

import {
  Athlete,
  AttendanceSession,
  Coach,
  MonthlyAthleteAmount,
  TrainingGroup,
} from '../models/crm.models';
import {
  buildAttendanceReportCsv,
  calculateAttendanceRate,
  computeAthleteAttendanceReport,
  computeCoachAttendanceReport,
  computeGroupAttendanceReport,
  computeOverallAttendanceSummary,
  escapeCsvCell,
  filterAttendanceSessions,
  formatMonthLabelUk,
  resolveAthleteMonthlyAmount,
  shiftIsoMonth,
} from './attendance.util';

const coaches: readonly Coach[] = [
  {
    id: 'c1',
    fullName: 'Олег Іваненко',
    beltRank: '3_dan',
    experienceYears: 8,
    specialization: 'Спаринг',
    bio: '',
    phone: '',
    gymLocation: 'Зал 1',
    active: true,
  },
  {
    id: 'c2',
    fullName: 'Наталія Петренко',
    beltRank: '2_dan',
    experienceYears: 5,
    specialization: 'Туль',
    bio: '',
    phone: '',
    gymLocation: 'Зал 2',
    active: true,
  },
];

const athletes: readonly Athlete[] = [
  {
    id: 'a1',
    fullName: 'Антон Бондар',
    birthDate: '2014-01-01',
    weightKg: 35,
    beltRank: '5_gup',
    coachId: 'c1',
    active: true,
    phone: '',
    notes: '',
  },
  {
    id: 'a2',
    fullName: 'Юлія Коваль',
    birthDate: '2013-02-02',
    weightKg: 40,
    beltRank: '4_gup',
    coachId: 'c2',
    active: true,
    phone: '',
    notes: '',
  },
];

const groups: readonly TrainingGroup[] = [
  {
    id: 'g1',
    name: 'Група "А", старші',
    coachIds: ['c1', 'c2'],
    athleteIds: ['a1', 'a2'],
    schedule: 'Пн, Ср',
    gymLocation: 'Зал 1',
    ageCategory: '12–15',
    description: '',
    sessionPrice: 200,
    active: true,
  },
  {
    id: 'g2',
    name: 'Група Б',
    coachIds: ['c2'],
    athleteIds: ['a2'],
    schedule: 'Вт, Чт',
    gymLocation: 'Зал 2',
    ageCategory: '10–12',
    description: '',
    sessionPrice: 150,
    active: true,
  },
];

const sessions: readonly AttendanceSession[] = [
  {
    id: 's1',
    groupId: 'g1',
    month: '2026-12',
    slotNumber: 1,
    date: '2026-12-10',
    topic: 'Спаринг',
    markedByUserId: 'u1',
    markedByName: 'Олег Іваненко',
    updatedAt: '2026-12-10T18:00:00.000Z',
    records: [
      { athleteId: 'a1', status: 'present', note: '' },
      { athleteId: 'a2', status: 'present', note: '' },
    ],
  },
  {
    id: 's2',
    groupId: 'g1',
    month: '2026-12',
    slotNumber: 2,
    date: '2026-12-20',
    topic: 'Туль',
    markedByUserId: 'u1',
    markedByName: 'Олег Іваненко',
    updatedAt: '2026-12-20T18:00:00.000Z',
    records: [{ athleteId: 'a2', status: 'present', note: '' }],
  },
  {
    id: 's3',
    groupId: 'g2',
    month: '2026-11',
    slotNumber: 1,
    date: '2026-11-15',
    topic: 'ОФП',
    markedByUserId: 'u2',
    markedByName: 'Наталія Петренко',
    updatedAt: '2026-11-15T17:00:00.000Z',
    records: [{ athleteId: 'a2', status: 'present', note: '' }],
  },
  {
    id: 's-empty',
    groupId: 'g1',
    month: '2026-12',
    slotNumber: 3,
    date: '',
    topic: '',
    markedByUserId: 'u1',
    markedByName: 'Олег Іваненко',
    updatedAt: '2026-12-21T17:00:00.000Z',
    records: [],
  },
];

const manualAmounts: readonly MonthlyAthleteAmount[] = [
  { groupId: 'g1', month: '2026-12', athleteId: 'a2', amount: 350 },
];

describe('attendance.util', () => {
  it('calculates attendance rate, month shifts, labels, and monthly amounts', () => {
    expect(calculateAttendanceRate(0, 0, 0)).toBe(0);
    expect(calculateAttendanceRate(3, 0, 4)).toBe(75);
    expect(shiftIsoMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftIsoMonth('2026-01', -1)).toBe('2025-12');
    expect(formatMonthLabelUk('2026-12')).toBe('Грудень 2026');
    expect(formatMonthLabelUk('all')).toBe('Усі місяці');
    expect(resolveAthleteMonthlyAmount(3, 200, null)).toBe(600);
    expect(resolveAthleteMonthlyAmount(3, 200, 500)).toBe(500);
  });

  it('filters conducted sessions only by month, groupId, and coachId', () => {
    expect(
      filterAttendanceSessions(sessions, groups, {
        month: '2026-12',
        groupId: 'all',
        coachId: 'all',
      }).map((s) => s.id),
    ).toEqual(['s1', 's2']);

    expect(
      filterAttendanceSessions(sessions, groups, {
        month: '2026-11',
        groupId: 'all',
        coachId: 'all',
      }).map((s) => s.id),
    ).toEqual(['s3']);

    expect(
      filterAttendanceSessions(sessions, groups, {
        month: 'all',
        groupId: 'all',
        coachId: 'c1',
      }).map((s) => s.id),
    ).toEqual(['s1', 's2']);
  });

  it('computes matrix-consistent group, coach, and athlete reports with amounts', () => {
    // g1 has 2 conducted sessions * 2 roster athletes = 4 expected marks; 3 present -> 75%
    // amounts: a1 auto (1 * 200 = 200), a2 manual (350) -> 550
    const groupRows = computeGroupAttendanceReport(groups, coaches, sessions, manualAmounts);
    const g1 = groupRows.find((r) => r.group.id === 'g1')!;
    expect(g1.sessionsCount).toBe(2);
    expect(g1.summary.present).toBe(3);
    expect(g1.summary.total).toBe(4);
    expect(g1.summary.attendanceRate).toBe(75);
    expect(g1.totalAmount).toBe(550);

    // g2 has 1 conducted session, a2 present -> 100%, 150 грн
    const g2 = groupRows.find((r) => r.group.id === 'g2')!;
    expect(g2.totalAmount).toBe(150);

    const coachRows = computeCoachAttendanceReport(coaches, groups, sessions, manualAmounts);
    const c2Row = coachRows.find((r) => r.coach.id === 'c2')!;
    expect(c2Row.assignedGroupsCount).toBe(2);
    expect(c2Row.sessionsCount).toBe(3);
    expect(c2Row.totalAmount).toBe(700);

    const athleteRows = computeAthleteAttendanceReport(athletes, groups, sessions, manualAmounts);
    expect(athleteRows.map((r) => r.athlete.id)).toEqual(['a1', 'a2']);
    expect(athleteRows[0]?.summary.present).toBe(1);
    expect(athleteRows[0]?.sessionsCount).toBe(2);
    expect(athleteRows[0]?.summary.attendanceRate).toBe(50);
    expect(athleteRows[0]?.totalAmount).toBe(200);
    expect(athleteRows[1]?.summary.present).toBe(3);
    expect(athleteRows[1]?.sessionsCount).toBe(3);
    expect(athleteRows[1]?.summary.attendanceRate).toBe(100);
    expect(athleteRows[1]?.totalAmount).toBe(500);
  });

  it('builds valid UTF-8 BOM CSV with K-ть трен and Сума columns', () => {
    expect(escapeCsvCell('Група "А", старші')).toBe('"Група ""А"", старші"');
    const overall = computeOverallAttendanceSummary(sessions, groups, manualAmounts);
    expect(overall.totalAmount).toBe(700);
    const csv = buildAttendanceReportCsv(
      'Усі місяці',
      overall,
      computeGroupAttendanceReport(groups, coaches, sessions, manualAmounts),
      computeCoachAttendanceReport(coaches, groups, sessions, manualAmounts),
      computeAthleteAttendanceReport(athletes, groups, sessions, manualAmounts),
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('К-ть трен');
    expect(csv).toContain('Сума (грн)');
    expect(csv).toContain('"Група ""А"", старші"');
  });
});
