export type CrmModuleId =
  | 'dashboard'
  | 'athletes'
  | 'groups'
  | 'coaches'
  | 'competitions'
  | 'applications'
  | 'attestations'
  | 'ratings'
  | 'season_best'
  | 'management';

export type ConfigurableModuleId = Exclude<CrmModuleId, 'management'>;
export type DataScope = 'own' | 'all';
export type AttendanceEditPeriod = 'current_month' | 'any_month';

export interface DashboardPermissions {
  readonly enabled: boolean;
  readonly scope: DataScope;
}

export interface AthletesPermissions {
  readonly enabled: boolean;
  readonly scope: DataScope;
  readonly create: boolean;
  readonly edit: boolean;
  readonly changeBelt: boolean;
  readonly reassignCoach: boolean;
  readonly delete: boolean;
}

export interface GroupsPermissions {
  readonly enabled: boolean;
  readonly groupsScope: DataScope;
  readonly studentsScope: DataScope;
  readonly markAttendance: boolean;
  readonly attendancePeriod: AttendanceEditPeriod;
  readonly editAmounts: boolean;
  readonly manageGroups: boolean;
  readonly viewReport: boolean;
}

export interface CoachesPermissions {
  readonly enabled: boolean;
  readonly viewRatings: boolean;
  readonly viewProfiles: boolean;
  readonly manage: boolean;
}

export interface CompetitionsPermissions {
  readonly enabled: boolean;
  readonly manage: boolean;
  readonly manageResults: boolean;
}

export interface ApplicationsPermissions {
  readonly enabled: boolean;
  readonly scope: DataScope;
  readonly submit: boolean;
  readonly withdraw: boolean;
  readonly approve: boolean;
}

export interface AttestationsPermissions {
  readonly enabled: boolean;
  readonly scope: DataScope;
  readonly manageSessions: boolean;
  readonly addCandidate: boolean;
  readonly evaluate: boolean;
}

export interface RatingsPermissions {
  readonly enabled: boolean;
  readonly scope: DataScope;
}

export interface SeasonBestPermissions {
  readonly enabled: boolean;
  readonly approve: boolean;
}

export interface RoleModulePermissions {
  readonly dashboard: DashboardPermissions;
  readonly athletes: AthletesPermissions;
  readonly groups: GroupsPermissions;
  readonly coaches: CoachesPermissions;
  readonly competitions: CompetitionsPermissions;
  readonly applications: ApplicationsPermissions;
  readonly attestations: AttestationsPermissions;
  readonly ratings: RatingsPermissions;
  readonly season_best: SeasonBestPermissions;
}

export interface RoleModel {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly systemDefault?: boolean;
  readonly permissions: RoleModulePermissions;
}

export interface UserAccount {
  readonly id: string;
  readonly email: string;
  readonly password: string;
  readonly name: string;
  readonly title: string;
  readonly isHeadAdmin: boolean;
  readonly coachId: string | null;
  readonly roleModelId: string | null;
  readonly active: boolean;
}

export interface RbacState {
  readonly version: number;
  readonly roleModels: readonly RoleModel[];
  readonly userAccounts: readonly UserAccount[];
}

export interface CrmModuleMeta {
  readonly id: ConfigurableModuleId;
  readonly route: string;
  readonly label: string;
  readonly icon: string;
  readonly description: string;
}

export const CRM_MODULE_CATALOG: readonly CrmModuleMeta[] = [
  {
    id: 'groups',
    route: '/groups',
    label: 'Групи та відвідуваність',
    icon: 'group_work',
    description: 'Навчальні групи, журнал присутності, тарифи та звітність відвідуваності',
  },
  {
    id: 'dashboard',
    route: '/dashboard',
    label: 'Огляд клубу',
    icon: 'dashboard',
    description: 'Зведена панель показників клубу, найближчі турніри та топ сезону',
  },
  {
    id: 'athletes',
    route: '/athletes',
    label: 'Спортсмени',
    icon: 'groups',
    description: 'База спортсменів, пояси, редагування анкет та переведення між тренерами',
  },
  {
    id: 'coaches',
    route: '/coaches',
    label: 'Тренери',
    icon: 'sports_martial_arts',
    description: 'Рейтинг тренерів, описи профілів та керування тренерським складом',
  },
  {
    id: 'competitions',
    route: '/competitions',
    label: 'Календар змагань',
    icon: 'event',
    description: 'Створення турнірів, внесення та редагування результатів виступів',
  },
  {
    id: 'applications',
    route: '/applications',
    label: 'Заявки на турнір',
    icon: 'assignment',
    description: 'Подача, відкликання та підтвердження заявок спортсменів на змагання',
  },
  {
    id: 'attestations',
    route: '/attestations',
    label: 'Атестація',
    icon: 'workspace_premium',
    description: 'Сесії атестацій, подання кандидатів та присвоєння поясів',
  },
  {
    id: 'ratings',
    route: '/ratings',
    label: 'Рейтинг змагань',
    icon: 'leaderboard',
    description: 'Загальний рейтинг спортсменів за зайнятими місцями та кількістю участей',
  },
  {
    id: 'season_best',
    route: '/season-best',
    label: 'Кращий спортсмен сезону',
    icon: 'emoji_events',
    description: 'Окремий залік сезону та допуск спортсменів до фінального рейтингу',
  },
];

