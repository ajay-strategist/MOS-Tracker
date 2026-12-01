'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

interface ParentBatch {
  id: string;
  name: string;
  mappings: Array<{ flowdeskBatchId: string; flowdeskBatch: { name: string } }>;
}

interface LookupResult {
  student: { id: string; fullName: string; phoneNormalized: string };
  enrollment: {
    id: string;
    flowdeskCollegeId: string;
    flowdeskCourseId: string;
    flowdeskBatchId: string;
    collegeRegistrationNumber: string | null;
  };
}

interface ExamAttempt {
  id: string;
  examDate: string;
  proctor: string;
  attemptType: 'TEST' | 'RETEST';
  voucherId: string | null;
  examName: string | null;
  marksObtained: string;
  maxMarks: string | null;
  isLatest: boolean;
  student: { fullName: string; phoneNormalized: string };
  enrollment: { flowdeskBatchId: string; collegeRegistrationNumber: string | null };
  outbox: { status: string; lastError: string | null } | null;
}

function ExamsContent() {
  const [parentBatches, setParentBatches] = useState<ParentBatch[]>([]);
  const [parentBatchId, setParentBatchId] = useState('');
  const [flowdeskBatchId, setFlowdeskBatchId] = useState('');
  const [phone, setPhone] = useState('');
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [notFoundModal, setNotFoundModal] = useState(false);
  const [issueNotes, setIssueNotes] = useState('');

  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [proctor, setProctor] = useState('KVJ Analytics');
  const [attemptType, setAttemptType] = useState<'TEST' | 'RETEST'>('TEST');
  const [voucherId, setVoucherId] = useState('');
  const [examName, setExamName] = useState('');
  const [marksObtained, setMarksObtained] = useState('');

  const [editingAttempt, setEditingAttempt] = useState<ExamAttempt | null>(null);
  const [editMarksValue, setEditMarksValue] = useState('');

  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ parentBatches: ParentBatch[] }>('/parent-batches')
      .then((res) => {
        setParentBatches(res.parentBatches);
        if (res.parentBatches[0]) {
          setParentBatchId(res.parentBatches[0].id);
          if (res.parentBatches[0].mappings[0]) {
            setFlowdeskBatchId(res.parentBatches[0].mappings[0].flowdeskBatchId);
          }
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  async function loadAttempts(pbId: string) {
    if (!pbId) return;
    const res = await apiFetch<{ attempts: ExamAttempt[] }>(`/exams/attempts?parentBatchId=${pbId}`);
    setAttempts(res.attempts);
  }

  useEffect(() => {
    if (parentBatchId) {
      loadAttempts(parentBatchId).catch((err) => setError(err.message));
    }
  }, [parentBatchId]);

  async function handleLookup() {
    setError(null);
    setLookup(null);
    setNotFoundModal(false);
    try {
      const res = await apiFetch<LookupResult>(
        `/students/lookup?phone=${encodeURIComponent(phone)}&parentBatchId=${encodeURIComponent(parentBatchId)}`
      );
      setLookup(res);
      setFlowdeskBatchId(res.enrollment.flowdeskBatchId);
    } catch {
      setNotFoundModal(true);
    }
  }

  async function handleSubmitMarks(e: FormEvent) {
    e.preventDefault();
    if (!lookup) {
      setError('Lookup and verify a student in the selected Parent Batch first.');
      return;
    }
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/exams/attempts', {
        method: 'POST',
        body: JSON.stringify({
          phone: lookup.student.phoneNormalized,
          parentBatchId,
          flowdeskBatchId: lookup.enrollment.flowdeskBatchId,
          examDate,
          proctor,
          attemptType,
          voucherId: voucherId || undefined,
          examName: examName || undefined,
          marksObtained: Number(marksObtained)
        })
      });
      setMessage('Examination marks saved and queued for Central Google Sheet sync.');
      setMarksObtained('');
      setVoucherId('');
      await loadAttempts(parentBatchId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save marks');
    }
  }

  async function handleUpdateMarks(e: FormEvent) {
    e.preventDefault();
    if (!editingAttempt) return;
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/exams/attempts/${editingAttempt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ marksObtained: Number(editMarksValue) })
      });
      setEditingAttempt(null);
      setMessage('Examination marks updated in place and re-queued for Central Google Sheet sync.');
      await loadAttempts(parentBatchId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update marks');
    }
  }

  async function handleReportIssue(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/exams/not-found-issues', {
        method: 'POST',
        body: JSON.stringify({
          parentBatchId,
          flowdeskBatchId: flowdeskBatchId || undefined,
          reportedPhone: phone,
          notes: issueNotes || undefined
        })
      });
      setNotFoundModal(false);
      setIssueNotes('');
      setMessage('Student Not Found issue reported to Admin.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit issue report');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-mos-navy">Final Examination Marks</h1>
        <p className="text-sm text-slate-600">
          Enter student phone number to auto-populate read-only student &amp; enrollment details.
          Saved marks sync one-way to the Central Google Sheet.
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
        onSubmit={handleSubmitMarks}
        className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Parent Batch</label>
            <select
              value={parentBatchId}
              onChange={(e) => setParentBatchId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              {parentBatches.map((pb) => (
                <option key={pb.id} value={pb.id}>
                  {pb.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Student Phone Number (Lookup)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter 10-digit or +91 phone..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
              <button
                type="button"
                onClick={handleLookup}
                className="rounded-md bg-mos-navy px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Lookup
              </button>
            </div>
          </div>
        </div>

        {lookup && (
          <div className="mt-4 rounded-md border border-teal-200 bg-teal-50/50 p-3 text-sm">
            <div className="font-semibold text-mos-navy">
              {lookup.student.fullName} ({lookup.student.phoneNormalized})
            </div>
            <div className="text-xs text-slate-600">
              Sub-batch: {lookup.enrollment.flowdeskBatchId} · College:{' '}
              {lookup.enrollment.flowdeskCollegeId} · Course: {lookup.enrollment.flowdeskCourseId}
              {lookup.enrollment.collegeRegistrationNumber
                ? ` · Reg No: ${lookup.enrollment.collegeRegistrationNumber}`
                : ''}
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Exam Date</label>
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Proctor</label>
            <input
              type="text"
              value={proctor}
              onChange={(e) => setProctor(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Attempt Type</label>
            <select
              value={attemptType}
              onChange={(e) => setAttemptType(e.target.value as 'TEST' | 'RETEST')}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="TEST">Test</option>
              <option value="RETEST">Retest</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Voucher ID</label>
            <input
              type="text"
              value={voucherId}
              onChange={(e) => setVoucherId(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Exam Label</label>
            <input
              type="text"
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Marks Obtained</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={marksObtained}
              onChange={(e) => setMarksObtained(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!lookup}
          className="mt-4 rounded-md bg-mos-blue px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Save Examination Marks
        </button>
      </form>

      {notFoundModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-lg bg-mos-surface p-6 shadow-lg">
            <h3 className="text-lg font-bold text-red-700">Student Not Found</h3>
            <p className="mt-1 text-sm text-slate-600">
              No student with phone <span className="font-semibold tabular-nums">{phone}</span> was
              found in the selected Parent Batch. Marks cannot be saved against an unidentified
              student.
            </p>
            <form onSubmit={handleReportIssue} className="mt-4 space-y-3">
              <textarea
                value={issueNotes}
                onChange={(e) => setIssueNotes(e.target.value)}
                placeholder="Optional notes for Admin review..."
                className="w-full rounded-md border border-slate-300 p-2 text-sm"
                rows={3}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNotFoundModal(false)}
                  className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-mos-blue px-4 py-1.5 text-sm font-semibold text-white"
                >
                  Report Issue to Admin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingAttempt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleUpdateMarks}
            className="w-full max-w-sm space-y-4 rounded-lg bg-mos-surface p-6 shadow-lg"
          >
            <h3 className="text-lg font-bold text-mos-navy">
              Update Marks ({editingAttempt.attemptType})
            </h3>
            <p className="text-xs text-slate-600">
              {editingAttempt.student.fullName} · Updates existing attempt in place without creating
              a duplicate record.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Marks Obtained</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={editMarksValue}
                onChange={(e) => setEditMarksValue(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAttempt(null)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-mos-blue px-4 py-1.5 text-sm font-semibold text-white"
              >
                Update Marks
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-mos-navy">
          Recorded Examination Attempts (Latest &amp; Historical)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Student</th>
                <th className="py-2 pr-4">Sub-Batch</th>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Attempt</th>
                <th className="py-2 pr-4">Marks</th>
                <th className="py-2 pr-4">Proctor / Voucher</th>
                <th className="py-2 pr-4">Sheet Sync</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attempts.map((a) => (
                <tr key={a.id}>
                  <td className="py-2 pr-4 font-medium text-mos-navy">
                    {a.student.fullName}
                    {a.isLatest && (
                      <span className="ml-2 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                        LATEST
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-xs">{a.enrollment.flowdeskBatchId}</td>
                  <td className="py-2 pr-4 tabular-nums">{a.examDate.slice(0, 10)}</td>
                  <td className="py-2 pr-4">{a.attemptType}</td>
                  <td className="py-2 pr-4 font-semibold tabular-nums">{a.marksObtained}</td>
                  <td className="py-2 pr-4 text-xs text-slate-600">
                    {a.proctor} {a.voucherId ? `· ${a.voucherId}` : ''}
                  </td>
                  <td className="py-2 pr-4 text-xs">{a.outbox?.status ?? 'PENDING'}</td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAttempt(a);
                        setEditMarksValue(a.marksObtained);
                      }}
                      className="rounded border border-mos-blue px-2 py-0.5 text-xs text-mos-blue hover:bg-blue-50"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function ExamsPage() {
  return <AppShell>{() => <ExamsContent />}</AppShell>;
}
