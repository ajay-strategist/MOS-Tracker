import { Router } from 'express';
import { EnrollmentStatus, ExamAttemptType, IssueStatus, OutboxStatus, Prisma, UserRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../common/auth';
import { prisma } from '../../common/db';
import { NotFoundError, ValidationError } from '../../common/errors';
import { normalizePhoneNumber } from '../../common/phone';
import { processOutboxBatch } from '../sheets-sync/sheets-sync.service';

const createExamAttemptSchema = z.object({
  phone: z.string().min(8).max(20),
  parentBatchId: z.string().uuid().optional(),
  flowdeskBatchId: z.string().min(1),
  examName: z.string().max(160).optional(),
  subjectName: z.string().max(160).optional(),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  proctor: z.string().min(1).max(160).default('KVJ Analytics'),
  attemptType: z.nativeEnum(ExamAttemptType).default(ExamAttemptType.TEST),
  voucherId: z.string().max(120).optional(),
  marksObtained: z.coerce.number().min(0),
  maxMarks: z.coerce.number().positive().optional(),
  remarks: z.string().max(500).optional()
});

const updateExamAttemptSchema = z.object({
  examName: z.string().max(160).optional(),
  subjectName: z.string().max(160).optional(),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  proctor: z.string().min(1).max(160).optional(),
  attemptType: z.nativeEnum(ExamAttemptType).optional(),
  voucherId: z.string().max(120).nullable().optional(),
  marksObtained: z.coerce.number().min(0).optional(),
  maxMarks: z.coerce.number().positive().nullable().optional(),
  remarks: z.string().max(500).nullable().optional()
});

const notFoundIssueSchema = z.object({
  parentBatchId: z.string().uuid().optional(),
  flowdeskBatchId: z.string().optional(),
  reportedPhone: z.string().min(3).max(30),
  notes: z.string().max(500).optional()
});

const resolveIssueSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED']),
  resolutionNotes: z.string().min(2).max(500)
});

function buildOutboxPayload(attempt: {
  id: string;
  studentId: string;
  parentBatchId: string | null;
  flowdeskBatchId: string;
  examDate: Date;
  proctor: string;
  attemptType: ExamAttemptType;
  voucherId: string | null;
  examName: string | null;
  subjectName: string | null;
  marksObtained: Prisma.Decimal;
  maxMarks: Prisma.Decimal | null;
  updatedAt: Date;
  student: { fullName: string; phoneNormalized: string };
  enrollment: {
    flowdeskCollegeId: string;
    flowdeskCourseId: string;
    collegeRegistrationNumber: string | null;
  };
}) {
  return {
    stableRecordId: attempt.id,
    studentUuid: attempt.studentId,
    phoneNormalized: attempt.student.phoneNormalized,
    studentName: attempt.student.fullName,
    collegeId: attempt.enrollment.flowdeskCollegeId,
    courseId: attempt.enrollment.flowdeskCourseId,
    parentBatchId: attempt.parentBatchId,
    subBatchId: attempt.flowdeskBatchId,
    collegeRegistrationNumber: attempt.enrollment.collegeRegistrationNumber,
    examDate: attempt.examDate.toISOString().slice(0, 10),
    proctor: attempt.proctor,
    attemptType: attempt.attemptType,
    voucherId: attempt.voucherId,
    examName: attempt.examName,
    subjectName: attempt.subjectName,
    marksObtained: attempt.marksObtained.toString(),
    maxMarks: attempt.maxMarks ? attempt.maxMarks.toString() : null,
    updatedAt: attempt.updatedAt.toISOString()
  };
}

export const examsRouter = Router();
examsRouter.use(requireAuth);

