import type {
  AdminAction,
  ApiErrorCode,
  AuditListQuery,
  AuditListResponse,
  ChangePasswordRequest,
  LoginRequest,
  PanelDataSnapshot,
  PublicSettings,
  PublishedStatsLab,
  Session,
  StatItem,
  StatSet,
  VisitorVisibility,
} from '@shared/contracts.ts';

export interface PortFailure {
  code: ApiErrorCode | 'network_error' | 'not_configured';
  message: string;
  retryAfterSeconds?: number | undefined;
}

export type PortResult<T> = { ok: true; value: T } | { ok: false; error: PortFailure };

export interface StatsLabSnapshot {
  stats: StatItem[];
  statSets: StatSet[];
  published: PublishedStatsLab | null;
  statAxisMax: number;
}

export interface AuthPort {
  login(request: LoginRequest): Promise<PortResult<Session>>;
  changePassword(token: string, request: ChangePasswordRequest): Promise<PortResult<Session>>;
}

export interface DataPort {
  readPublicSettings(): Promise<PortResult<PublicSettings>>;
  readStatsLabData(): Promise<PortResult<StatsLabSnapshot>>;
  readPanelData(token?: string): Promise<PortResult<PanelDataSnapshot>>;
  readAuditLog(token: string, query?: AuditListQuery): Promise<PortResult<AuditListResponse>>;
  updateVisitorVisibility(
    token: string,
    visibility: VisitorVisibility,
  ): Promise<PortResult<undefined>>;
  dispatchAdminAction(token: string, action: AdminAction): Promise<PortResult<undefined>>;
}

export interface DataLayer {
  mode: 'supabase' | 'local';
  auth: AuthPort;
  data: DataPort;
}
