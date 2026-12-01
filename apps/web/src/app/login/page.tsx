'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { apiFetch, setSessionToken } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mfaChallengeToken) {
        const mfaRes = await apiFetch<{ token?: string }>('/auth/mfa/verify', {
          method: 'POST',
          body: JSON.stringify({ mfaChallengeToken, code: mfaCode })
        });
        setSessionToken(mfaRes.token);
        router.replace('/');
        return;
      }

      const res = await apiFetch<{ mfaRequired?: boolean; mfaChallengeToken?: string; token?: string }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password })
        }
      );

      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
      } else {
        setSessionToken(res.token);
        router.replace('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-mos-bg px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-mos-surface p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-mos-navy font-bold text-white">
            MT
          </div>
          <div>
            <h1 className="text-xl font-bold text-mos-navy">MOS Tracker</h1>
            <p className="text-xs text-slate-500">Student Performance &amp; Assessment Platform</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!mfaChallengeToken ? (
            <>
              <div>
                <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@organization.com"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-mos-blue focus:outline-none focus:ring-1 focus:ring-mos-blue"
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-700">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-mos-blue focus:outline-none focus:ring-1 focus:ring-mos-blue"
                />
              </div>
            </>
          ) : (
            <div>
              <label htmlFor="mfaCode" className="mb-1 block text-sm font-medium text-slate-700">
                Authenticator MFA Code (6 digits)
              </label>
              <input
                id="mfaCode"
                type="text"
                required
                pattern="\d{6}"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-mos-blue focus:outline-none focus:ring-1 focus:ring-mos-blue"
              />
            </div>
          )}

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-mos-blue px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting ? 'Verifying...' : mfaChallengeToken ? 'Verify MFA' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
