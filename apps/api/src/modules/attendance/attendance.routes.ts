import { Router } from 'express';
import { AttendanceSessionType, AttendanceStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../common/auth';
import { prisma } from '../../common/db';
import { ConflictError, NotFoundError, ValidationError } from '../../common/errors';

const recordSessionSchema = z.object({
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'),
  sessionType: z.nativeEnum(AttendanceSessionType),
  parentBatchId: z.string().uuid().optional(),
  records: z
    .array(
      z.object({
        enrollmentId: z.string().uuid(),
        status: z.nativeEnum(AttendanceStatus)
      })
    )
    .min(1)
});

const correctAttendanceSchema = z.object({
  status: z.nativeEnum(AttendanceStatus),
  reason: z.string().min(3).max(500)
});

export const attendanceRouter = Router();
attendanceRouter.use(requireAuth);

attendanceRouter.post('/sessions', async (req, res, next) => {
  try {
    const parsed = recordSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid attendance payload', parsed.error.flatten());
    }

    const attendanceDate = new Date(`${parsed.data.attendanceDate}T00:00:00.000Z`);
    const enrollmentIds = parsed.data.records.map((r) => r.enrollmentId);
    const enrollments = await prisma.studentEnrollment.findMany({
      where: { id: { in: enrollmentIds } }
    });
    if (enrollments.length !== enrollmentIds.length) {
      throw new ValidationError('One or more enrollment IDs do not exist');
    }

    const enrollmentMap = new Map(enrollments.map((e) => [e.id, e]));

    const created = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const rec of parsed.data.records) {
        const existing = await tx.attendanceSession.findUnique({
          where: {
            enrollmentId_attendanceDate_sessionType: {
              enrollmentId: rec.enrollmentId,
              attendanceDate,
              sessionType: parsed.data.sessionType
            }
          }
        });
        if (existing) {
          throw new ConflictError(
            `Attendance already recorded for enrollment ${rec.enrollmentId} on ${parsed.data.attendanceDate} (${parsed.data.sessionType}). Saved attendance cannot be overwritten here.`
          );
        }

        const enrollment = enrollmentMap.get(rec.enrollmentId)!;
        const row = await tx.attendanceSession.create({
          data: {
            studentId: enrollment.studentId,
            enrollmentId: enrollment.id,
            parentBatchId: parsed.data.parentBatchId ?? null,
            flowdeskBatchId: enrollment.flowdeskBatchId,
            attendanceDate,
            sessionType: parsed.data.sessionType,
            status: rec.status,
            recordedBy: req.user!.id
          }
        });
        results.push(row);
      }
      return results;
    });

    res.status(201).json({ sessions: created });
  } catch (err) {
    next(err);
  }
});

attendanceRouter.patch('/sessions/:id', requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const parsed = correctAttendanceSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid attendance correction payload', parsed.error.flatten());
    }

    const existing = await prisma.attendanceSession.findUnique({
      where: { id: String(req.params.id) }
    });
    if (!existing) {
      throw new NotFoundError('Attendance session record not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.attendanceAuditLog.create({
        data: {
          attendanceId: existing.id,
          oldStatus: existing.status,
          newStatus: parsed.data.status,
          correctedBy: req.user!.id,
          reason: parsed.data.reason.trim()
        }
      });

      return tx.attendanceSession.update({
        where: { id: existing.id },
        data: {
          status: parsed.data.status,
          updatedBy: req.user!.id
        },
        include: { auditLogs: { orderBy: { correctedAt: 'desc' } } }
      });
    });

    res.json({ session: updated });
  } catch (err) {
    next(err);
  }
});

attendanceRouter.get('/sessions', async (req, res, next) => {
  try {
    const flowdeskBatchId =
      typeof req.query.flowdeskBatchId === 'string' ? req.query.flowdeskBatchId : undefined;
    const parentBatchId =
      typeof req.query.parentBatchId === 'string' ? req.query.parentBatchId : undefined;
    const dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;

    const sessions = await prisma.attendanceSession.findMany({
      where: {
        ...(flowdeskBatchId ? { flowdeskBatchId } : {}),
        ...(parentBatchId ? { parentBatchId } : {}),
        ...(dateStr ? { attendanceDate: new Date(`${dateStr}T00:00:00.000Z`) } : {})
      },
      include: {
        student: { select: { id: true, fullName: true, phoneNormalized: true } },
        auditLogs: { orderBy: { correctedAt: 'desc' } }
      },
      orderBy: [{ attendanceDate: 'desc' }, { sessionType: 'asc' }],
      take: 200
    });

    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

attendanceRouter.get('/reports', async (req, res, next) => {
  try {
    const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : undefined;
    const flowdeskBatchId =
      typeof req.query.flowdeskBatchId === 'string' ? req.query.flowdeskBatchId : undefined;
    const parentBatchId =
      typeof req.query.parentBatchId === 'string' ? req.query.parentBatchId : undefined;
    const flowdeskCollegeId =
      typeof req.query.flowdeskCollegeId === 'string' ? req.query.flowdeskCollegeId : undefined;

    const sessions = await prisma.attendanceSession.findMany({
      where: {
        ...(studentId ? { studentId } : {}),
        ...(flowdeskBatchId ? { flowdeskBatchId } : {}),
        ...(parentBatchId ? { parentBatchId } : {}),
        ...(flowdeskCollegeId ? { enrollment: { flowdeskCollegeId } } : {})
      },
      include: {
        student: { select: { id: true, fullName: true, phoneNormalized: true } },
        enrollment: { select: { id: true, flowdeskCollegeId: true, flowdeskBatchId: true } }
      }
    });

    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;

    for (const s of sessions) {
      if (s.status === AttendanceStatus.PRESENT) presentCount++;
      else if (s.status === AttendanceStatus.ABSENT) absentCount++;
      else if (s.status === AttendanceStatus.LATE) lateCount++;
    }

    res.json({
      summary: {
        totalRecordedSessions: sessions.length,
        presentCount,
        absentCount,
        lateCount,
        // Business rule for Late weighting is intentionally NOT invented;
        // remains null until approved.
        attendancePercentage: null,
        lateWeightingStatus: 'UNRESOLVED_BUSINESS_RULE'
      },
      sessions
    });
  } catch (err) {
    next(err);
  }
});
