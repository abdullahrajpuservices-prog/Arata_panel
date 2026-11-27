export type BuildCommand = 'build' | 'serve';

export interface BuildContext {
  command: BuildCommand;
  mode: string;
  env: Readonly<Record<string, string | undefined>>;
}

export const LOCAL_MODE_BUILD_ERROR =
  'LOCAL DEV MODE is enabled (VITE_DATA_MODE=local or --mode local). A production build must never ship the local adapter. Unset VITE_DATA_MODE or set it to "supabase" and rebuild.';

export function assertProductionSafe({ command, mode, env }: BuildContext): void {
  if (command !== 'build') return;
  if (env['VITE_DATA_MODE'] === 'local' || mode === 'local' || mode === 'devlocal') {
    throw new Error(LOCAL_MODE_BUILD_ERROR);
  }
}
