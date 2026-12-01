'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch, AuthUser } from '@/lib/api';

interface FlowdeskBatch {
  id: string;
  name: string;
  college: { id: string; name: string };
  course: { id: string; name: string };
}

interface ParentBatch {
  id: string;
  name: string;
  description: string | null;
  mappings: Array<{
    flowdeskBatchId: string;
    flowdeskBatch: FlowdeskBatch;
  }>;
}

interface StudentRow {
  id: string;
  fullName: string;
  phoneNormalized: string;
  enrollments: Array<{
    id: string;
    flowdeskCollegeId: string;
    flowdeskCourseId: string;
    flowdeskBatchId: string;
    collegeRegistrationNumber: string | null;
    status: string;
  }>;
}

function BatchesContent({ user }: { user: AuthUser }) {
  const [parentBatches, setParentBatches] = useState<ParentBatch[]>([]);
  const [flowdeskBatches, setFlowdeskBatches] = useState<FlowdeskBatch[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [selectedParentId, setSelectedParentId] = useState('');
  const [newName, setNewName] = useState('');
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);

  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [phoneReason, setPhoneReason] = useState('');

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadAll() {
    const [pbRes, fbRes, stRes] = await Promise.all([
      apiFetch<{ parentBatches: ParentBatch[] }>('/parent-batches'),
      apiFetch<{ batches: FlowdeskBatch[] }>('/flowdesk/batches'),
      apiFetch<{ students: StudentRow[] }>(`/students${search ? `?search=${encodeURIComponent(search)}` : ''}`)
    ]);
    setParentBatches(pbRes.parentBatches);
    setFlowdeskBatches(fbRes.batches);
    setStudents(stRes.students);
  }

  useEffect(() => {
    loadAll().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateParentBatch(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/parent-batches', {
        method: 'POST',
        body: JSON.stringify({ name: newName, flowdeskBatchIds: selectedBatchIds })
      });
      setNewName('');
      setSelectedBatchIds([]);
      setMessage('Parent Training Batch created.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create parent batch');
    }
  }

  function openEditModal(student: StudentRow) {
    setEditingStudent(student);
    setEditFullName(student.fullName);
    setEditPhone(student.phoneNormalized);
    setPhoneReason('');
  }

  async function handleSaveStudentEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingStudent) return;
    setError(null);
    setMessage(null);
    try {
      const phoneChanged = editPhone.trim() !== editingStudent.phoneNormalized;
      await apiFetch(`/students/${editingStudent.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editFullName,
          ...(phoneChanged ? { phone: editPhone, phoneChangeReason: phoneReason } : {})
        })
      });
      setEditingStudent(null);
      setMessage('MasterStudent updated while preserving permanent UUID & history.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update student');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-mos-navy">Parent Training Batches &amp; Students</h1>
          <p className="text-sm text-slate-600">
            Parent Batches group Flowdesk sub-batches without modifying Flowdesk master records.
          </p>
        </div>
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

      {user.role === 'ADMIN' && (
        <form
          onSubmit={handleCreateParentBatch}
          className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm"
        >
          <h2 className="mb-3 text-sm font-semibold text-mos-navy">
            Create Parent Training Batch (Admin Only)
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Parent Batch Name</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., SIMS 1 MBA 2627"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Associate Flowdesk Batches
              </label>
              <div className="flex flex-wrap gap-2">
                {flowdeskBatches.map((fb) => {
                  const checked = selectedBatchIds.includes(fb.id);
                  return (
                    <label
                      key={fb.id}
                      className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 px-2.5 py-1 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedBatchIds((prev) =>
                            checked ? prev.filter((id) => id !== fb.id) : [...prev, fb.id]
                          )
                        }
                      />
                      <span>
                        {fb.name} ({fb.college.name})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={selectedBatchIds.length === 0}
            className="mt-4 rounded-md bg-mos-blue px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Create Parent Batch
          </button>
        </form>
      )}

      <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-mos-navy">Parent Training Batches</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {parentBatches.map((pb) => (
            <div
              key={pb.id}
              onClick={() => setSelectedParentId(pb.id === selectedParentId ? '' : pb.id)}
              className={`cursor-pointer rounded-md border p-4 transition ${
                selectedParentId === pb.id ? 'border-mos-blue bg-blue-50/40' : 'border-slate-200'
              }`}
            >
              <div className="font-semibold text-mos-navy">{pb.name}</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {pb.mappings.map((m) => (
                  <span
                    key={m.flowdeskBatchId}
                    className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                  >
                    {m.flowdeskBatch.name} · {m.flowdeskBatch.college.name}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-mos-surface p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-mos-navy">
            Master Students ({user.role === 'TRAINER' ? 'Read-Only View' : 'Admin Managed'})
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or phone..."
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              onClick={() => loadAll().catch((err) => setError(err.message))}
              className="rounded-md bg-mos-navy px-3 py-1.5 text-sm font-medium text-white"
            >
              Search
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Full Name</th>
                <th className="py-2 pr-4">Phone (Business ID)</th>
                <th className="py-2 pr-4">UUID</th>
                <th className="py-2 pr-4">Enrollments &amp; Reg. No</th>
                {user.role === 'ADMIN' && <th className="py-2">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-medium text-mos-navy">{s.fullName}</td>
                  <td className="py-2.5 pr-4 tabular-nums">{s.phoneNormalized}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">{s.id.slice(0, 8)}…</td>
                  <td className="py-2.5 pr-4">
                    <div className="flex flex-wrap gap-1.5">
                      {s.enrollments.map((enr) => (
                        <span
                          key={enr.id}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs"
                        >
                          {enr.flowdeskBatchId} ({enr.status})
                          {enr.collegeRegistrationNumber ? ` · Reg: ${enr.collegeRegistrationNumber}` : ''}
                        </span>
                      ))}
                    </div>
                  </td>
                  {user.role === 'ADMIN' && (
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="rounded border border-mos-blue px-2.5 py-1 text-xs font-medium text-mos-blue hover:bg-blue-50"
                      >
                        Edit Profile
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {students.length === 0 && (
                <tr>
                  <td colSpan={user.role === 'ADMIN' ? 5 : 4} className="py-6 text-center text-sm text-slate-500">
                    No students found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveStudentEdit}
            className="w-full max-w-md space-y-4 rounded-lg bg-mos-surface p-6 shadow-lg"
          >
            <h3 className="text-lg font-bold text-mos-navy">Edit MasterStudent (Admin)</h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone Number</label>
              <input
                type="text"
                required
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            {editPhone.trim() !== editingStudent.phoneNormalized && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Phone Change Reason (Audited)
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={phoneReason}
                  onChange={(e) => setPhoneReason(e.target.value)}
                  placeholder="Reason for updating student phone"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-mos-blue px-4 py-1.5 text-sm font-semibold text-white"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function BatchesPage() {
  return <AppShell>{(user) => <BatchesContent user={user} />}</AppShell>;
}
