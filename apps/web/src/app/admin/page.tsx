'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, AuthUser } from '@/lib/api';

interface FlowdeskBatch {
  id: string;
  name: string;
  college: { name: string };
}

interface OutboxItem {
  id: string;
  stableRecordId: string;
  status: string;
  retryCount: number;
  lastError: string | null;
}

interface NotFoundIssue {
  id: string;
  reportedPhone: string;
  status: string;
  notes: string | null;
}

interface ApprovalRequest {
  id: string;
  studentId: string;
  flowdeskCollegeId: string;
  flowdeskCourseId: string;
  flowdeskBatchId: string;
  status: string;
  reason: string;
}

function AdminContent({ user }: { user: AuthUser }) {
  const [batches, setBatches] = useState<FlowdeskBatch[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [issues, setIssues] = useState<NotFoundIssue[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAdminData() {
    const [bRes, oRes, iRes, aRes] = await Promise.all([
      apiFetch<{ batches: FlowdeskBatch[] }>('/flowdesk/batches'),
      apiFetch<{ items: OutboxItem[] }>('/sheets-sync/outbox'),
      apiFetch<{ issues: NotFoundIssue[] }>('/exams/not-found-issues'),
      apiFetch<{ approvals: ApprovalRequest[] }>('/students/approvals')
    ]);
    setBatches(bRes.batches);
    if (!selectedBatchId && bRes.batches[0]) setSelectedBatchId(bRes.batches[0].id);
    setOutbox(oRes.items);
    setIssues(iRes.issues);
    setApprovals(aRes.approvals);
  }

  useEffect(() => {
    if (user.role === 'ADMIN') {
      loadAdminData().catch((err) => setError(err.message));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.role]);

  if (user.role !== 'ADMIN') {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        Access denied: Admin role is required.
      </div>
    );
  }

  async function handleImport(e: FormEvent) {
    e.preventDefault();
    if (!file || !selectedBatchId) return;
    setError(null);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch<{
        job: { createdStudents: number; reusedStudents: number; failedRows: number };
      }>(`/imports/batches/${selectedBatchId}`, { method: 'POST', body: formData });
      setMessage(
        `Import complete: ${res.job.createdStudents} created, ${res.job.reusedStudents} reused, ${res.job.failedRows} exceptions.`
      );
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    }
  }

  async function handleFlowdeskSync() {
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/flowdesk/sync', { method: 'POST' });
      setMessage('Flowdesk reference data synchronized.');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Flowdesk sync failed');
    }
  }

  async function handleManualRetry(id: string) {
    try {
      await apiFetch(`/sheets-sync/outbox/${id}/retry`, { method: 'POST' });
      setMessage('Manual Google Sheets sync retry executed.');
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manual retry failed');
    }
  }

  async function handleResolveIssue(id: string, status: 'RESOLVED' | 'DISMISSED') {
    const resolutionNotes = window.prompt(`Enter resolution notes (${status}):`);
    if (!resolutionNotes || resolutionNotes.trim().length < 2) return;
    try {
      await apiFetch(`/exams/not-found-issues/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNotes })
      });
      setMessage(`Issue marked as ${status}.`);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update issue');
    }
  }

  async function handleResolveApproval(id: string, decision: 'APPROVED' | 'REJECTED') {
    try {
      await apiFetch(`/students/approvals/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNotes: `Admin ${decision.toLowerCase()}` })
      });
      setMessage(`Cross-course enrollment ${decision.toLowerCase()}.`);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve approval');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-mos-navy">Admin Operations Console</h1>
          <p className="text-sm text-slate-600">
            Batch-wise student imports, Flowdesk reference sync, enrollment approvals, issue
            resolution, and Google Sheets outbox retries.
          </p>
        </div>
        <button
          onClick={handleFlowdeskSync}
          className="rounded-md bg-mos-teal px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          Sync Flowdesk Reference Data
        </button>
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
        onSubmit={handleImport}
        className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm"
      >
        <h2 className="mb-3 text-sm font-semibold text-mos-navy">
          Batch-Wise Student Import (CSV / XLSX)
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Target Flowdesk Sub-Batch</label>
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.college.name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">File (.csv or .xlsx)</label>
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="w-full text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={!file || !selectedBatchId}
          className="mt-4 rounded-md bg-mos-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Upload &amp; Import
        </button>
      </form>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-mos-navy">Student Not Found Issues</h2>
          <div className="space-y-2 text-sm">
            {issues.map((iss) => (
              <div key={iss.id} className="rounded border border-slate-200 p-3">
                <div className="flex justify-between font-medium">
                  <span className="tabular-nums">{iss.reportedPhone}</span>
                  <span className="text-xs uppercase text-slate-500">{iss.status}</span>
                </div>
                {iss.notes && <div className="mt-1 text-xs text-slate-600">{iss.notes}</div>}
                {iss.status === 'OPEN' && (
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => handleResolveIssue(iss.id, 'RESOLVED')}
                      className="rounded border border-emerald-600 px-2 py-0.5 text-xs text-emerald-700"
                    >
                      Resolve
                    </button>
                    <button
                      onClick={() => handleResolveIssue(iss.id, 'DISMISSED')}
                      className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-600"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
            {issues.length === 0 && <div className="text-slate-500">No reported issues.</div>}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-mos-navy">
            Cross-Course Enrollment Approvals
          </h2>
          <div className="space-y-2 text-sm">
            {approvals.map((app) => (
              <div key={app.id} className="rounded border border-slate-200 p-3">
                <div className="flex justify-between font-medium">
                  <span className="text-xs">{app.flowdeskBatchId}</span>
                  <span className="text-xs uppercase text-slate-500">{app.status}</span>
                </div>
                <div className="mt-1 text-xs text-slate-600">{app.reason}</div>
                {app.status === 'PENDING' && (
                  <div className="mt-2 flex gap-2">
                    <button
                      onClick={() => handleResolveApproval(app.id, 'APPROVED')}
                      className="rounded border border-mos-blue px-2 py-0.5 text-xs text-mos-blue"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleResolveApproval(app.id, 'REJECTED')}
                      className="rounded border border-red-400 px-2 py-0.5 text-xs text-red-600"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
            {approvals.length === 0 && <div className="text-slate-500">No pending approvals.</div>}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-mos-navy">
            Central Google Sheet Outbox Queue
          </h2>
          <div className="space-y-2 text-sm">
            {outbox.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded border border-slate-200 p-3"
              >
                <div>
                  <div className="font-mono text-xs">{item.stableRecordId.slice(0, 12)}…</div>
                  <div className="text-xs text-slate-600">
                    Status: <span className="font-semibold">{item.status}</span> · Retries:{' '}
                    {item.retryCount}
                  </div>
                </div>
                <button
                  onClick={() => handleManualRetry(item.id)}
                  className="rounded border border-mos-blue px-2.5 py-1 text-xs font-medium text-mos-blue hover:bg-blue-50"
                >
                  Manual Retry
                </button>
              </div>
            ))}
            {outbox.length === 0 && <div className="text-slate-500">Outbox queue is empty.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return <AppShell>{(user) => <AdminContent user={user} />}</AppShell>;
}
