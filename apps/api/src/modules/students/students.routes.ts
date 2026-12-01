import { Router } from 'express';
import { ApprovalStatus, EnrollmentStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../common/auth';
import { prisma } from '../../common/db';
import { ConflictError, NotFoundError, ValidationError } from '../../common/errors';
import { normalizePhoneNumber } from '../../common/phone';

const updateStudentSchema = z.object({
  fullName: z.string().min(2).max(160).optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().min(8).max(20).optional(),
  phoneChangeReason: z.string().min(3).max(300).optional()
});

const resolveApprovalSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().max(500).optional()
});

export const studentsRouter = Router();
studentsRouter.use(requireAuth);

studentsRouter.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const flowdeskBatchId =
      typeof req.query.flowdeskBatchId === 'string' ? req.query.flowdeskBatchId : undefined;
    const flowdeskCollegeId =
      typeof req.query.flowdeskCollegeId === 'string' ? req.query.flowdeskCollegeId : undefined;

    const students = await prisma.masterStudent.findMany({
      where: {
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { phoneNormalized: { contains: search } }
              ]
            }
          : {}),
        ...(flowdeskBatchId || flowdeskCollegeId
          ? {
              enrollments: {
                some: {
                  ...(flowdeskBatchId ? { flowdeskBatchId } : {}),
                  ...(flowdeskCollegeId ? { flowdeskCollegeId } : {})
                }
              }
            }
          : {})
      },
      include: {
        enrollments: { orderBy: { createdAt: 'desc' } }
      },
      orderBy: { createdAt: 'desc' },
      take: 100
    });

    res.json({ students });
  } catch (err) {
    next(err);
  }
});

