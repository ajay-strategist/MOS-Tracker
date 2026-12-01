'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch, AuthUser, clearSessionToken } from '@/lib/api';

interface AppShellProps {
  children: (user: AuthUser) => React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ user: AuthUser }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => router.replace('/login'))
      .finally(() => setLoading(false));
  }, [router]);

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    clearSessionToken();
    router.replace('/login');
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mos-bg">
        <div className="rounded-lg border border-slate-200 bg-mos-surface px-6 py-4 text-sm text-slate-600 shadow-sm">
          Loading MOS Tracker...
        </div>
      </div>
    );
  }

  if (!user) return null;

  const navItems = [
    { href: '/', label: 'Dashboard' },
    { href: '/batches', label: 'Batches & Students' },
    { href: '/attendance', label: 'Attendance' },
    { href: '/exams', label: 'Final Exams' },
    ...(user.role === 'ADMIN' ? [{ href: '/admin', label: 'Admin Operations' }] : [])
  ];

  return (
    <div className="min-h-screen bg-mos-bg">
      <header className="bg-mos-navy text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-mos-teal font-bold text-white">
              MT
            </div>
            <div>
              <div className="text-base font-semibold leading-tight">MOS Tracker</div>
              <div className="text-xs text-slate-300">Student Performance &amp; Assessment Platform</div>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-mos-blue text-white'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-sm font-medium">{user.fullName}</div>
              <span className="inline-block rounded bg-mos-teal/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-teal-200">
                {user.role}
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="rounded-md border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children(user)}</main>
    </div>
  );
}
