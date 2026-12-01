import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../common/auth';
import { prisma } from '../../common/db';
import { ConflictError, NotFoundError, ValidationError } from '../../common/errors';

const createParentBatchSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  flowdeskBatchIds: z.array(z.string().min(1)).min(1)
});

const updateParentBatchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(500).optional(),
  flowdeskBatchIds: z.array(z.string().min(1)).min(1).optional()
});

export const parentBatchesRouter = Router();
parentBatchesRouter.use(requireAuth);

parentBatchesRouter.get('/', async (_req, res, next) => {
  try {
    const parentBatches = await prisma.parentTrainingBatch.findMany({
      include: {
        mappings: {
          include: {
            flowdeskBatch: {
              include: { college: true, course: true }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ parentBatches });
  } catch (err) {
    next(err);
  }
});

parentBatchesRouter.post('/', requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const parsed = createParentBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid parent training batch payload', parsed.error.flatten());
    }

    const existingBatches = await prisma.flowdeskBatch.findMany({
      where: { id: { in: parsed.data.flowdeskBatchIds } }
    });
    if (existingBatches.length !== parsed.data.flowdeskBatchIds.length) {
      throw new ValidationError('One or more Flowdesk Batch IDs do not exist');
    }

    const alreadyMapped = await prisma.parentBatchMapping.findMany({
      where: { flowdeskBatchId: { in: parsed.data.flowdeskBatchIds } }
    });
    if (alreadyMapped.length > 0) {
      throw new ConflictError('One or more Flowdesk Batches are already assigned to a Parent Training Batch');
    }

    const parentBatch = await prisma.parentTrainingBatch.create({
      data: {
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim(),
        createdBy: req.user!.id,
        mappings: {
          create: parsed.data.flowdeskBatchIds.map((flowdeskBatchId) => ({ flowdeskBatchId }))
        }
      },
      include: {
        mappings: {
          include: { flowdeskBatch: { include: { college: true, course: true } } }
        }
      }
    });

    res.status(201).json({ parentBatch });
  } catch (err) {
    next(err);
  }
});

parentBatchesRouter.patch('/:id', requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const parsed = updateParentBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid parent batch update payload', parsed.error.flatten());
    }

    const existing = await prisma.parentTrainingBatch.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) {
      throw new NotFoundError('Parent Training Batch not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.flowdeskBatchIds) {
        const batches = await tx.flowdeskBatch.findMany({
          where: { id: { in: parsed.data.flowdeskBatchIds } }
        });
        if (batches.length !== parsed.data.flowdeskBatchIds.length) {
          throw new ValidationError('One or more Flowdesk Batch IDs do not exist');
        }
        await tx.parentBatchMapping.deleteMany({ where: { parentBatchId: existing.id } });
        await tx.parentBatchMapping.createMany({
          data: parsed.data.flowdeskBatchIds.map((flowdeskBatchId) => ({
            parentBatchId: existing.id,
            flowdeskBatchId
          }))
        });
      }

      return tx.parentTrainingBatch.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.name ? { name: parsed.data.name.trim() } : {}),
          ...(parsed.data.description !== undefined ? { description: parsed.data.description.trim() } : {})
        },
        include: {
          mappings: { include: { flowdeskBatch: { include: { college: true, course: true } } } }
        }
      });
    });

    res.json({ parentBatch: updated });
  } catch (err) {
    next(err);
  }
});

parentBatchesRouter.get('/:id/students', async (req, res, next) => {
  try {
    const parentBatch = await prisma.parentTrainingBatch.findUnique({
      where: { id: req.params.id },
      include: { mappings: true }
    });
    if (!parentBatch) {
      throw new NotFoundError('Parent Training Batch not found');
    }

    const subBatchIds = parentBatch.mappings.map((m) => m.flowdeskBatchId);
    const filterBatchId =
      typeof req.query.flowdeskBatchId === 'string' && subBatchIds.includes(req.query.flowdeskBatchId)
        ? req.query.flowdeskBatchId
        : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        flowdeskBatchId: filterBatchId ? filterBatchId : { in: subBatchIds },
        ...(search
          ? {
              student: {
                OR: [
                  { fullName: { contains: search, mode: 'insensitive' } },
                  { phoneNormalized: { contains: search } }
                ]
              }
            }
          : {})
      },
      include: { student: true },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ parentBatch, enrollments });
  } catch (err) {
    next(err);
  }
});
