import { CrmState } from '../models/crm.models';

export const CURRENT_SCHEMA_VERSION = 4;

export function createEmptyCrmState(): CrmState {
  return {
    version: CURRENT_SCHEMA_VERSION,
    seasons: ['2026–2027'],
    coaches: [],
    athletes: [],
    competitions: [],
    results: [],
    applications: [],
    attestationSessions: [],
    attestationCandidates: [],
    seasonApprovals: [],
    trainingGroups: [],
    attendanceSessions: [],
    monthlyAmounts: [],
  };
}