studentsRouter.get('/lookup', async (req, res, next) => {
  try {
    const rawPhone = typeof req.query.phone === 'string' ? req.query.phone : '';
    const parentBatchId = typeof req.query.parentBatchId === 'string' ? req.query.parentBatchId : undefined;
    const flowdeskBatchId =
      typeof req.query.flowdeskBatchId === 'string' ? req.query.flowdeskBatchId : undefined;

    if (!rawPhone) {
      throw new ValidationError('phone query parameter is required');
    }

    const phoneNormalized = normalizePhoneNumber(rawPhone);
    const student = await prisma.masterStudent.findUnique({
      where: { phoneNormalized },
      include: {
        enrollments: {
          where: { status: EnrollmentStatus.ACTIVE },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!student) {
      throw new NotFoundError('Student Not Found for the provided phone number');
    }

    let allowedBatchIds: string[] | undefined;
    if (parentBatchId) {
      const parentBatch = await prisma.parentTrainingBatch.findUnique({
        where: { id: parentBatchId },
        include: { mappings: true }
      });
      if (!parentBatch) {
        throw new NotFoundError('Parent Training Batch not found');
      }
      allowedBatchIds = parentBatch.mappings.map((m) => m.flowdeskBatchId);
    }

    const matchingEnrollments = student.enrollments.filter((enr) => {
      if (flowdeskBatchId && enr.flowdeskBatchId !== flowdeskBatchId) return false;
      if (allowedBatchIds && !allowedBatchIds.includes(enr.flowdeskBatchId)) return false;
      return true;
    });

    if (matchingEnrollments.length === 0) {
      throw new NotFoundError('Student Not Found in the selected Parent Batch or Sub-batch');
    }

    res.json({
      student: {
        id: student.id,
        fullName: student.fullName,
        phoneNormalized: student.phoneNormalized
      },
      enrollment: matchingEnrollments[0],
      matchingEnrollments
    });
  } catch (err) {
    next(err);
  }
});

studentsRouter.get('/approvals', requireRole(UserRole.ADMIN), async (_req, res, next) => {
  try {
    const approvals = await prisma.enrollmentApprovalRequest.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json({ approvals });
  } catch (err) {
    next(err);
  }
});

studentsRouter.post('/approvals/:id/resolve', requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const parsed = resolveApprovalSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid approval resolution payload', parsed.error.flatten());
    }

    const request = await prisma.enrollmentApprovalRequest.findUnique({
      where: { id: String(req.params.id) }
    });
    if (!request) {
      throw new NotFoundError('Enrollment approval request not found');
    }
    if (request.status !== ApprovalStatus.PENDING) {
      throw new ConflictError('Enrollment approval request has already been resolved');
    }

    const result = await prisma.$transaction(async (tx) => {
      const updatedReq = await tx.enrollmentApprovalRequest.update({
        where: { id: request.id },
        data: {
          status: parsed.data.decision as ApprovalStatus,
          reviewedBy: req.user!.id,
          reviewNotes: parsed.data.reviewNotes?.trim(),
          reviewedAt: new Date()
        }
      });

      let enrollment = null;
      if (parsed.data.decision === 'APPROVED') {
        enrollment = await tx.studentEnrollment.create({
          data: {
            studentId: request.studentId,
            flowdeskCollegeId: request.flowdeskCollegeId,
            flowdeskCourseId: request.flowdeskCourseId,
            flowdeskBatchId: request.flowdeskBatchId,
            collegeRegistrationNumber: request.collegeRegistrationNumber,
            status: EnrollmentStatus.ACTIVE,
            statusHistory: {
              create: {
                previousStatus: null,
                newStatus: EnrollmentStatus.ACTIVE,
                changedBy: req.user!.id,
                reason: `Cross-course enrollment approved: ${parsed.data.reviewNotes ?? 'Admin approved'}`
              }
            }
          }
        });
      }

      return { approval: updatedReq, enrollment };
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

studentsRouter.get('/:id', async (req, res, next) => {
  try {
    const student = await prisma.masterStudent.findUnique({
      where: { id: req.params.id },
      include: {
        phoneHistory: { orderBy: { changedAt: 'desc' } },
        enrollments: {
          include: { statusHistory: { orderBy: { changedAt: 'desc' } } },
          orderBy: { createdAt: 'desc' }
        },
        examAttempts: { orderBy: { createdAt: 'desc' } }
      }
    });
    if (!student) {
      throw new NotFoundError('MasterStudent not found');
    }
    res.json({ student });
  } catch (err) {
    next(err);
  }
});

studentsRouter.patch('/:id', requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const parsed = updateStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid student update payload', parsed.error.flatten());
    }

    const existing = await prisma.masterStudent.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) {
      throw new NotFoundError('MasterStudent not found');
    }

    const nextPhone = parsed.data.phone ? normalizePhoneNumber(parsed.data.phone) : undefined;
    if (nextPhone && nextPhone !== existing.phoneNormalized) {
      if (!parsed.data.phoneChangeReason) {
        throw new ValidationError('phoneChangeReason is required when changing a student phone number');
      }
      const conflict = await prisma.masterStudent.findUnique({
        where: { phoneNormalized: nextPhone }
      });
      if (conflict) {
        throw new ConflictError(`Phone number ${nextPhone} already belongs to another MasterStudent`);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (nextPhone && nextPhone !== existing.phoneNormalized) {
        await tx.masterStudentPhoneHistory.create({
          data: {
            studentId: existing.id,
            oldPhone: existing.phoneNormalized,
            newPhone: nextPhone,
            changedBy: req.user!.id,
            reason: parsed.data.phoneChangeReason!
          }
        });
      }

      return tx.masterStudent.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.fullName ? { fullName: parsed.data.fullName.trim() } : {}),
          ...(parsed.data.email !== undefined ? { email: parsed.data.email } : {}),
          ...(nextPhone ? { phoneNormalized: nextPhone } : {})
        },
        include: { phoneHistory: { orderBy: { changedAt: 'desc' } } }
      });
    });

    res.json({ student: updated });
  } catch (err) {
    next(err);
  }
});
