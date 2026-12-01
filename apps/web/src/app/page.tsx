'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, AuthUser } from '@/lib/api';

function DashboardContent({ user }: { user: AuthUser }) {
  const [stats, setStats] = useState({
    parentBatches: 0,
    students: 0,
    colleges: 0
  });

  useEffect(() => {
    Promise.all([
      apiFetch<{ parentBatches: unknown[] }>('/parent-batches'),
      apiFetch<{ students: unknown[] }>('/students'),
      apiFetch<{ colleges: unknown[] }>('/flowdesk/colleges')
    ])
      .then(([pb, st, col]) => {
        setStats({
          parentBatches: pb.parentBatches.length,
          students: st.students.length,
          colleges: col.colleges.length
        });
      })
      .catch(() => undefined);
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-mos-surface p-6 shadow-sm">
        <h1 className="text-xl font-bold text-mos-navy">Welcome, {user.fullName}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Signed in as <span className="font-semibold text-mos-navy">{user.role}</span>. Flowdesk
          master data is consumed read-only; MOS Tracker is authoritative for students, attendance,
          and final examinations.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Flowdesk Colleges (Cached)
          </div>
          <div className="mt-2 text-3xl font-bold text-mos-navy tabular-nums">{stats.colleges}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Parent Training Batches
          </div>
          <div className="mt-2 text-3xl font-bold text-mos-blue tabular-nums">
            {stats.parentBatches}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Master Students
          </div>
          <div className="mt-2 text-3xl font-bold text-mos-teal tabular-nums">{stats.students}</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/batches"
          className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm transition hover:border-mos-blue"
        >
          <div className="font-semibold text-mos-navy">Batches &amp; Students</div>
          <p className="mt-1 text-xs text-slate-600">
            Browse Parent Training Batches, sub-batches, and student enrollment history.
          </p>
        </Link>
        <Link
          href="/attendance"
          className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm transition hover:border-mos-blue"
        >
          <div className="font-semibold text-mos-navy">Session Attendance</div>
          <p className="mt-1 text-xs text-slate-600">
            Record Morning/Afternoon attendance and view student, batch, or college reports.
          </p>
        </Link>
        <Link
          href="/exams"
          className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm transition hover:border-mos-blue"
        >
          <div className="font-semibold text-mos-navy">Final Examinations</div>
          <p className="mt-1 text-xs text-slate-600">
            Enter/update Test &amp; Retest marks by phone lookup or report Student Not Found.
          </p>
        </Link>
        {user.role === 'ADMIN' && (
          <Link
            href="/admin"
            className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm transition hover:border-mos-teal"
          >
            <div className="font-semibold text-mos-navy">Admin Operations</div>
            <p className="mt-1 text-xs text-slate-600">
              Batch imports, Flowdesk sync, approvals, issue queue, and Google Sheets retries.
            </p>
          </Link>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  return <AppShell>{(user) => <DashboardContent user={user} />}</AppShell>;
}
