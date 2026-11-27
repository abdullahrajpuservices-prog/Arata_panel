import { useSyncExternalStore } from 'react';
import { sessionSchema, type Session } from '@shared/contracts.ts';

const STORAGE_KEY = 'arata.session';

type Listener = () => void;

const listeners = new Set<Listener>();
let current: Session | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;

function readStoredSession(): Session | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = sessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: Session | null): void {
  try {
    if (session) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}

function isExpired(session: Session, nowMs: number): boolean {
  return session.claims.exp * 1000 <= nowMs;
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function scheduleExpiry(session: Session | null): void {
  clearTimeout(expiryTimer);
  if (!session) return;
  const remainingMs = session.claims.exp * 1000 - Date.now();
  expiryTimer = setTimeout(clearSession, Math.max(0, Math.min(remainingMs, 2 ** 31 - 1)));
}

export function setSession(session: Session): void {
  current = session;
  writeStoredSession(session);
  scheduleExpiry(session);
  notify();
}

export function clearSession(): void {
  current = null;
  writeStoredSession(null);
  scheduleExpiry(null);
  notify();
}

export function getSession(): Session | null {
  return current && !isExpired(current, Date.now()) ? current : null;
}

export function restoreSession(): void {
  const stored = readStoredSession();
  if (stored && !isExpired(stored, Date.now())) {
    current = stored;
    scheduleExpiry(stored);
  } else {
    current = null;
    writeStoredSession(null);
  }
  notify();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, getSession, () => null);
}
