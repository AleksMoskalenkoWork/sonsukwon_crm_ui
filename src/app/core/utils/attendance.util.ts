import {
  Athlete,
  AthleteAttendanceReportRow,
  AttendanceRecord,
  AttendanceReportFilter,
  AttendanceSession,
  AttendanceStatus,
  AttendanceSummaryCounts,
  Coach,
  CoachAttendanceReportRow,
  GroupAttendanceReportRow,
  MonthlyAthleteAmount,
  TrainingGroup,
} from '../models/crm.models';

export const DEFAULT_MONTHLY_TRAINING_SLOTS = 14;

export interface AttendanceStatusMeta {
  readonly value: AttendanceStatus;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: string;
}

export const ALL_ATTENDANCE_STATUSES: readonly AttendanceStatusMeta[] = [
  { value: 'present', label: 'Присутній', shortLabel: 'Прис.', icon: 'check_circle' },
  { value: 'late', label: 'Запізнився', shortLabel: 'Запізн.', icon: 'schedule' },
  { value: 'excused', label: 'Поважна', shortLabel: 'Поважн.', icon: 'medical_services' },
  { value: 'absent', label: 'Відсутній', shortLabel: 'Відс.', icon: 'cancel' },
];

const UK_MONTH_NAMES: readonly string[] = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
];

export function getAttendanceStatusLabel(status: AttendanceStatus): string {
  switch (status) {
    case 'present':
      return 'Присутній';
    case 'late':
      return 'Запізнився';
    case 'excused':
      return 'Поважна';
    case 'absent':
      return 'Відсутній';
  }
}

