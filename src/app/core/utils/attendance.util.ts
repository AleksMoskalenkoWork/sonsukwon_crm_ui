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
  TrainingGroup,
} from '../models/crm.models';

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
  const dateFrom = filter.dateFrom.trim();
  const dateTo = filter.dateTo.trim();

  return sessions
    .filter((session) => {
      if (dateFrom && session.date < dateFrom) {
        return false;
      }
      if (dateTo && session.date > dateTo) {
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
      const dateCmp = b.date.localeCompare(a.date);
      return dateCmp !== 0 ? dateCmp : b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function computeOverallAttendanceSummary(sessions: readonly AttendanceSession[]): {
  readonly sessionsCount: number;
  readonly summary: AttendanceSummaryCounts;
} {
  const allRecords: AttendanceRecord[] = [];
  for (const session of sessions) {
    for (const record of session.records) {
      allRecords.push(record);
    }
  }
  return {
    sessionsCount: sessions.length,
    summary: summarizeAttendanceRecords(allRecords),
  };
}

export function computeGroupAttendanceReport(
  groups: readonly TrainingGroup[],
  coaches: readonly Coach[],
  sessions: readonly AttendanceSession[],
): readonly GroupAttendanceReportRow[] {
  const coachNameMap = new Map(coaches.map((coach) => [coach.id, coach.fullName]));

  return groups
    .map((group) => {
      const groupSessions = sessions.filter((session) => session.groupId === group.id);
      const groupRecords: AttendanceRecord[] = [];
      for (const session of groupSessions) {
        for (const record of session.records) {
          groupRecords.push(record);
        }
      }
      const coachNames = group.coachIds
        .map((id) => coachNameMap.get(id))
        .filter((name): name is string => Boolean(name));

      return {
        group,
        coachNames,
        sessionsCount: groupSessions.length,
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
): readonly CoachAttendanceReportRow[] {
  return coaches
    .map((coach) => {
      const assignedGroups = groups.filter((group) => group.coachIds.includes(coach.id));
      const assignedGroupIds = new Set(assignedGroups.map((group) => group.id));
      const coachSessions = sessions.filter((session) => assignedGroupIds.has(session.groupId));
      const coachRecords: AttendanceRecord[] = [];
      for (const session of coachSessions) {
        for (const record of session.records) {
          coachRecords.push(record);
        }
      }

      return {
        coach,
        assignedGroupsCount: assignedGroups.length,
        assignedGroupNames: assignedGroups.map((group) => group.name),
        sessionsCount: coachSessions.length,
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
): readonly AthleteAttendanceReportRow[] {
  const groupNameMap = new Map(groups.map((group) => [group.id, group.name]));
  const recordsByAthlete = new Map<string, AttendanceRecord[]>();
  const sessionsByAthlete = new Map<string, Set<string>>();
  const groupNamesByAthlete = new Map<string, Set<string>>();

  for (const session of sessions) {
    const groupName = groupNameMap.get(session.groupId);
    for (const record of session.records) {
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
  overall: { readonly sessionsCount: number; readonly summary: AttendanceSummaryCounts },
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
  pushRow(['Проведено занять', overall.sessionsCount]);
  pushRow(['Усього відміток', overall.summary.total]);
  pushRow(['Присутні', overall.summary.present]);
  pushRow(['Запізнення', overall.summary.late]);
  pushRow(['Поважна причина', overall.summary.excused]);
  pushRow(['Відсутні', overall.summary.absent]);
  pushRow(['Середня відвідуваність (%)', overall.summary.attendanceRate]);
  lines.push('');

  pushRow(['ЗВЕДЕННЯ ПО ГРУПАХ']);
  pushRow([
    'Група',
    'Статус',
    'Закріплені тренери',
    'Занять',
    'Присутні',
    'Запізнення',
    'Поважна',
    'Відсутні',
    'Відвідуваність (%)',
  ]);
  for (const row of groupRows) {
    pushRow([
      row.group.name,
      row.group.active ? 'Активна' : 'Архівна',
      row.coachNames.join('; '),
      row.sessionsCount,
      row.summary.present,
      row.summary.late,
      row.summary.excused,
      row.summary.absent,
      row.summary.attendanceRate,
    ]);
  }
  lines.push('');

  pushRow(['ЗВЕДЕННЯ ПО ТРЕНЕРАХ']);
  pushRow([
    'Тренер',
    'Закріплені групи',
    'Занять у групах',
    'Присутні',
    'Запізнення',
    'Поважна',
    'Відсутні',
    'Відвідуваність (%)',
  ]);
  for (const row of coachRows) {
    pushRow([
      row.coach.fullName,
      row.assignedGroupNames.join('; '),
      row.sessionsCount,
      row.summary.present,
      row.summary.late,
      row.summary.excused,
      row.summary.absent,
      row.summary.attendanceRate,
    ]);
  }
  lines.push('');

  pushRow(['ДЕТАЛІЗАЦІЯ ПО СПОРТСМЕНАХ']);
  pushRow([
    'Спортсмен',
    'Групи',
    'Занять',
    'Присутній',
    'Запізнився',
    'Поважна',
    'Відсутній',
    'Відвідуваність (%)',
  ]);
  for (const row of athleteRows) {
    pushRow([
      row.athlete.fullName,
      row.groupNames.join('; '),
      row.sessionsCount,
      row.summary.present,
      row.summary.late,
      row.summary.excused,
      row.summary.absent,
      row.summary.attendanceRate,
    ]);
  }

  return `\uFEFF${lines.join('\r\n')}`;
}
