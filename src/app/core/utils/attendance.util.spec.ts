import { describe, expect, it } from 'vitest';

import {
  Athlete,
  AttendanceSession,
  Coach,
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
    active: true,
  },
];

const sessions: readonly AttendanceSession[] = [
  {
    id: 's1',
    groupId: 'g1',
    date: '2026-12-10',
    topic: 'Спаринг',
    markedByUserId: 'u1',
    markedByName: 'Олег Іваненко',
    updatedAt: '2026-12-10T18:00:00.000Z',
    records: [
      { athleteId: 'a1', status: 'present', note: '' },
      { athleteId: 'a2', status: 'late', note: '' },
    ],
  },
  {
    id: 's2',
    groupId: 'g1',
    date: '2026-12-20',
    topic: 'Туль',
    markedByUserId: 'u1',
    markedByName: 'Олег Іваненко',
    updatedAt: '2026-12-20T18:00:00.000Z',
    records: [
      { athleteId: 'a1', status: 'absent', note: '' },
      { athleteId: 'a2', status: 'excused', note: '' },
    ],
  },
  {
    id: 's3',
    groupId: 'g2',
    date: '2026-12-15',
    topic: 'ОФП',
    markedByUserId: 'u2',
    markedByName: 'Наталія Петренко',
    updatedAt: '2026-12-15T17:00:00.000Z',
    records: [{ athleteId: 'a2', status: 'present', note: '' }],
  },
];

describe('attendance.util', () => {
  it('calculates attendance rate properly including zero total', () => {
    expect(calculateAttendanceRate(0, 0, 0)).toBe(0);
    expect(calculateAttendanceRate(2, 1, 4)).toBe(75);
    expect(calculateAttendanceRate(1, 0, 3)).toBe(33);
  });

  it('filters sessions by date range, groupId and coachId', () => {
    expect(
      filterAttendanceSessions(sessions, groups, {
        dateFrom: '2026-12-12',
        dateTo: '2026-12-18',
        groupId: 'all',
        coachId: 'all',
      }).map((s) => s.id),
    ).toEqual(['s3']);

    expect(
      filterAttendanceSessions(sessions, groups, {
        dateFrom: '',
        dateTo: '',
        groupId: 'g1',
        coachId: 'all',
      }).map((s) => s.id),
    ).toEqual(['s2', 's1']);

    expect(
      filterAttendanceSessions(sessions, groups, {
        dateFrom: '',
        dateTo: '',
        groupId: 'all',
        coachId: 'c1',
      }).map((s) => s.id),
    ).toEqual(['s2', 's1']);
  });

  it('computes group, coach, and athlete attendance reports accurately', () => {
    const groupRows = computeGroupAttendanceReport(groups, coaches, sessions);
    expect(groupRows[0]?.group.id).toBe('g1');
    expect(groupRows[0]?.sessionsCount).toBe(2);
    expect(groupRows[0]?.summary.attendanceRate).toBe(50);
    expect(groupRows[1]?.summary.attendanceRate).toBe(100);

    const coachRows = computeCoachAttendanceReport(coaches, groups, sessions);
    const c2Row = coachRows.find((r) => r.coach.id === 'c2')!;
    expect(c2Row.assignedGroupsCount).toBe(2);
    expect(c2Row.sessionsCount).toBe(3);
    expect(c2Row.summary.present).toBe(2);
    expect(c2Row.summary.late).toBe(1);
    expect(c2Row.summary.total).toBe(5);

    const athleteRows = computeAthleteAttendanceReport(athletes, groups, sessions);
    expect(athleteRows.map((r) => r.athlete.id)).toEqual(['a1', 'a2']);
    expect(athleteRows[0]?.summary.attendanceRate).toBe(50);
    expect(athleteRows[1]?.sessionsCount).toBe(3);
    expect(athleteRows[1]?.summary.attendanceRate).toBe(67);
  });

  it('builds valid UTF-8 BOM CSV with escaped quotes and commas', () => {
    expect(escapeCsvCell('Група "А", старші')).toBe('"Група ""А"", старші"');
    const overall = computeOverallAttendanceSummary(sessions);
    const csv = buildAttendanceReportCsv(
      'Увесь період',
      overall,
      computeGroupAttendanceReport(groups, coaches, sessions),
      computeCoachAttendanceReport(coaches, groups, sessions),
      computeAthleteAttendanceReport(athletes, groups, sessions),
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('ЗВЕДЕННЯ ПО ГРУПАХ');
    expect(csv).toContain('ЗВЕДЕННЯ ПО ТРЕНЕРАХ');
    expect(csv).toContain('ДЕТАЛІЗАЦІЯ ПО СПОРТСМЕНАХ');
    expect(csv).toContain('"Група ""А"", старші"');
  });
});
