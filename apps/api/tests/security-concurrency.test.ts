import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { UserRole } from '@prisma/client';
import { createApp } from '../src/app';
import { prisma } from '../src/common/db';
import { generateTotpCode } from '../src/common/totp';
import { MockGoogleSheetsTarget, processOutboxBatch } from '../src/modules/sheets-sync/sheets-sync.service';

describe('Security Hardening, CSRF, MFA, Session Invalidation & Concurrency Suite', () => {
  const app = createApp();
  let adminId = '';
  let trainerId = '';
  let adminToken = '';
  let trainerToken = '';
  let enrollmentId = '';

  beforeAll(async () => {
    await prisma.googleSheetsSyncOutbox.deleteMany();
    await prisma.finalExamAttempt.deleteMany();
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
    await prisma.user.deleteMany();

    const adminHash = await bcrypt.hash('AdminSec123!', 10);
    const trainerHash = await bcrypt.hash('TrainerSec123!', 10);

    const admin = await prisma.user.create({
      data: { email: 'sec-admin@test.local', passwordHash: adminHash, fullName: 'Sec Admin', role: UserRole.ADMIN }
    });
    const trainer = await prisma.user.create({
      data: { email: 'sec-trainer@test.local', passwordHash: trainerHash, fullName: 'Sec Trainer', role: UserRole.TRAINER }
    });
    adminId = admin.id;
    trainerId = trainer.id;

    await prisma.flowdeskCollege.create({ data: { id: 'sec-col', name: 'Sec College' } });
    await prisma.flowdeskCourse.create({ data: { id: 'sec-crs', collegeId: 'sec-col', name: 'Sec Course' } });
    await prisma.flowdeskBatch.create({
      data: { id: 'sec-bat', collegeId: 'sec-col', courseId: 'sec-crs', name: 'Sec Batch' }
    });

    const student = await prisma.masterStudent.create({
      data: { phoneNormalized: '+919111111111', fullName: 'Concurrency Student' }
    });
    const enr = await prisma.studentEnrollment.create({
      data: {
        studentId: student.id,
        flowdeskCollegeId: 'sec-col',
        flowdeskCourseId: 'sec-crs',
        flowdeskBatchId: 'sec-bat'
      }
    });
    enrollmentId = enr.id;

    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sec-admin@test.local', password: 'AdminSec123!' });
    adminToken = adminLogin.body.token;

    const trainerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sec-trainer@test.local', password: 'TrainerSec123!' });
    trainerToken = trainerLogin.body.token;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('enforces double-submit CSRF protection on cookie-authenticated state-changing requests', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sec-admin@test.local', password: 'AdminSec123!' });
    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    const csrfToken = loginRes.body.csrfToken as string;

    // Missing X-CSRF-Token header -> 403
    const noCsrf = await request(app)
      .post('/api/v1/parent-batches')
      .set('Cookie', cookies)
      .send({ name: 'CSRF Blocked', flowdeskBatchIds: ['sec-bat'] });
    expect(noCsrf.status).toBe(403);

    // Valid X-CSRF-Token -> 201
    const withCsrf = await request(app)
      .post('/api/v1/parent-batches')
      .set('Cookie', cookies)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'CSRF Allowed', flowdeskBatchIds: ['sec-bat'] });
    expect(withCsrf.status).toBe(201);
  });

  it('invalidates JWT sessions on logout and password reset', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sec-trainer@test.local', password: 'TrainerSec123!' });
    const oldToken = loginRes.body.token as string;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(logoutRes.status).toBe(200);

    // Old token must be rejected after logout
    const meAfterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(meAfterLogout.status).toBe(401);

    // Admin password reset invalidates user's session
    const reLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sec-trainer@test.local', password: 'TrainerSec123!' });
    trainerToken = reLogin.body.token;

    const resetRes = await request(app)
      .post(`/api/v1/auth/users/${trainerId}/reset-password`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newPassword: 'NewTrainerPass456!' });
    expect(resetRes.status).toBe(200);

    const meAfterReset = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${trainerToken}`);
    expect(meAfterReset.status).toBe(401);
  });

  it('supports Admin TOTP MFA setup, enablement, and login challenge verification', async () => {
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(setupRes.status).toBe(200);
    const secret = setupRes.body.secret as string;

    const code = generateTotpCode(secret);
    const enableRes = await request(app)
      .post('/api/v1/auth/mfa/enable')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code });
    expect(enableRes.status).toBe(200);
    expect(enableRes.body.mfaEnabled).toBe(true);

    const mfaLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'sec-admin@test.local', password: 'AdminSec123!' });
    expect(mfaLogin.status).toBe(200);
    expect(mfaLogin.body.mfaRequired).toBe(true);

    const verifyRes = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ mfaChallengeToken: mfaLogin.body.mfaChallengeToken, code: generateTotpCode(secret) });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.token).toBeTruthy();

    // Disable MFA for subsequent non-MFA test convenience
    await prisma.user.update({ where: { id: adminId }, data: { mfaEnabled: false } });
  });

  it('rejects malformed or disguised file uploads (magic-byte & extension validation)', async () => {
    const fakeXlsx = await request(app)
      .post('/api/v1/imports/batches/sec-bat')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('not a real zip'), 'malware.xlsx');
    expect(fakeXlsx.status).toBe(400);

    const binaryCsv = await request(app)
      .post('/api/v1/imports/batches/sec-bat')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from([0x00, 0x01, 0x02]), 'bad.csv');
    expect(binaryCsv.status).toBe(400);
  });

  it('handles concurrent duplicate attendance submissions and concurrent outbox workers safely', async () => {
    const payload = {
      attendanceDate: '2026-12-01',
      sessionType: 'AFTERNOON',
      records: [{ enrollmentId, status: 'PRESENT' }]
    };

    const [r1, r2] = await Promise.all([
      request(app).post('/api/v1/attendance/sessions').set('Authorization', `Bearer ${adminToken}`).send(payload),
      request(app).post('/api/v1/attendance/sessions').set('Authorization', `Bearer ${adminToken}`).send(payload)
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    // Create exam attempt & run two concurrent outbox workers
    const examRes = await request(app)
      .post('/api/v1/exams/attempts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        phone: '+919111111111',
        flowdeskBatchId: 'sec-bat',
        marksObtained: 88
      });
    expect(examRes.status).toBe(201);

    await new Promise((resolve) => setTimeout(resolve, 100));
    const mockTarget = new MockGoogleSheetsTarget();
    await prisma.googleSheetsSyncOutbox.updateMany({
      data: { status: 'PENDING', nextRetryAt: new Date(Date.now() - 1000) }
    });

    const [w1, w2] = await Promise.all([
      processOutboxBatch(mockTarget, 10),
      processOutboxBatch(mockTarget, 10)
    ]);

    expect(w1.succeeded + w2.succeeded).toBe(1);
    expect(mockTarget.syncedRows.size).toBe(1);
  });

  it('protects /api/v1/internal/worker/tick with WORKER_CRON_SECRET', async () => {
    const missingSecret = await request(app).post('/api/v1/internal/worker/tick');
    expect(missingSecret.status).toBe(401);

    const wrongSecret = await request(app)
      .post('/api/v1/internal/worker/tick')
      .set('X-Worker-Secret', 'wrong_secret_value');
    expect(wrongSecret.status).toBe(401);

    const validSecret = await request(app)
      .post('/api/v1/internal/worker/tick')
      .set('X-Worker-Secret', process.env.WORKER_CRON_SECRET!);
    expect(validSecret.status).toBe(200);
    expect(validSecret.body.ok).toBe(true);
  });
});
