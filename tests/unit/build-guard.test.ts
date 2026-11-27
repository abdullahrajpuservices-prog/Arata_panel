import { describe, expect, it } from 'vitest';
import { assertProductionSafe, LOCAL_MODE_BUILD_ERROR } from '../../scripts/build-guard.ts';

describe('production local-mode build guard', () => {
  it('throws when building with VITE_DATA_MODE=local or mode=local', () => {
    expect(() =>
      assertProductionSafe({
        command: 'build',
        mode: 'production',
        env: { VITE_DATA_MODE: 'local' },
      }),
    ).toThrow(LOCAL_MODE_BUILD_ERROR);

    expect(() =>
      assertProductionSafe({
        command: 'build',
        mode: 'local',
        env: {},
      }),
    ).toThrow(LOCAL_MODE_BUILD_ERROR);
  });

  it('allows dev serve in local mode and production builds in supabase mode', () => {
    expect(() =>
      assertProductionSafe({
        command: 'serve',
        mode: 'local',
        env: { VITE_DATA_MODE: 'local' },
      }),
    ).not.toThrow();

    expect(() =>
      assertProductionSafe({
        command: 'build',
        mode: 'production',
        env: { VITE_DATA_MODE: 'supabase' },
      }),
    ).not.toThrow();
  });
});