export const MODULE_ROUTE_MAP: Readonly<Record<CrmModuleId, string>> = {
  dashboard: '/dashboard',
  athletes: '/athletes',
  groups: '/groups',
  coaches: '/coaches',
  competitions: '/competitions',
  applications: '/applications',
  attestations: '/attestations',
  ratings: '/ratings',
  season_best: '/season-best',
  management: '/management',
};

export const ROUTE_DISPLAY_ORDER: readonly CrmModuleId[] = [
  'dashboard',
  'athletes',
  'groups',
  'coaches',
  'competitions',
  'applications',
  'attestations',
  'ratings',
  'season_best',
  'management',
];

export const SEASON_MODULES: readonly CrmModuleId[] = [
  'dashboard',
  'coaches',
  'competitions',
  'ratings',
  'season_best',
];

export function createEmptyPermissions(): RoleModulePermissions {
  return {
    dashboard: { enabled: false, scope: 'own' },
    athletes: {
      enabled: false,
      scope: 'own',
      create: false,
      edit: false,
      changeBelt: false,
      reassignCoach: false,
      delete: false,
    },
    groups: {
      enabled: false,
      groupsScope: 'own',
      studentsScope: 'own',
      markAttendance: false,
      attendancePeriod: 'current_month',
      editAmounts: false,
      manageGroups: false,
      viewReport: false,
    },
    coaches: {
      enabled: false,
      viewRatings: false,
      viewProfiles: false,
      manage: false,
    },
    competitions: {
      enabled: false,
      manage: false,
      manageResults: false,
    },
    applications: {
      enabled: false,
      scope: 'own',
      submit: false,
      withdraw: false,
      approve: false,
    },
    attestations: {
      enabled: false,
      scope: 'own',
      manageSessions: false,
      addCandidate: false,
      evaluate: false,
    },
    ratings: { enabled: false, scope: 'own' },
    season_best: { enabled: false, approve: false },
  };
}

export function createCoachDefaultPermissions(): RoleModulePermissions {
  return {
    dashboard: { enabled: false, scope: 'own' },
    athletes: {
      enabled: false,
      scope: 'own',
      create: true,
      edit: true,
      changeBelt: false,
      reassignCoach: false,
      delete: false,
    },
    groups: {
      enabled: true,
      groupsScope: 'own',
      studentsScope: 'own',
      markAttendance: true,
      attendancePeriod: 'current_month',
      editAmounts: false,
      manageGroups: false,
      viewReport: false,
    },
    coaches: {
      enabled: false,
      viewRatings: true,
      viewProfiles: true,
      manage: false,
    },
    competitions: {
      enabled: false,
      manage: false,
      manageResults: false,
    },
    applications: {
      enabled: false,
      scope: 'own',
      submit: true,
      withdraw: true,
      approve: false,
    },
    attestations: {
      enabled: false,
      scope: 'own',
      manageSessions: false,
      addCandidate: true,
      evaluate: false,
    },
    ratings: { enabled: false, scope: 'own' },
    season_best: { enabled: false, approve: false },
  };
}

export function createSeniorCoachPermissions(): RoleModulePermissions {
  return {
    dashboard: { enabled: true, scope: 'all' },
    athletes: {
      enabled: true,
      scope: 'all',
      create: true,
      edit: true,
      changeBelt: false,
      reassignCoach: false,
      delete: false,
    },
    groups: {
      enabled: true,
      groupsScope: 'all',
      studentsScope: 'all',
      markAttendance: true,
      attendancePeriod: 'any_month',
      editAmounts: true,
      manageGroups: false,
      viewReport: true,
    },
    coaches: {
      enabled: false,
      viewRatings: true,
      viewProfiles: true,
      manage: false,
    },
    competitions: {
      enabled: true,
      manage: false,
      manageResults: false,
    },
    applications: {
      enabled: true,
      scope: 'all',
      submit: true,
      withdraw: true,
      approve: false,
    },
    attestations: {
      enabled: true,
      scope: 'all',
      manageSessions: false,
      addCandidate: true,
      evaluate: false,
    },
    ratings: { enabled: true, scope: 'all' },
    season_best: { enabled: true, approve: false },
  };
}

