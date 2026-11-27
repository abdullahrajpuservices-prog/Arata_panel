import type { SessionClaims } from './contracts.ts';

export interface CredentialRecord {
  saltBase64: string;
  hashBase64: string;
  iterations: number;
  mustChangePassword: boolean;
  lastChangedAtMs?: number | undefined;
}

export interface FailureRecord {
  ipHash: string;
  displayName: string;
  attemptedAtMs: number;
}

export interface AuditEntry {
  actor: string;
  tier: SessionClaims['tier'] | 'anonymous';
  action: string;
  entity: string;
  entityId: string | null;
  summary: Record<string, unknown>;
  viaMasterKey: boolean;
}

export interface AuthStore {
  readCredential(): Promise<CredentialRecord | null>;
  createCredentialIfAbsent(record: CredentialRecord): Promise<CredentialRecord>;
  replaceCredential(record: CredentialRecord): Promise<void>;
  listFailureTimestamps(ipHash: string, sinceMs: number): Promise<number[]>;
  recordFailure(failure: FailureRecord): Promise<void>;
  recordAudit(entry: AuditEntry): Promise<void>;
}

export interface AuthSecrets {
  seedAdminPassword: string | undefined;
  masterKey: string | undefined;
  sessionSecret: string;
}
