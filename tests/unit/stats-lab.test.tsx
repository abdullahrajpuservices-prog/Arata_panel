import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  ALL_PERMISSIONS,
  DEFAULT_GRADE_BANDS,
  DEFAULT_PUBLIC_SETTINGS,
  type AdminAction,
} from '@shared/contracts.ts';
import { AppProviders } from '@/app/providers.tsx';
import { SyncedStatInput } from '@/components/ui/SyncedStatInput.tsx';
import type { DataLayer } from '@/data/ports/index.ts';
import { clearSession, setSession } from '@/features/auth/session-store.ts';
import { StatsLabPage } from '@/features/stats-lab/StatsLabPage.tsx';
import { ColumnBarsChart } from '@/features/stats-lab/charts/ColumnBarsChart.tsx';
import { HexPlayerCard } from '@/features/stats-lab/charts/HexPlayerCard.tsx';
import { HorizontalBarsChart } from '@/features/stats-lab/charts/HorizontalBarsChart.tsx';
import { PolarAreaChart } from '@/features/stats-lab/charts/PolarAreaChart.tsx';
import { RadarChart } from '@/features/stats-lab/charts/RadarChart.tsx';

const SAMPLE_STATS = Array.from({ length: 10 }, (_, idx) => ({
  id: `00000000-0000-4000-8000-0000000000${String(idx + 1).padStart(2, '0')}`,
  name: `Stat ${idx + 1}`,
  description: '',
}));

function sampleValues(count: number): Record<string, number> {
  const out: Record<string, number> = {};
  SAMPLE_STATS.slice(0, count).forEach((s, i) => {
    out[s.id] = 40 + i * 5;
  });
  return out;
}

describe('Stats Lab charts, synced inputs, and batched writes', () => {
  it.each([3, 5, 8, 10])(
    'renders all 5 SVG chart types with %i axes and hidden data tables',
    (axisCount) => {
      const stats = SAMPLE_STATS.slice(0, axisCount);
      const values = sampleValues(axisCount);
      const series = [
        { id: 'p', name: 'Primary', values, kind: 'primary' as const },
        { id: 'c', name: 'Clan Avg', values, kind: 'clan_avg' as const },
      ];
      const scale = { min: 0, max: 100 };

      const { unmount } = render(
        <div>
          <RadarChart stats={stats} values={values} scale={scale} series={series} />
          <PolarAreaChart stats={stats} values={values} scale={scale} series={series} />
          <HorizontalBarsChart stats={stats} values={values} scale={scale} series={series} />
          <ColumnBarsChart stats={stats} values={values} scale={scale} series={series} />
          <HexPlayerCard
            stats={stats}
            values={values}
            scale={scale}
            series={series}
            playerName="Blaze"
          />
        </div>,
      );

      expect(screen.getAllByRole('table')).toHaveLength(5);
      expect(screen.getAllByRole('img')).toHaveLength(5);
      unmount();
    },
  );

  it('keeps SyncedStatInput slider and number field synchronized and clamped', () => {
    const onChange = vi.fn();
    render(<SyncedStatInput name="Weave" value={50} min={0} max={100} onChange={onChange} />);

    const numberInput = screen.getByRole('spinbutton', { name: /weave value/i });
    fireEvent.change(numberInput, { target: { value: '180' } });
    expect(onChange).toHaveBeenLastCalledWith(100);

    const slider = screen.getByRole('slider', { name: /weave slider/i });
    fireEvent.change(slider, { target: { value: '35' } });
    expect(onChange).toHaveBeenLastCalledWith(35);
  });

  it('shows visitor sandbox and blocks persistence while batching admin edits into a single write', async () => {
    clearSession();
    const dispatchSpy = vi.fn(async () => ({ ok: true as const, value: undefined }));
    const layer: DataLayer = {
      mode: 'local',
      auth: {
        login: async () => ({ ok: false, error: { code: 'invalid_credentials', message: 'no' } }),
        changePassword: async () => ({
          ok: false,
          error: { code: 'invalid_credentials', message: 'no' },
        }),
      },
      data: {
        readPublicSettings: async () => ({
          ok: true,
          value: {
            visitorVisibility: {
              roster: true,
              stats: true,
              leaderboard: true,
              results: false,
              wars: false,
              achievements: false,
              discordTags: false,
              notes: false,
            },
            statAxisMax: 8,
          },
        }),
        readStatsLabData: async () => ({
          ok: true,
          value: {
            stats: SAMPLE_STATS.slice(0, 7),
            statSets: [
              {
                id: '00000000-0000-4000-8000-000000000101',
                name: 'Ishin Core',
                statIds: SAMPLE_STATS.slice(0, 7).map((s) => s.id),
                scaleMin: 0,
                scaleMax: 100,
              },
            ],
            published: null,
            statAxisMax: 8,
          },
        }),
        readPanelData: async () => ({
          ok: true,
          value: {
            settings: DEFAULT_PUBLIC_SETTINGS,
            publishedStatsLab: null,
            stats: SAMPLE_STATS.slice(0, 7),
            statSets: [],
            roles: [],
            members: [],
            memberPrivate: [],
            memberStats: [],
            resultFields: [],
            results: [],
            gradeBands: [...DEFAULT_GRADE_BANDS],
            wars: [],
            achievements: [],
            memberAchievements: [],
          },
        }),
        readAuditLog: async () => ({ ok: true, value: { rows: [], total: 0 } }),
        updateVisitorVisibility: async () => ({ ok: true, value: undefined }),
        dispatchAdminAction: dispatchSpy,
      },
    };

    const user = userEvent.setup();
    const visitorRouter = createMemoryRouter(
      [{ path: '/panel/stats', element: <StatsLabPage /> }],
      {
        initialEntries: ['/panel/stats'],
      },
    );
    const { unmount } = render(
      <AppProviders dataLayer={layer}>
        <RouterProvider router={visitorRouter} />
      </AppProviders>,
    );

    expect(await screen.findByTestId('sandbox-banner')).toHaveTextContent(
      'SANDBOX — NOTHING IS SAVED',
    );
    const visitorSlider = screen.getByRole('slider', { name: /stat 1 slider/i });
    fireEvent.change(visitorSlider, { target: { value: '90' } });
    await new Promise((resolve) => setTimeout(resolve, 480));
    expect(dispatchSpy).not.toHaveBeenCalled();
    unmount();

    setSession({
      token: 'admin-token',
      claims: {
        sub: 'Blaze',
        tier: 'admin',
        perms: [...ALL_PERMISSIONS],
        mustChangePassword: false,
        viaMasterKey: false,
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
    });

    const adminRouter = createMemoryRouter([{ path: '/panel/stats', element: <StatsLabPage /> }], {
      initialEntries: ['/panel/stats'],
    });
    const adminRender = render(
      <AppProviders dataLayer={layer}>
        <RouterProvider router={adminRouter} />
      </AppProviders>,
    );

    const adminNumber = await screen.findByRole('spinbutton', { name: /stat 1 value/i });
    await user.clear(adminNumber);
    await user.type(adminNumber, '95');

    await waitFor(
      () => {
        expect(dispatchSpy).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Saved')).toBeInTheDocument();
      },
      { timeout: 1500 },
    );

    const firstCall = dispatchSpy.mock.calls[0] as unknown as [string, AdminAction];
    expect(firstCall[1].action).toBe('statsLab.savePublished');
    adminRender.unmount();
    clearSession();
  });
});