export function formatIsoDateLocal(date: Date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatIsoMonthLocal(date: Date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function shiftIsoMonth(month: string, deltaMonths: number): string {
  const parts = month.split('-');
  if (parts.length !== 2) {
    return formatIsoMonthLocal();
  }
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  if (Number.isNaN(year) || Number.isNaN(monthIdx)) {
    return formatIsoMonthLocal();
  }
  const shifted = new Date(year, monthIdx + deltaMonths, 1);
  return formatIsoMonthLocal(shifted);
}

export function formatMonthLabelUk(month: string): string {
  if (month === 'all') {
    return 'Усі місяці';
  }
  const parts = month.split('-');
  if (parts.length !== 2) {
    return month;
  }
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const monthName = UK_MONTH_NAMES[monthIdx];
  return monthName ? `${monthName} ${year}` : month;
}

export function resolveAthleteMonthlyAmount(
  attendedCount: number,
  sessionPrice: number,
  manualAmount: number | null,
): number {
  if (manualAmount !== null) {
    return Math.max(0, Math.round(manualAmount));
  }
  return Math.max(0, Math.round(attendedCount * Math.max(0, sessionPrice)));
}

export function isRecordAttended(record: AttendanceRecord): boolean {
  return record.status === 'present' || record.status === 'late';
}

export function isConductedSession(session: AttendanceSession): boolean {
  return session.records.some(isRecordAttended);
}

export function calculateAttendanceRate(present: number, late: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round(((present + late) / total) * 100);
}

export function summarizeAttendanceRecords(
  records: readonly AttendanceRecord[],
): AttendanceSummaryCounts {
  let present = 0;
  let late = 0;
  let excused = 0;
  let absent = 0;

  for (const record of records) {
    switch (record.status) {
      case 'present':
        present += 1;
        break;
      case 'late':
        late += 1;
        break;
      case 'excused':
        excused += 1;
        break;
      case 'absent':
        absent += 1;
        break;
    }
  }

  const total = present + late + excused + absent;
  return {
    total,
    present,
    late,
    excused,
    absent,
    attendanceRate: calculateAttendanceRate(present, late, total),
  };
}

export function filterAttendanceSessions(
  sessions: readonly AttendanceSession[],
  groups: readonly TrainingGroup[],
  filter: AttendanceReportFilter,
): readonly AttendanceSession[] {
  const groupMap = new Map(groups.map((group) => [group.id, group]));

  return sessions
    .filter((session) => {
      if (!isConductedSession(session)) {
        return false;
      }
      if (filter.month !== 'all' && session.month !== filter.month) {
        return false;
      }
      if (filter.groupId !== 'all' && session.groupId !== filter.groupId) {
        return false;
      }
      if (filter.coachId !== 'all') {
        const group = groupMap.get(session.groupId);
        if (!group || !group.coachIds.includes(filter.coachId)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      const monthCmp = b.month.localeCompare(a.month);
      return monthCmp !== 0 ? monthCmp : a.slotNumber - b.slotNumber;
    });
}

function makeManualAmountMap(monthlyAmounts: readonly MonthlyAthleteAmount[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of monthlyAmounts) {
    map.set(`${item.groupId}|${item.month}|${item.athleteId}`, item.amount);
  }
  return map;
}

/**
 * Expands a group's conducted sessions against its expected roster (group.athleteIds union
 * anyone marked in that session), treating unchecked athletes as 'absent' so attendance %
 * and К-ть трен always tie out with the checkbox matrix.
 */
function buildMatrixRecordsForSessions(
  groups: readonly TrainingGroup[],
  sessions: readonly AttendanceSession[],
): {
  readonly recordsBySession: Map<string, readonly AttendanceRecord[]>;
  readonly groupMonthCounts: Map<string, number>;
  readonly groupMonthAthletes: Map<string, Set<string>>;
} {
  const groupMap = new Map(groups.map((group) => [group.id, group]));
  const recordsBySession = new Map<string, readonly AttendanceRecord[]>();
  const groupMonthCounts = new Map<string, number>();
  const groupMonthAthletes = new Map<string, Set<string>>();

  for (const session of sessions) {
    if (!isConductedSession(session)) {
      continue;
    }
    const group = groupMap.get(session.groupId);
    const savedMap = new Map(session.records.map((rec) => [rec.athleteId, rec]));
    const athleteIds = new Set<string>(group ? group.athleteIds : []);
    for (const rec of session.records) {
      athleteIds.add(rec.athleteId);
    }

    const expanded: AttendanceRecord[] = [];
    for (const athleteId of athleteIds) {
      const saved = savedMap.get(athleteId);
      const attended = saved !== undefined && isRecordAttended(saved);
      const status: AttendanceStatus = attended ? saved.status : 'absent';
      expanded.push({ athleteId, status, note: saved?.note ?? '' });

      const gmKey = `${session.groupId}|${session.month}`;
      const athSet = groupMonthAthletes.get(gmKey) ?? new Set<string>();
      athSet.add(athleteId);
      groupMonthAthletes.set(gmKey, athSet);

      if (attended) {
        const gmaKey = `${session.groupId}|${session.month}|${athleteId}`;
        groupMonthCounts.set(gmaKey, (groupMonthCounts.get(gmaKey) ?? 0) + 1);
      }
    }

    recordsBySession.set(session.id, expanded);
  }

  return { recordsBySession, groupMonthCounts, groupMonthAthletes };
}

export function computeOverallAttendanceSummary(
  sessions: readonly AttendanceSession[],
  groups: readonly TrainingGroup[] = [],
  monthlyAmounts: readonly MonthlyAthleteAmount[] = [],
): {
  readonly sessionsCount: number;
  readonly totalAmount: number;
  readonly summary: AttendanceSummaryCounts;
} {
  const conducted = sessions.filter(isConductedSession);
  if (groups.length === 0) {
    const rawRecords: AttendanceRecord[] = [];
    for (const session of conducted) {
      for (const rec of session.records) {
        rawRecords.push(rec);
      }
    }
    return {
      sessionsCount: conducted.length,
      totalAmount: 0,
      summary: summarizeAttendanceRecords(rawRecords),
    };
  }

  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const manualMap = makeManualAmountMap(monthlyAmounts);
  const { recordsBySession, groupMonthCounts, groupMonthAthletes } = buildMatrixRecordsForSessions(
    groups,
    conducted,
  );

  const allRecords: AttendanceRecord[] = [];
  for (const session of conducted) {
    const expanded = recordsBySession.get(session.id) ?? [];
    for (const rec of expanded) {
      allRecords.push(rec);
    }
  }

  let totalAmount = 0;
  for (const [gmKey, athSet] of groupMonthAthletes.entries()) {
    const [groupId, month] = gmKey.split('|');
    const group = groupMap.get(groupId ?? '');
    const price = group?.sessionPrice ?? 0;
    for (const athleteId of athSet) {
      const key = `${groupId}|${month}|${athleteId}`;
      const count = groupMonthCounts.get(key) ?? 0;
      const manual = manualMap.has(key) ? (manualMap.get(key) ?? null) : null;
      totalAmount += resolveAthleteMonthlyAmount(count, price, manual);
    }
  }

  return {
    sessionsCount: conducted.length,
    totalAmount,
    summary: summarizeAttendanceRecords(allRecords),
  };
}

export function computeGroupAttendanceReport(
  groups: readonly TrainingGroup[],
  coaches: readonly Coach[],
  sessions: readonly AttendanceSession[],
  monthlyAmounts: readonly MonthlyAthleteAmount[] = [],
): readonly GroupAttendanceReportRow[] {
  const coachNameMap = new Map(coaches.map((coach) => [coach.id, coach.fullName]));
  const conducted = sessions.filter(isConductedSession);
  const manualMap = makeManualAmountMap(monthlyAmounts);
  const { recordsBySession, groupMonthCounts, groupMonthAthletes } = buildMatrixRecordsForSessions(
    groups,
    conducted,
  );

  return groups
    .map((group) => {
      const groupSessions = conducted.filter((session) => session.groupId === group.id);
      const groupRecords: AttendanceRecord[] = [];
      for (const session of groupSessions) {
        const expanded = recordsBySession.get(session.id) ?? [];
        for (const record of expanded) {
          groupRecords.push(record);
        }
      }

      let totalAmount = 0;
      for (const [gmKey, athSet] of groupMonthAthletes.entries()) {
        if (!gmKey.startsWith(`${group.id}|`)) {
          continue;
        }
        const month = gmKey.split('|')[1] ?? '';
        for (const athleteId of athSet) {
          const key = `${group.id}|${month}|${athleteId}`;
          const count = groupMonthCounts.get(key) ?? 0;
          const manual = manualMap.has(key) ? (manualMap.get(key) ?? null) : null;
          totalAmount += resolveAthleteMonthlyAmount(count, group.sessionPrice, manual);
        }
      }

      const coachNames = group.coachIds
        .map((id) => coachNameMap.get(id))
        .filter((name): name is string => Boolean(name));

      return {
        group,
        coachNames,
        sessionsCount: groupSessions.length,
        totalAmount,
        summary: summarizeAttendanceRecords(groupRecords),
      };
    })
    .sort((a, b) => {
      if (b.sessionsCount !== a.sessionsCount) {
        return b.sessionsCount - a.sessionsCount;
      }
      return a.group.name.localeCompare(b.group.name, 'uk');
    });
}

export function computeCoachAttendanceReport(
  coaches: readonly Coach[],
  groups: readonly TrainingGroup[],
  sessions: readonly AttendanceSession[],
  monthlyAmounts: readonly MonthlyAthleteAmount[] = [],
): readonly CoachAttendanceReportRow[] {
  const conducted = sessions.filter(isConductedSession);
  const groupRows = computeGroupAttendanceReport(groups, coaches, conducted, monthlyAmounts);
  const groupRowMap = new Map(groupRows.map((row) => [row.group.id, row]));
  const { recordsBySession } = buildMatrixRecordsForSessions(groups, conducted);

  return coaches
    .map((coach) => {
      const assignedGroups = groups.filter((group) => group.coachIds.includes(coach.id));
      const assignedGroupIds = new Set(assignedGroups.map((group) => group.id));
      const coachSessions = conducted.filter((session) => assignedGroupIds.has(session.groupId));
      const coachRecords: AttendanceRecord[] = [];
      for (const session of coachSessions) {
        const expanded = recordsBySession.get(session.id) ?? [];
        for (const record of expanded) {
          coachRecords.push(record);
        }
      }
      let totalAmount = 0;
      for (const group of assignedGroups) {
        totalAmount += groupRowMap.get(group.id)?.totalAmount ?? 0;
      }

      return {
        coach,
        assignedGroupsCount: assignedGroups.length,
        assignedGroupNames: assignedGroups.map((group) => group.name),
        sessionsCount: coachSessions.length,
        totalAmount,
        summary: summarizeAttendanceRecords(coachRecords),
      };
    })
    .sort((a, b) => {
      if (b.sessionsCount !== a.sessionsCount) {
        return b.sessionsCount - a.sessionsCount;
      }
      if (b.summary.attendanceRate !== a.summary.attendanceRate) {
        return b.summary.attendanceRate - a.summary.attendanceRate;
      }
      return a.coach.fullName.localeCompare(b.coach.fullName, 'uk');
    });
}

export function computeAthleteAttendanceReport(
  athletes: readonly Athlete[],
  groups: readonly TrainingGroup[],
  sessions: readonly AttendanceSession[],
  monthlyAmounts: readonly MonthlyAthleteAmount[] = [],
): readonly AthleteAttendanceReportRow[] {
  const groupMap = new Map(groups.map((group) => [group.id, group]));
  const conducted = sessions.filter(isConductedSession);
  const manualMap = makeManualAmountMap(monthlyAmounts);
  const { recordsBySession, groupMonthCounts, groupMonthAthletes } = buildMatrixRecordsForSessions(
    groups,
    conducted,
  );

  const recordsByAthlete = new Map<string, AttendanceRecord[]>();
  const sessionsByAthlete = new Map<string, Set<string>>();
  const groupNamesByAthlete = new Map<string, Set<string>>();
  const amountByAthlete = new Map<string, number>();

  for (const session of conducted) {
    const groupName = groupMap.get(session.groupId)?.name;
    const expanded = recordsBySession.get(session.id) ?? [];
    for (const record of expanded) {
      const list = recordsByAthlete.get(record.athleteId) ?? [];
      list.push(record);
      recordsByAthlete.set(record.athleteId, list);

      const sessionIds = sessionsByAthlete.get(record.athleteId) ?? new Set<string>();
      sessionIds.add(session.id);
      sessionsByAthlete.set(record.athleteId, sessionIds);

      if (groupName) {
        const gNames = groupNamesByAthlete.get(record.athleteId) ?? new Set<string>();
        gNames.add(groupName);
        groupNamesByAthlete.set(record.athleteId, gNames);
      }
    }
  }

  for (const [gmKey, athSet] of groupMonthAthletes.entries()) {
    const [groupId, month] = gmKey.split('|');
    const price = groupMap.get(groupId ?? '')?.sessionPrice ?? 0;
    for (const athleteId of athSet) {
      const key = `${groupId}|${month}|${athleteId}`;
      const count = groupMonthCounts.get(key) ?? 0;
      const manual = manualMap.has(key) ? (manualMap.get(key) ?? null) : null;
      const resolved = resolveAthleteMonthlyAmount(count, price, manual);
      amountByAthlete.set(athleteId, (amountByAthlete.get(athleteId) ?? 0) + resolved);
    }
  }

  const rows: AthleteAttendanceReportRow[] = [];
  for (const athlete of athletes) {
    const records = recordsByAthlete.get(athlete.id);
    if (!records || records.length === 0) {
      continue;
    }
    const groupNames = Array.from(groupNamesByAthlete.get(athlete.id) ?? []).sort((a, b) =>
      a.localeCompare(b, 'uk'),
    );
    rows.push({
      athlete,
      groupNames,
      sessionsCount: sessionsByAthlete.get(athlete.id)?.size ?? 0,
      totalAmount: amountByAthlete.get(athlete.id) ?? 0,
      summary: summarizeAttendanceRecords(records),
    });
  }

  return rows.sort((a, b) => a.athlete.fullName.localeCompare(b.athlete.fullName, 'uk'));
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildAttendanceReportCsv(
  periodLabel: string,
  overall: {
    readonly sessionsCount: number;
    readonly totalAmount: number;
    readonly summary: AttendanceSummaryCounts;
  },
  groupRows: readonly GroupAttendanceReportRow[],
  coachRows: readonly CoachAttendanceReportRow[],
  athleteRows: readonly AthleteAttendanceReportRow[],
): string {
  const lines: string[] = [];
  const pushRow = (cells: readonly (string | number)[]): void => {
    lines.push(cells.map(escapeCsvCell).join(','));
  };

  pushRow(['Загальний звіт відвідуваності — Сонсуквон ITF']);
  pushRow(['Період', periodLabel]);
  pushRow(['Проведено тренувань', overall.sessionsCount]);
  pushRow(['Усього відвідувань (К-ть трен)', overall.summary.present + overall.summary.late]);
  pushRow(['Середня відвідуваність (%)', overall.summary.attendanceRate]);
  pushRow(['Загальна сума (грн)', overall.totalAmount]);
  lines.push('');

  pushRow(['ЗВЕДЕННЯ ПО ГРУПАХ']);
  pushRow([
    'Група',
    'Статус',
    'Закріплені тренери',
    'Тренувань',
    'К-ть трен (відвідувань)',
    'Відвідуваність (%)',
    'Сума (грн)',
  ]);
  for (const row of groupRows) {
    pushRow([
      row.group.name,
      row.group.active ? 'Активна' : 'Архівна',
      row.coachNames.join('; '),
      row.sessionsCount,
      row.summary.present + row.summary.late,
      row.summary.attendanceRate,
      row.totalAmount,
    ]);
  }
  lines.push('');

  pushRow(['ЗВЕДЕННЯ ПО ТРЕНЕРАХ']);
  pushRow([
    'Тренер',
    'Закріплені групи',
    'Тренувань у групах',
    'К-ть трен (відвідувань)',
    'Відвідуваність (%)',
    'Сума (грн)',
  ]);
  for (const row of coachRows) {
    pushRow([
      row.coach.fullName,
      row.assignedGroupNames.join('; '),
      row.sessionsCount,
      row.summary.present + row.summary.late,
      row.summary.attendanceRate,
      row.totalAmount,
    ]);
  }
  lines.push('');

  pushRow(['ДЕТАЛІЗАЦІЯ ПО СПОРТСМЕНАХ']);
  pushRow([
    '№',
    'ПІБ',
    'Групи',
    'К-ть трен',
    'Усього тренувань',
    'Відвідуваність (%)',
    'Сума (грн)',
  ]);
  athleteRows.forEach((row, index) => {
    pushRow([
      index + 1,
      row.athlete.fullName,
      row.groupNames.join('; '),
      row.summary.present + row.summary.late,
      row.sessionsCount,
      row.summary.attendanceRate,
      row.totalAmount,
    ]);
  });

  return `\uFEFF${lines.join('\r\n')}`;
}