examsRouter.get('/attempts', async (req, res, next) => {
  try {
    const parentBatchId =
      typeof req.query.parentBatchId === 'string' ? req.query.parentBatchId : undefined;
    const flowdeskBatchId =
      typeof req.query.flowdeskBatchId === 'string' ? req.query.flowdeskBatchId : undefined;
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;

    const attempts = await prisma.finalExamAttempt.findMany({
      where: {
        ...(parentBatchId ? { parentBatchId } : {}),
        ...(flowdeskBatchId ? { flowdeskBatchId } : {}),
        ...(studentId ? { studentId } : {})
      },
      include: {
        student: { select: { id: true, fullName: true, phoneNormalized: true } },
        enrollment: {
          select: {
            id: true,
            flowdeskCollegeId: true,
            flowdeskCourseId: true,
            flowdeskBatchId: true,
            collegeRegistrationNumber: true
          }
        },
        outbox: { select: { id: true, status: true, lastError: true, syncedAt: true } }
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 200
    });

    const latestAttemptIds = new Set<string>();
    const seenKeys = new Set<string>();
    for (const a of attempts) {
      const key = `${a.enrollmentId}:${a.examName ?? ''}:${a.subjectName ?? ''}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        latestAttemptIds.add(a.id);
      }
    }

    res.json({
      attempts: attempts.map((a) => ({
        ...a,
        isLatest: latestAttemptIds.has(a.id)
      }))
    });
  } catch (err) {
    next(err);
  }
});

examsRouter.post('/attempts', async (req, res, next) => {
  try {
    const parsed = createExamAttemptSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid final exam payload', parsed.error.flatten());
    }

    if (
      parsed.data.maxMarks !== undefined &&
      parsed.data.marksObtained > parsed.data.maxMarks
    ) {
      throw new ValidationError('marksObtained cannot exceed maxMarks');
    }

    const phoneNormalized = normalizePhoneNumber(parsed.data.phone);
    const student = await prisma.masterStudent.findUnique({
      where: { phoneNormalized }
    });
    if (!student) {
      throw new NotFoundError('Student Not Found');
    }

    if (parsed.data.parentBatchId) {
      const mapping = await prisma.parentBatchMapping.findFirst({
        where: {
          parentBatchId: parsed.data.parentBatchId,
          flowdeskBatchId: parsed.data.flowdeskBatchId
        }
      });
      if (!mapping) {
        throw new ValidationError(
          'Selected sub-batch does not belong to the specified Parent Training Batch'
        );
      }
    }

    const enrollment = await prisma.studentEnrollment.findFirst({
      where: {
        studentId: student.id,
        flowdeskBatchId: parsed.data.flowdeskBatchId,
        status: EnrollmentStatus.ACTIVE
      }
    });
    if (!enrollment) {
      throw new ValidationError(
        'Student does not have an active enrollment in the selected batch'
      );
    }

    const examDateStr = parsed.data.examDate ?? new Date().toISOString().slice(0, 10);
    const examDate = new Date(`${examDateStr}T00:00:00.000Z`);

    const attempt = await prisma.$transaction(async (tx) => {
      const created = await tx.finalExamAttempt.create({
        data: {
          studentId: student.id,
          enrollmentId: enrollment.id,
          parentBatchId: parsed.data.parentBatchId ?? null,
          flowdeskBatchId: enrollment.flowdeskBatchId,
          examName: parsed.data.examName?.trim() ?? null,
          subjectName: parsed.data.subjectName?.trim() ?? null,
          examDate,
          proctor: parsed.data.proctor.trim(),
          attemptType: parsed.data.attemptType,
          voucherId: parsed.data.voucherId?.trim() ?? null,
          marksObtained: parsed.data.marksObtained,
          maxMarks: parsed.data.maxMarks ?? null,
          remarks: parsed.data.remarks?.trim() ?? null,
          createdBy: req.user!.id
        },
        include: {
          student: { select: { id: true, fullName: true, phoneNormalized: true } },
          enrollment: {
            select: {
              id: true,
              flowdeskCollegeId: true,
              flowdeskCourseId: true,
              flowdeskBatchId: true,
              collegeRegistrationNumber: true
            }
          }
        }
      });

      await tx.googleSheetsSyncOutbox.create({
        data: {
          examAttemptId: created.id,
          stableRecordId: created.id,
          payload: buildOutboxPayload(created) as unknown as Prisma.InputJsonValue,
          status: OutboxStatus.PENDING
        }
      });

      return created;
    });

    // Trigger asynchronous best-effort immediate sync; failure never rolls back DB save
    processOutboxBatch().catch(() => undefined);

    res.status(201).json({ attempt });
  } catch (err) {
    next(err);
  }
});

examsRouter.patch('/attempts/:id', async (req, res, next) => {
  try {
    const parsed = updateExamAttemptSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid exam update payload', parsed.error.flatten());
    }

    const existing = await prisma.finalExamAttempt.findUnique({
      where: { id: req.params.id }
    });
    if (!existing) {
      throw new NotFoundError('Final exam attempt not found');
    }

    const nextMarks = parsed.data.marksObtained ?? Number(existing.marksObtained);
    const nextMax =
      parsed.data.maxMarks !== undefined
        ? parsed.data.maxMarks
        : existing.maxMarks
          ? Number(existing.maxMarks)
          : null;
    if (nextMax !== null && nextMarks > nextMax) {
      throw new ValidationError('marksObtained cannot exceed maxMarks');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.finalExamAttempt.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.examName !== undefined ? { examName: parsed.data.examName?.trim() ?? null } : {}),
          ...(parsed.data.subjectName !== undefined
            ? { subjectName: parsed.data.subjectName?.trim() ?? null }
            : {}),
          ...(parsed.data.examDate
            ? { examDate: new Date(`${parsed.data.examDate}T00:00:00.000Z`) }
            : {}),
          ...(parsed.data.proctor ? { proctor: parsed.data.proctor.trim() } : {}),
          ...(parsed.data.attemptType ? { attemptType: parsed.data.attemptType } : {}),
          ...(parsed.data.voucherId !== undefined
            ? { voucherId: parsed.data.voucherId?.trim() ?? null }
            : {}),
          ...(parsed.data.marksObtained !== undefined ? { marksObtained: parsed.data.marksObtained } : {}),
          ...(parsed.data.maxMarks !== undefined ? { maxMarks: parsed.data.maxMarks } : {}),
          ...(parsed.data.remarks !== undefined ? { remarks: parsed.data.remarks?.trim() ?? null } : {}),
          updatedBy: req.user!.id
        },
        include: {
          student: { select: { id: true, fullName: true, phoneNormalized: true } },
          enrollment: {
            select: {
              id: true,
              flowdeskCollegeId: true,
              flowdeskCourseId: true,
              flowdeskBatchId: true,
              collegeRegistrationNumber: true
            }
          }
        }
      });

      await tx.googleSheetsSyncOutbox.upsert({
        where: { examAttemptId: row.id },
        update: {
          payload: buildOutboxPayload(row) as unknown as Prisma.InputJsonValue,
          status: OutboxStatus.PENDING,
          nextRetryAt: new Date(),
          lastError: null
        },
        create: {
          examAttemptId: row.id,
          stableRecordId: row.id,
          payload: buildOutboxPayload(row) as unknown as Prisma.InputJsonValue,
          status: OutboxStatus.PENDING
        }
      });

      return row;
    });

    processOutboxBatch().catch(() => undefined);

    res.json({ attempt: updated });
  } catch (err) {
    next(err);
  }
});

examsRouter.post('/not-found-issues', async (req, res, next) => {
  try {
    const parsed = notFoundIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid Student Not Found issue payload', parsed.error.flatten());
    }

    const issue = await prisma.studentNotFoundIssue.create({
      data: {
        parentBatchId: parsed.data.parentBatchId ?? null,
        flowdeskBatchId: parsed.data.flowdeskBatchId ?? null,
        reportedPhone: parsed.data.reportedPhone.trim(),
        reportedBy: req.user!.id,
        notes: parsed.data.notes?.trim() ?? null
      }
    });

    res.status(201).json({ issue });
  } catch (err) {
    next(err);
  }
});

examsRouter.get('/not-found-issues', requireRole(UserRole.ADMIN), async (_req, res, next) => {
  try {
    const issues = await prisma.studentNotFoundIssue.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    res.json({ issues });
  } catch (err) {
    next(err);
  }
});

examsRouter.patch('/not-found-issues/:id', requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const parsed = resolveIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid issue resolution payload', parsed.error.flatten());
    }

    const existing = await prisma.studentNotFoundIssue.findUnique({
      where: { id: String(req.params.id) }
    });
    if (!existing) {
      throw new NotFoundError('Student Not Found issue not found');
    }

    const issue = await prisma.studentNotFoundIssue.update({
      where: { id: existing.id },
      data: {
        status: parsed.data.status as IssueStatus,
        resolvedBy: req.user!.id,
        resolutionNotes: parsed.data.resolutionNotes.trim(),
        resolvedAt: new Date()
      }
    });

    res.json({ issue });
  } catch (err) {
    next(err);
  }
});
