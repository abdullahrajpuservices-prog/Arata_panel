import type { AuditEntry } from './auth-types.ts';
import type { AdminAction } from './contracts.ts';

export interface AdminStore {
  writeAudit(entry: AuditEntry): Promise<void>;
  applyAction(action: AdminAction): Promise<void>;
  readAction?(action: AdminAction): Promise<unknown>;
}
