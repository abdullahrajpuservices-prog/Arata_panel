import { render, screen, waitForElementToBeRemoved } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEVELOPER_CREDIT, DeveloperWatermark } from '@/components/ui/DeveloperWatermark.tsx';
import { AppProviders } from '@/app/providers.tsx';
import { createUnconfiguredLayer } from '@/data/data-layer.ts';
import { LoginPage } from '@/features/auth/LoginPage.tsx';
import { clearSession } from '@/features/auth/session-store.ts';
import { GatePage } from '@/features/gate/GatePage.tsx';

describe('Gate screen, login validation, and developer watermark', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearSession();
  });

  it('renders the exact developer watermark text', () => {
    render(<DeveloperWatermark />);
    expect(screen.getByTestId('developer-watermark')).toHaveTextContent(DEVELOPER_CREDIT);
    expect(DEVELOPER_CREDIT).toBe('Made By @its_blaze7');
  });

  it('lets a user skip the gate intro and reveals both clan choices', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter(
      [
        { path: '/', element: <GatePage /> },
        { path: '/panel', element: <div>Panel Stub</div> },
        { path: '/login', element: <div>Login Stub</div> },
      ],
      { initialEntries: ['/'] },
    );

    render(
      <AppProviders dataLayer={createUnconfiguredLayer()}>
        <RouterProvider router={router} />
      </AppProviders>,
    );

    const skipButton = screen.getByRole('button', { name: /skip intro/i });
    await user.click(skipButton);

    await waitForElementToBeRemoved(() => screen.queryByTestId('gate-intro'));
    expect(screen.getByRole('link', { name: /enter visitor panel/i })).toHaveAttribute(
      'href',
      '/panel',
    );
    expect(screen.getByRole('link', { name: /admin sign in/i })).toHaveAttribute('href', '/login');
  });

  it('validates required login inputs client-side before sending requests', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter([{ path: '/login', element: <LoginPage /> }], {
      initialEntries: ['/login'],
    });

    render(
      <AppProviders dataLayer={createUnconfiguredLayer()}>
        <RouterProvider router={router} />
      </AppProviders>,
    );

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/display name needs at least/i)).toBeInTheDocument();
    expect(await screen.findByText(/password is required/i)).toBeInTheDocument();
  });
});
