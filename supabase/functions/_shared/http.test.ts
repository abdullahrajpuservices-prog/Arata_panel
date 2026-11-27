import { describe, expect, it } from 'vitest';
import { corsHeaders, isOriginAllowed } from './http.ts';

describe('edge CORS origin matching', () => {
  const allowed = ['https://*.netlify.app', 'http://localhost:5173'];

  it('matches exact origins and wildcard subdomains over matching protocol', () => {
    expect(isOriginAllowed('http://localhost:5173', allowed)).toBe(true);
    expect(isOriginAllowed('https://arata-panel.netlify.app', allowed)).toBe(true);
    expect(isOriginAllowed('https://deploy-preview-42--arata.netlify.app', allowed)).toBe(true);
  });

  it('rejects mismatched protocols, ports, lookalike suffixes, and foreign domains', () => {
    expect(isOriginAllowed('http://arata-panel.netlify.app', allowed)).toBe(false);
    expect(isOriginAllowed('https://arata.netlify.app:8443', allowed)).toBe(false);
    expect(isOriginAllowed('https://fake-netlify.app', allowed)).toBe(false);
    expect(isOriginAllowed('https://evil.com', allowed)).toBe(false);
  });

  it('allows apikey and x-client-info headers on accepted origins', () => {
    const okHeaders = corsHeaders('https://arata-panel.netlify.app', allowed);
    expect(okHeaders.get('Access-Control-Allow-Origin')).toBe('https://arata-panel.netlify.app');
    expect(okHeaders.get('Access-Control-Allow-Headers')).toContain('apikey');
    expect(okHeaders.get('Access-Control-Allow-Headers')).toContain('x-client-info');

    const deniedHeaders = corsHeaders('https://evil.com', allowed);
    expect(deniedHeaders.get('Access-Control-Allow-Origin')).toBeNull();
  });
});
