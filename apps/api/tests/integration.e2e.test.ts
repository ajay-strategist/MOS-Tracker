import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { UserRole } from '@prisma/client';
import { createApp } from '../src/app';
import { prisma } from '../src/common/db';
import {
  MockFlowdeskClient,
  syncFlowdeskReferenceData
} from '../src/modules/flowdesk/flowdesk.service';
import {
  MockGoogleSheetsTarget,
  processOutboxBatch
} from '../src/modules/sheets-sync/sheets-sync.service';

describe('MOS Tracker Full Integration, RBAC & DB Constraint Suite', () => {
  const app = createApp();
  let adminToken = '';
  let trainerToken = '';
  let parentBatchId = '';
  let studentUuid = '';
  let enrollment1Id = '';
  let attendanceSessionId = '';
  let testAttemptId = '';

  beforeAll(async () => {
    // Clean test database in dependency order
    await prisma.googleSheetsSyncOutbox.deleteMany();
    await prisma.finalExamAttempt.deleteMany();
    await prisma.studentNotFoundIssue.deleteMany();
    await prisma.attendanceAuditLog.deleteMany();
    await prisma.attendanceSession.deleteMany();
    await prisma.batchImportItem.deleteMany();
    await prisma.batchImportJob.deleteMany();
    await prisma.enrollmentApprovalRequest.deleteMany();
    await prisma.enrollmentStatusHistory.deleteMany();
    await prisma.studentEnrollment.deleteMany();
    await prisma.masterStudentPhoneHistory.deleteMany();
    await prisma.masterStudent.deleteMany();
    await prisma.parentBatchMapping.deleteMany();
    await prisma.parentTrainingBatch.deleteMany();
    await prisma.flowdeskBatch.deleteMany();
    await prisma.flowdeskCourse.deleteMany();
    await prisma.flowdeskCollege.deleteMany();
    await prisma.flowdeskSyncLog.deleteMany();
    await prisma.user.deleteMany();

    const adminHash = await bcrypt.hash('AdminPass123!', 10);
    const trainerHash = await bcrypt.hash('TrainerPass123!', 10);

    await prisma.user.createMany({
      data: [
        {
          email: 'admin@test.local',
          passwordHash: adminHash,
          fullName: 'Test Admin',
          role: UserRole.ADMIN
        },
        {
          email: 'trainer@test.local',
          passwordHash: trainerHash,
          fullName: 'Test Trainer',
          role: UserRole.TRAINER
        }
      ]
    });

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.local', password: 'AdminPass123!' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.token;

    const trainerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'trainer@test.local', password: 'TrainerPass123!' });
    expect(trainerLogin.status).toBe(200);
    trainerToken = trainerLogin.body.token;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('syncs Flowdesk reference data read-only and handles Flowdesk downtime gracefully', async () => {
    const res = await request(app)
      .post('/api/v1/flowdesk/sync')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.sync.status).toBe('SUCCESS');

    // Trainer cannot trigger Flowdesk sync
    const trainerRes = await request(app)
      .post('/api/v1/flowdesk/sync')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(trainerRes.status).toBe(403);

    // Simulate Flowdesk API downtime; cached colleges remain readable
    await expect(
      syncFlowdeskReferenceData({
        fetchMasterData: async () => {
          throw new Error('Flowdesk 503 Unavailable');
        }
      })
    ).rejects.toThrow('Flowdesk 503 Unavailable');

    const cachedColleges = await request(app)
      .get('/api/v1/flowdesk/colleges')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(cachedColleges.status).toBe(200);
    expect(cachedColleges.body.colleges.length).toBeGreaterThanOrEqual(2);
  });

  it('restricts Parent Training Batch creation to Admin and preserves Flowdesk batch IDs', async () => {
    const trainerCreate = await request(app)
      .post('/api/v1/parent-batches')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ name: 'Unauthorized Batch', flowdeskBatchIds: ['fd-bat-1'] });
    expect(trainerCreate.status).toBe(403);

    const adminCreate = await request(app)
      .post('/api/v1/parent-batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'SIMS 1 MBA 2627',
        flowdeskBatchIds: ['fd-bat-1', 'fd-bat-2']
      });
    expect(adminCreate.status).toBe(201);
    parentBatchId = adminCreate.body.parentBatch.id;
    expect(adminCreate.body.parentBatch.mappings).toHaveLength(2);
  });

  it('enforces Admin-only batch-wise student import, deduplication, name-mismatch protection & idempotency', async () => {
    const csvContent = [
      'full_name,phone,college_registration_number',
      'Alice Johnson,9876543210,REG-001',
      'Bob Smith,9876543211,REG-002',
      'Duplicate Reg,9876543212,REG-001'
    ].join('\n');

    // Trainer blocked
    const trainerImport = await request(app)
      .post('/api/v1/imports/batches/fd-bat-1')
      .set('Authorization', `Bearer ${trainerToken}`)
      .attach('file', Buffer.from(csvContent), 'batch1.csv');
    expect(trainerImport.status).toBe(403);

    // Admin import
    const adminImport = await request(app)
      .post('/api/v1/imports/batches/fd-bat-1')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csvContent), 'batch1.csv');
    expect(adminImport.status).toBe(201);
    expect(adminImport.body.job.createdStudents).toBe(2);
    expect(adminImport.body.job.failedRows).toBe(1); // Duplicate REG-001 in same college

    // Idempotent replay of exact same file
    const replay = await request(app)
      .post('/api/v1/imports/batches/fd-bat-1')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csvContent), 'batch1.csv');
    expect(replay.status).toBe(200);
    expect(replay.body.idempotentReplay).toBe(true);

    // Capture Alice UUID & enrollment
    const lookup = await request(app)
      .get(`/api/v1/students/lookup?phone=9876543210&parentBatchId=${parentBatchId}`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(lookup.status).toBe(200);
    studentUuid = lookup.body.student.id;
    enrollment1Id = lookup.body.enrollment.id;

    // Cross-college import for Alice reuses UUID and allows same REG-001 in different college
    const otherCollegeCsv = [
      'full_name,phone,college_registration_number',
      'Alice Johnson,9876543210,REG-001',
      'Wrong Name Bob,9876543211,REG-999'
    ].join('\n');

    const crossImport = await request(app)
      .post('/api/v1/imports/batches/fd-bat-4')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(otherCollegeCsv), 'kvj.csv');
    expect(crossImport.status).toBe(201);
    expect(crossImport.body.job.reusedStudents).toBe(1);
    expect(crossImport.body.job.failedRows).toBe(1); // Bob name mismatch

    const mismatchItem = crossImport.body.job.items.find(
      (i: { resolutionStatus: string }) => i.resolutionStatus === 'REVIEW_NAME_MISMATCH'
    );
    expect(mismatchItem).toBeDefined();

    // Same-college same-course duplicate active enrollment in fd-bat-2 is blocked
    const dupCourseCsv = 'full_name,phone,college_registration_number\nAlice Johnson,9876543210,REG-009';
    const dupCourseRes = await request(app)
      .post('/api/v1/imports/batches/fd-bat-2')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(dupCourseCsv), 'dup-course.csv');
    expect(dupCourseRes.body.job.items[0].resolutionStatus).toBe(
      'REJECTED_DUPLICATE_ACTIVE_ENROLLMENT'
    );

    // Same-college DIFFERENT-course enrollment queues Admin approval
    const diffCourseCsv = 'full_name,phone,college_registration_number\nAlice Johnson,9876543210,REG-BBA-1';
    const diffCourseRes = await request(app)
      .post('/api/v1/imports/batches/fd-bat-3')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(diffCourseCsv), 'diff-course.csv');
    expect(diffCourseRes.body.job.items[0].resolutionStatus).toBe('PENDING_ADMIN_APPROVAL');
  });

  it('preserves MasterStudent UUID on Admin phone change and blocks Trainer edits', async () => {
    const trainerPatch = await request(app)
      .patch(`/api/v1/students/${studentUuid}`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ fullName: 'Hacked Name' });
    expect(trainerPatch.status).toBe(403);

    const adminPatch = await request(app)
      .patch(`/api/v1/students/${studentUuid}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ phone: '9998887776', phoneChangeReason: 'Student updated mobile number' });
    expect(adminPatch.status).toBe(200);
    expect(adminPatch.body.student.id).toBe(studentUuid);
    expect(adminPatch.body.student.phoneNormalized).toBe('+919998887776');
    expect(adminPatch.body.student.phoneHistory).toHaveLength(1);
  });

  it('enforces Trainer write-once Attendance and Admin-only audited corrections without inventing Late weight', async () => {
    const recordRes = await request(app)
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        attendanceDate: '2026-11-30',
        sessionType: 'MORNING',
        parentBatchId,
        records: [{ enrollmentId: enrollment1Id, status: 'LATE' }]
      });
    expect(recordRes.status).toBe(201);
    attendanceSessionId = recordRes.body.sessions[0].id;

    // Duplicate session save blocked
    const dupRes = await request(app)
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        attendanceDate: '2026-11-30',
        sessionType: 'MORNING',
        parentBatchId,
        records: [{ enrollmentId: enrollment1Id, status: 'PRESENT' }]
      });
    expect(dupRes.status).toBe(409);

    // Trainer cannot correct saved attendance
    const trainerCorrect = await request(app)
      .patch(`/api/v1/attendance/sessions/${attendanceSessionId}`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ status: 'PRESENT', reason: 'Attempted trainer edit' });
    expect(trainerCorrect.status).toBe(403);

    // Admin can correct with audit log
    const adminCorrect = await request(app)
      .patch(`/api/v1/attendance/sessions/${attendanceSessionId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PRESENT', reason: 'Verified arrival time' });
    expect(adminCorrect.status).toBe(200);
    expect(adminCorrect.body.session.auditLogs).toHaveLength(1);

    const reportRes = await request(app)
      .get(`/api/v1/attendance/reports?parentBatchId=${parentBatchId}`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.summary.totalRecordedSessions).toBe(1);
    expect(reportRes.body.summary.presentCount).toBe(1);
    expect(reportRes.body.summary.attendancePercentage).toBeNull();
    expect(reportRes.body.summary.lateWeightingStatus).toBe('UNRESOLVED_BUSINESS_RULE');
  });

  it('handles Final Exam Test/Retest, wrong-batch rejection, Student Not Found & Google Sheets Outbox retries', async () => {
    // Wrong-batch student rejected (Alice is in fd-bat-1, not fd-bat-2)
    const wrongBatch = await request(app)
      .post('/api/v1/exams/attempts')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        phone: '9998887776',
        parentBatchId,
        flowdeskBatchId: 'fd-bat-2',
        marksObtained: 80
      });
    expect(wrongBatch.status).toBe(400);

    // Valid Test attempt
    const testRes = await request(app)
      .post('/api/v1/exams/attempts')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        phone: '9998887776',
        parentBatchId,
        flowdeskBatchId: 'fd-bat-1',
        marksObtained: 72.5,
        voucherId: 'VCH-100'
      });
    expect(testRes.status).toBe(201);
    testAttemptId = testRes.body.attempt.id;
    expect(testRes.body.attempt.proctor).toBe('KVJ Analytics');
    expect(testRes.body.attempt.attemptType).toBe('TEST');

    // Update existing Test record in place
    const patchRes = await request(app)
      .patch(`/api/v1/exams/attempts/${testAttemptId}`)
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ marksObtained: 78 });
    expect(patchRes.status).toBe(200);

    // Create separate Retest attempt
    const retestRes = await request(app)
      .post('/api/v1/exams/attempts')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({
        phone: '9998887776',
        parentBatchId,
        flowdeskBatchId: 'fd-bat-1',
        attemptType: 'RETEST',
        marksObtained: 91
      });
    expect(retestRes.status).toBe(201);

    const listRes = await request(app)
      .get(`/api/v1/exams/attempts?parentBatchId=${parentBatchId}`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(listRes.body.attempts).toHaveLength(2);
    expect(listRes.body.attempts[0].attemptType).toBe('RETEST');
    expect(listRes.body.attempts[0].isLatest).toBe(true);

    // Student Not Found issue report
    const issueRes = await request(app)
      .post('/api/v1/exams/not-found-issues')
      .set('Authorization', `Bearer ${trainerToken}`)
      .send({ parentBatchId, reportedPhone: '7000000000', notes: 'Missing from roster' });
    expect(issueRes.status).toBe(201);

    // Trainer blocked from manual Sheets retry
    const outboxList = await request(app)
      .get('/api/v1/sheets-sync/outbox')
      .set('Authorization', `Bearer ${adminToken}`);
    const outboxId = outboxList.body.items[0].id;

    const trainerRetry = await request(app)
      .post(`/api/v1/sheets-sync/outbox/${outboxId}/retry`)
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(trainerRetry.status).toBe(403);

    // Simulate Google Sheets failure then recovery + idempotency
    const mockTarget = new MockGoogleSheetsTarget();
    mockTarget.shouldFail = true;
    await prisma.googleSheetsSyncOutbox.updateMany({
      data: { status: 'PENDING', nextRetryAt: new Date(Date.now() - 1000) }
    });
    const failRun = await processOutboxBatch(mockTarget, 10);
    expect(failRun.failed).toBeGreaterThanOrEqual(1);

    mockTarget.shouldFail = false;
    await prisma.googleSheetsSyncOutbox.updateMany({
      data: { nextRetryAt: new Date(Date.now() - 1000) }
    });
    const recoverRun = await processOutboxBatch(mockTarget, 10);
    expect(recoverRun.succeeded).toBeGreaterThanOrEqual(1);
    expect(mockTarget.syncedRows.size).toBe(2); // Test & Retest separate rows, no duplicates
  });
});
