import { createBrowserRouter, type RouteObject } from 'react-router';
import { RouteErrorPage } from './RouteErrorPage.tsx';
import { RouteFallback } from './RouteFallback.tsx';

export const appRoutes: RouteObject[] = [
  {
    path: '/',
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: RouteFallback,
    lazy: async () => ({
      Component: (await import('@/features/gate/GatePage.tsx')).GatePage,
    }),
  },
  {
    path: '/login',
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: RouteFallback,
    lazy: async () => ({
      Component: (await import('@/features/auth/LoginPage.tsx')).LoginPage,
    }),
  },
  {
    path: '/change-password',
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: RouteFallback,
    lazy: async () => ({
      Component: (await import('@/features/auth/ChangePasswordPage.tsx')).ChangePasswordPage,
    }),
  },
  {
    path: '/panel',
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: RouteFallback,
    lazy: async () => ({
      Component: (await import('./AppShell.tsx')).AppShell,
    }),
    children: [
      {
        index: true,
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('./PanelHomePage.tsx')).PanelHomePage,
        }),
      },
      {
        path: 'stats',
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('@/features/stats-lab/StatsLabPage.tsx')).StatsLabPage,
        }),
      },
      {
        path: 'members',
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('@/features/members/MembersPage.tsx')).MembersPage,
        }),
      },
      {
        path: 'members/:memberId',
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('@/features/members/MemberDetailPage.tsx')).MemberDetailPage,
        }),
      },
      {
        path: 'roles',
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('@/features/roles/RolesPage.tsx')).RolesPage,
        }),
      },
      {
        path: 'results',
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('@/features/results/ResultsPage.tsx')).ResultsPage,
        }),
      },
      {
        path: 'wars',
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('@/features/wars/WarsPage.tsx')).WarsPage,
        }),
      },
      {
        path: 'leaderboard',
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('@/features/leaderboard/LeaderboardPage.tsx')).LeaderboardPage,
        }),
      },
      {
        path: 'settings',
        ErrorBoundary: RouteErrorPage,
        HydrateFallback: RouteFallback,
        lazy: async () => ({
          Component: (await import('@/features/settings/SettingsPage.tsx')).SettingsPage,
        }),
      },
    ],
  },
  {
    path: '*',
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: RouteFallback,
    lazy: async () => ({
      Component: (await import('./NotFoundPage.tsx')).NotFoundPage,
    }),
  },
];

export function createAppRouter() {
  return createBrowserRouter(appRoutes);
}
