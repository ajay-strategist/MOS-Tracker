import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { requireAuth, requireRole } from '../../common/auth';
import { prisma } from '../../common/db';
import { syncFlowdeskReferenceData } from './flowdesk.service';

export const flowdeskRouter = Router();
flowdeskRouter.use(requireAuth);

flowdeskRouter.get('/colleges', async (_req, res, next) => {
  try {
    const colleges = await prisma.flowdeskCollege.findMany({ orderBy: { name: 'asc' } });
    res.json({ colleges });
  } catch (err) {
    next(err);
  }
});

flowdeskRouter.get('/courses', async (req, res, next) => {
  try {
    const collegeId = typeof req.query.collegeId === 'string' ? req.query.collegeId : undefined;
    const courses = await prisma.flowdeskCourse.findMany({
      where: collegeId ? { collegeId } : undefined,
      orderBy: { name: 'asc' }
    });
    res.json({ courses });
  } catch (err) {
    next(err);
  }
});

flowdeskRouter.get('/batches', async (req, res, next) => {
  try {
    const collegeId = typeof req.query.collegeId === 'string' ? req.query.collegeId : undefined;
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : undefined;
    const batches = await prisma.flowdeskBatch.findMany({
      where: {
        ...(collegeId ? { collegeId } : {}),
        ...(courseId ? { courseId } : {})
      },
      include: { college: true, course: true },
      orderBy: { name: 'asc' }
    });
    res.json({ batches });
  } catch (err) {
    next(err);
  }
});

flowdeskRouter.get('/sync-status', requireRole(UserRole.ADMIN), async (_req, res, next) => {
  try {
    const logs = await prisma.flowdeskSyncLog.findMany({
      orderBy: { startedAt: 'desc' },
      take: 20
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

flowdeskRouter.post('/sync', requireRole(UserRole.ADMIN), async (_req, res, next) => {
  try {
    const result = await syncFlowdeskReferenceData();
    res.json({ sync: result });
  } catch (err) {
    next(err);
  }
});
