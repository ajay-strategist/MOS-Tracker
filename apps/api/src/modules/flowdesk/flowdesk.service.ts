import { prisma } from '../../common/db';
import { getEnv } from '../../config/env';

export interface FlowdeskSnapshot {
  colleges: Array<{ id: string; name: string; code?: string | null }>;
  courses: Array<{ id: string; collegeId: string; name: string; code?: string | null }>;
  batches: Array<{
    id: string;
    collegeId: string;
    courseId: string;
    name: string;
    academicTerm?: string | null;
  }>;
}

const DEFAULT_MOCK_SNAPSHOT: FlowdeskSnapshot = {
  colleges: [
    { id: 'fd-col-sims', name: 'SIMS College', code: 'SIMS' },
    { id: 'fd-col-kvj', name: 'KVJ Institute', code: 'KVJ' }
  ],
  courses: [
    { id: 'fd-crs-mba', collegeId: 'fd-col-sims', name: 'MBA Analytics', code: 'MBA' },
    { id: 'fd-crs-bba', collegeId: 'fd-col-sims', name: 'BBA Finance', code: 'BBA' },
    { id: 'fd-crs-mca', collegeId: 'fd-col-kvj', name: 'MCA Data Science', code: 'MCA' }
  ],
  batches: [
    { id: 'fd-bat-1', collegeId: 'fd-col-sims', courseId: 'fd-crs-mba', name: 'Flowdesk Batch 1', academicTerm: '2026-27' },
    { id: 'fd-bat-2', collegeId: 'fd-col-sims', courseId: 'fd-crs-mba', name: 'Flowdesk Batch 2', academicTerm: '2026-27' },
    { id: 'fd-bat-3', collegeId: 'fd-col-sims', courseId: 'fd-crs-bba', name: 'Flowdesk BBA Batch 1', academicTerm: '2026-27' },
    { id: 'fd-bat-4', collegeId: 'fd-col-kvj', courseId: 'fd-crs-mca', name: 'Flowdesk MCA Batch 1', academicTerm: '2026-27' }
  ]
};

export interface FlowdeskClient {
  fetchMasterData(): Promise<FlowdeskSnapshot>;
}

export class MockFlowdeskClient implements FlowdeskClient {
  constructor(private readonly snapshot: FlowdeskSnapshot = DEFAULT_MOCK_SNAPSHOT) {}
  async fetchMasterData(): Promise<FlowdeskSnapshot> {
    return this.snapshot;
  }
}

export class HttpFlowdeskClient implements FlowdeskClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string
  ) {}

  async fetchMasterData(): Promise<FlowdeskSnapshot> {
    const headers = { Authorization: `Bearer ${this.apiKey}` };
    const [collegesRes, coursesRes, batchesRes] = await Promise.all([
      fetch(`${this.baseUrl}/colleges`, { headers }),
      fetch(`${this.baseUrl}/courses`, { headers }),
      fetch(`${this.baseUrl}/batches`, { headers })
    ]);

    if (!collegesRes.ok || !coursesRes.ok || !batchesRes.ok) {
      throw new Error(
        `Flowdesk API sync failed: colleges=${collegesRes.status}, courses=${coursesRes.status}, batches=${batchesRes.status}`
      );
    }

    const [colleges, courses, batches] = await Promise.all([
      collegesRes.json() as Promise<FlowdeskSnapshot['colleges']>,
      coursesRes.json() as Promise<FlowdeskSnapshot['courses']>,
      batchesRes.json() as Promise<FlowdeskSnapshot['batches']>
    ]);

    return { colleges, courses, batches };
  }
}