export function createFullOperationalPermissions(): RoleModulePermissions {
  return {
    dashboard: { enabled: true, scope: 'all' },
    athletes: {
      enabled: true,
      scope: 'all',
      create: true,
      edit: true,
      changeBelt: true,
      reassignCoach: true,
      delete: true,
    },
    groups: {
      enabled: true,
      groupsScope: 'all',
      studentsScope: 'all',
      markAttendance: true,
      attendancePeriod: 'any_month',
      editAmounts: true,
      manageGroups: true,
      viewReport: true,
    },
    coaches: {
      enabled: true,
      viewRatings: true,
      viewProfiles: true,
      manage: true,
    },
    competitions: {
      enabled: true,
      manage: true,
      manageResults: true,
    },
    applications: {
      enabled: true,
      scope: 'all',
      submit: true,
      withdraw: true,
      approve: true,
    },
    attestations: {
      enabled: true,
      scope: 'all',
      manageSessions: true,
      addCandidate: true,
      evaluate: true,
    },
    ratings: { enabled: true, scope: 'all' },
    season_best: { enabled: true, approve: true },
  };
}

export function cloneRolePermissions(permissions: RoleModulePermissions): RoleModulePermissions {
  return {
    dashboard: { ...permissions.dashboard },
    athletes: { ...permissions.athletes },
    groups: { ...permissions.groups },
    coaches: { ...permissions.coaches },
    competitions: { ...permissions.competitions },
    applications: { ...permissions.applications },
    attestations: { ...permissions.attestations },
    ratings: { ...permissions.ratings },
    season_best: { ...permissions.season_best },
  };
}

export function getEnabledModulesSummary(permissions: RoleModulePermissions): readonly string[] {
  const summary: string[] = [];

  if (permissions.groups.enabled) {
    const details: string[] = [];
    details.push(permissions.groups.groupsScope === 'own' ? 'свої групи' : 'усі групи');
    details.push(permissions.groups.studentsScope === 'own' ? 'свої учні' : 'усі учні');
    if (permissions.groups.markAttendance) {
      details.push(
        permissions.groups.attendancePeriod === 'current_month'
          ? 'присутність: поточний місяць'
          : 'присутність: будь-який місяць',
      );
    }
    if (permissions.groups.editAmounts) {
      details.push('редагування сум');
    }
    if (permissions.groups.manageGroups) {
      details.push('керування групами');
    }
    if (permissions.groups.viewReport) {
      details.push('звіт');
    }
    summary.push(`Групи (${details.join(' · ')})`);
  }

  if (permissions.dashboard.enabled) {
    summary.push(`Огляд (${permissions.dashboard.scope === 'own' ? 'свої' : 'увесь клуб'})`);
  }

  if (permissions.athletes.enabled) {
    const details: string[] = [permissions.athletes.scope === 'own' ? 'свої' : 'усі'];
    if (permissions.athletes.create) {
      details.push('додавання');
    }
    if (permissions.athletes.edit) {
      details.push('редагування');
    }
    if (permissions.athletes.changeBelt) {
      details.push('пояси');
    }
    if (permissions.athletes.reassignCoach) {
      details.push('зміна тренера');
    }
    if (permissions.athletes.delete) {
      details.push('видалення');
    }
    summary.push(`Спортсмени (${details.join(' · ')})`);
  }

  if (permissions.coaches.enabled) {
    const details: string[] = [];
    if (permissions.coaches.viewRatings) {
      details.push('рейтинг');
    }
    if (permissions.coaches.viewProfiles) {
      details.push('профілі');
    }
    if (permissions.coaches.manage) {
      details.push('керування');
    }
    summary.push(details.length > 0 ? `Тренери (${details.join(' · ')})` : 'Тренери');
  }

  if (permissions.competitions.enabled) {
    const details: string[] = [];
    if (permissions.competitions.manage) {
      details.push('турніри');
    }
    if (permissions.competitions.manageResults) {
      details.push('результати');
    }
    summary.push(
      details.length > 0 ? `Змагання (${details.join(' · ')})` : 'Змагання (перегляд)',
    );
  }

  if (permissions.applications.enabled) {
    const details: string[] = [permissions.applications.scope === 'own' ? 'свої' : 'усі'];
    if (permissions.applications.submit) {
      details.push('подача');
    }
    if (permissions.applications.withdraw) {
      details.push('відкликання');
    }
    if (permissions.applications.approve) {
      details.push('погодження');
    }
    summary.push(`Заявки (${details.join(' · ')})`);
  }

  if (permissions.attestations.enabled) {
    const details: string[] = [permissions.attestations.scope === 'own' ? 'свої' : 'усі'];
    if (permissions.attestations.manageSessions) {
      details.push('сесії');
    }
    if (permissions.attestations.addCandidate) {
      details.push('кандидати');
    }
    if (permissions.attestations.evaluate) {
      details.push('оцінювання');
    }
    summary.push(`Атестація (${details.join(' · ')})`);
  }

  if (permissions.ratings.enabled) {
    summary.push(`Рейтинг (${permissions.ratings.scope === 'own' ? 'свої' : 'усі'})`);
  }

  if (permissions.season_best.enabled) {
    summary.push(
      permissions.season_best.approve
        ? 'Кращий сезону (перегляд · допуск)'
        : 'Кращий сезону (перегляд)',
    );
  }

  return summary;
}

export function getShortEnabledModules(permissions: RoleModulePermissions): readonly string[] {
  return CRM_MODULE_CATALOG.filter((m) => permissions[m.id].enabled).map((m) => m.label);
}
