'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, AuthUser } from '@/lib/api';

interface ParentBatch {
  id: string;
  name: string;
  mappings: Array<{ flowdeskBatchId: string; flowdeskBatch: { name: string } }>;
}

interface EnrollmentRow {
  id: string;
  flowdeskBatchId: string;
  student: { id: string; fullName: string; phoneNormalized: string };
}

interface AttendanceReport {
  summary: {
    totalRecordedSessions: number;
    presentCount: number;
    absentCount: number;
    lateCount: number;
    attendancePercentage: number | null;
    lateWeightingStatus: string;
  };
  sessions: Array<{
    id: string;
    attendanceDate: string;
    sessionType: 'MORNING' | 'AFTERNOON';
    status: 'PRESENT' | 'ABSENT' | 'LATE';
    student: { fullName: string; phoneNormalized: string };
    enrollment: { flowdeskBatchId: string };
  }>;
}

function AttendanceContent({ user }: { user: AuthUser }) {
  const [parentBatches, setParentBatches] = useState<ParentBatch[]>([]);
  const [selectedParentBatchId, setSelectedParentBatchId] = useState('');
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessionType, setSessionType] = useState<'MORNING' | 'AFTERNOON'>('MORNING');
  const [statuses, setStatuses] = useState<Record<string, 'PRESENT' | 'ABSENT' | 'LATE'>>({});
  const [report, setReport] = useState<AttendanceReport | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ parentBatches: ParentBatch[] }>('/parent-batches')
      .then((res) => {
        setParentBatches(res.parentBatches);
        if (res.parentBatches[0]) {
          setSelectedParentBatchId(res.parentBatches[0].id);
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selectedParentBatchId) return;
    Promise.all([
      apiFetch<{ enrollments: EnrollmentRow[] }>(`/parent-batches/${selectedParentBatchId}/students`),
      apiFetch<AttendanceReport>(`/attendance/reports?parentBatchId=${selectedParentBatchId}`)
    ])
      .then(([stRes, repRes]) => {
        setEnrollments(stRes.enrollments);
        const init: Record<string, 'PRESENT' | 'ABSENT' | 'LATE'> = {};
        stRes.enrollments.forEach((e) => {
          init[e.id] = 'PRESENT';
        });
        setStatuses(init);
        setReport(repRes);
      })
      .catch((err) => setError(err.message));
  }, [selectedParentBatchId]);

  async function handleSaveAttendance(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const records = enrollments.map((enr) => ({
        enrollmentId: enr.id,
        status: statuses[enr.id] ?? 'PRESENT'
      }));
      await apiFetch('/attendance/sessions', {
        method: 'POST',
        body: JSON.stringify({
          attendanceDate,
          sessionType,
          parentBatchId: selectedParentBatchId || undefined,
          records
        })
      });
      setMessage('Session attendance recorded. Saved records are locked for Trainers.');
      const repRes = await apiFetch<AttendanceReport>(
        `/attendance/reports?parentBatchId=${selectedParentBatchId}`
      );
      setReport(repRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save attendance');
    }
  }

  async function handleAdminCorrection(sessionId: string, newStatus: 'PRESENT' | 'ABSENT' | 'LATE') {
    const reason = window.prompt(`Enter audit reason for correcting status to ${newStatus}:`);
    if (!reason || reason.trim().length < 3) return;
    try {
      await apiFetch(`/attendance/sessions/${sessionId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, reason })
      });
      setMessage('Attendance corrected and recorded in audit log.');
      const repRes = await apiFetch<AttendanceReport>(
        `/attendance/reports?parentBatchId=${selectedParentBatchId}`
      );
      setReport(repRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Correction failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-mos-navy">Session Attendance</h1>
        <p className="text-sm text-slate-600">
          Independent Morning &amp; Afternoon sessions. Trainers cannot edit saved records; Admins
          can apply audited corrections.
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <form
        onSubmit={handleSaveAttendance}
        className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm"
      >
        <div className="mb-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Parent Batch</label>
            <select
              value={selectedParentBatchId}
              onChange={(e) => setSelectedParentBatchId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {parentBatches.map((pb) => (
                <option key={pb.id} value={pb.id}>
                  {pb.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Date</label>
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Session</label>
            <select
              value={sessionType}
              onChange={(e) => setSessionType(e.target.value as 'MORNING' | 'AFTERNOON')}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="MORNING">Morning</option>
              <option value="AFTERNOON">Afternoon</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Student</th>
                <th className="py-2 pr-4">Phone</th>
                <th className="py-2 pr-4">Sub-Batch</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enrollments.map((enr) => (
                <tr key={enr.id}>
                  <td className="py-2 pr-4 font-medium text-mos-navy">{enr.student.fullName}</td>
                  <td className="py-2 pr-4 tabular-nums">{enr.student.phoneNormalized}</td>
                  <td className="py-2 pr-4 text-xs text-slate-600">{enr.flowdeskBatchId}</td>
                  <td className="py-2">
                    <select
                      value={statuses[enr.id] ?? 'PRESENT'}
                      onChange={(e) =>
                        setStatuses((prev) => ({
                          ...prev,
                          [enr.id]: e.target.value as 'PRESENT' | 'ABSENT' | 'LATE'
                        }))
                      }
                      className="rounded border border-slate-300 px-2 py-1 text-xs"
                    >
                      <option value="PRESENT">Present</option>
                      <option value="ABSENT">Absent</option>
                      <option value="LATE">Late</option>
                    </select>
                  </td>
                </tr>
              ))}
              {enrollments.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-slate-500">
                    No enrolled students in this Parent Batch yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <button
          type="submit"
          disabled={enrollments.length === 0}
          className="mt-4 rounded-md bg-mos-blue px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Save Session Attendance
        </button>
      </form>

      {report && (
        <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-mos-navy">Parent Batch Attendance Report</h2>
          <div className="mb-4 grid gap-3 sm:grid-cols-5">
            <div className="rounded border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Total Sessions</div>
              <div className="text-xl font-bold tabular-nums">{report.summary.totalRecordedSessions}</div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Present</div>
              <div className="text-xl font-bold text-emerald-700 tabular-nums">
                {report.summary.presentCount}
              </div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Absent</div>
              <div className="text-xl font-bold text-red-700 tabular-nums">
                {report.summary.absentCount}
              </div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Late</div>
              <div className="text-xl font-bold text-amber-700 tabular-nums">
                {report.summary.lateCount}
              </div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Attendance %</div>
              <div className="text-xs font-medium text-amber-700">
                Pending Late Weighting Rule
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Session</th>
                  <th className="py-2 pr-4">Student</th>
                  <th className="py-2 pr-4">Status</th>
                  {user.role === 'ADMIN' && <th className="py-2">Admin Correction</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-4 tabular-nums">{s.attendanceDate.slice(0, 10)}</td>
                    <td className="py-2 pr-4">{s.sessionType}</td>
                    <td className="py-2 pr-4 font-medium">{s.student.fullName}</td>
                    <td className="py-2 pr-4">{s.status}</td>
                    {user.role === 'ADMIN' && (
                      <td className="py-2">
                        <div className="flex gap-1.5">
                          {(['PRESENT', 'ABSENT', 'LATE'] as const)
                            .filter((st) => st !== s.status)
                            .map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => handleAdminCorrection(s.id, st)}
                                className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-100"
                              >
                                Set {st}
                              </button>
                            ))}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AttendancePage() {
  return <AppShell>{(user) => <AttendanceContent user={user} />}</AppShell>;
}