export class SupabasePublicFlowdeskClient implements FlowdeskClient {
  async fetchMasterData(): Promise<FlowdeskSnapshot> {
    const colleges = await prisma.$queryRaw<Array<{ id: string; name: string; code: string | null }>>`
      SELECT id::text, name, code FROM public.flwdsk_colleges WHERE deleted_at IS NULL
    `;
    const courses = await prisma.$queryRaw<
      Array<{ id: string; collegeId: string; name: string; code: string | null }>
    >`
      SELECT
        c.id::text,
        COALESCE(
          (SELECT b.college_id::text FROM public.flwdsk_batches b WHERE b.course_id = c.id AND b.college_id IS NOT NULL AND b.deleted_at IS NULL LIMIT 1),
          (SELECT col.id::text FROM public.flwdsk_colleges col WHERE col.deleted_at IS NULL LIMIT 1)
        ) AS "collegeId",
        c.title AS name,
        c.code
      FROM public.flwdsk_courses c
      WHERE c.deleted_at IS NULL
    `;
    const batches = await prisma.$queryRaw<
      Array<{ id: string; collegeId: string; courseId: string; name: string; academicTerm: string | null }>
    >`
      SELECT
        id::text,
        college_id::text AS "collegeId",
        course_id::text AS "courseId",
        COALESCE(NULLIF(trim(training_name), ''), code) AS name,
        academic_year AS "academicTerm"
      FROM public.flwdsk_batches
      WHERE deleted_at IS NULL AND college_id IS NOT NULL AND course_id IS NOT NULL
    `;
    return { colleges, courses, batches };
  }
}

export function createFlowdeskClient(): FlowdeskClient {
  const env = getEnv();
  if (env.FLOWDESK_MODE === 'supabase_public') {
    return new SupabasePublicFlowdeskClient();
  }
  if (env.FLOWDESK_MODE === 'http') {
    if (!env.FLOWDESK_API_BASE_URL || !env.FLOWDESK_API_KEY) {
      throw new Error('FLOWDESK_API_BASE_URL and FLOWDESK_API_KEY are required when FLOWDESK_MODE=http');
    }
    return new HttpFlowdeskClient(env.FLOWDESK_API_BASE_URL, env.FLOWDESK_API_KEY);
  }
  return new MockFlowdeskClient();
}

export async function syncFlowdeskReferenceData(client: FlowdeskClient = createFlowdeskClient()) {
  const log = await prisma.flowdeskSyncLog.create({
    data: { status: 'RUNNING', recordsSynced: 0 }
  });

  try {
    const snapshot = await client.fetchMasterData();
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      for (const college of snapshot.colleges) {
        await tx.flowdeskCollege.upsert({
          where: { id: college.id },
          update: { name: college.name, code: college.code ?? null, syncedAt: now },
          create: { id: college.id, name: college.name, code: college.code ?? null, syncedAt: now }
        });
      }
      for (const course of snapshot.courses) {
        await tx.flowdeskCourse.upsert({
          where: { id: course.id },
          update: { collegeId: course.collegeId, name: course.name, code: course.code ?? null, syncedAt: now },
          create: {
            id: course.id,
            collegeId: course.collegeId,
            name: course.name,
            code: course.code ?? null,
            syncedAt: now
          }
        });
      }
      for (const batch of snapshot.batches) {
        await tx.flowdeskBatch.upsert({
          where: { id: batch.id },
          update: {
            collegeId: batch.collegeId,
            courseId: batch.courseId,
            name: batch.name,
            academicTerm: batch.academicTerm ?? null,
            syncedAt: now
          },
          create: {
            id: batch.id,
            collegeId: batch.collegeId,
            courseId: batch.courseId,
            name: batch.name,
            academicTerm: batch.academicTerm ?? null,
            syncedAt: now
          }
        });
      }
    });

    const total = snapshot.colleges.length + snapshot.courses.length + snapshot.batches.length;
    return await prisma.flowdeskSyncLog.update({
      where: { id: log.id },
      data: { status: 'SUCCESS', recordsSynced: total, completedAt: new Date() }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown Flowdesk sync error';
    await prisma.flowdeskSyncLog.update({
      where: { id: log.id },
      data: { status: 'FAILED', errorMessage: message, completedAt: new Date() }
    });
    throw err;
  }
}
