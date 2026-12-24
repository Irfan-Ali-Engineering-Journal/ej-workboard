import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiRequest,
  ApiRequestError,
  clearSessionTokens,
  getSessionTokens,
  registerUnauthorizedHandler,
  setSessionTokens,
} from './api-client';

describe('apiRequest', () => {
  beforeEach(() => {
    clearSessionTokens();
    registerUnauthorizedHandler(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls same-origin /api and injects Bearer token', async () => {
    setSessionTokens({ accessToken: 'acc-1', refreshToken: 'ref-1' });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await apiRequest<{ ok: boolean }>('/projects');

    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/projects',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer acc-1',
        }),
      }),
    );
  });

  it('normalizes 403/422/500 errors into ApiRequestError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            statusCode: 422,
            error: 'Unprocessable Entity',
            message: 'Assignee must be an active member',
          }),
          { status: 422 },
        ),
      ),
    );

    await expect(apiRequest('/tasks')).rejects.toMatchObject({
      name: 'ApiRequestError',
      statusCode: 422,
      message: 'Assignee must be an active member',
    });
  });

  it('refreshes once on 401 and retries the request without looping', async () => {
    setSessionTokens({ accessToken: 'expired-acc', refreshToken: 'ref-1' });
    const unauthorizedSpy = vi.fn();
    registerUnauthorizedHandler(unauthorizedSpy);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Expired' }), { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ accessToken: 'new-acc', refreshToken: 'ref-2' }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'p-1' }), { status: 200 }));

    vi.stubGlobal('fetch', fetchMock);

    const res = await apiRequest<{ id: string }>('/projects/p-1');

    expect(res.id).toBe('p-1');
    expect(getSessionTokens()?.accessToken).toBe('new-acc');
    expect(unauthorizedSpy).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('clears session and invokes unauthorizedHandler when retried request still returns 401', async () => {
    setSessionTokens({ accessToken: 'expired-acc', refreshToken: 'ref-1' });
    const unauthorizedSpy = vi.fn();
    registerUnauthorizedHandler(unauthorizedSpy);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ accessToken: 'new-acc', refreshToken: 'ref-2' }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response('{}', { status: 401 }));

    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/auth/me')).rejects.toBeInstanceOf(ApiRequestError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(getSessionTokens()).toBeNull();
    expect(unauthorizedSpy).toHaveBeenCalledTimes(1);
  });
});
