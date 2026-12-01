import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed in production');
  }

  const adminPasswordHash = await bcrypt.hash('Admin@123456', 10);
  const trainerPasswordHash = await bcrypt.hash('Trainer@123456', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@mostracker.local' },
    update: {},
    create: {
      email: 'admin@mostracker.local',
      passwordHash: adminPasswordHash,
      fullName: 'MOS Admin',
      role: UserRole.ADMIN
    }
  });

  await prisma.user.upsert({
    where: { email: 'trainer@mostracker.local' },
    update: {},
    create: {
      email: 'trainer@mostracker.local',
      passwordHash: trainerPasswordHash,
      fullName: 'MOS Trainer',
      role: UserRole.TRAINER
    }
  });

  await prisma.flowdeskCollege.upsert({
    where: { id: 'fd-col-sims' },
    update: { name: 'SIMS College', code: 'SIMS' },
    create: { id: 'fd-col-sims', name: 'SIMS College', code: 'SIMS' }
  });

  await prisma.flowdeskCourse.upsert({
    where: { id: 'fd-crs-mba' },
    update: { name: 'MBA Analytics', code: 'MBA', collegeId: 'fd-col-sims' },
    create: { id: 'fd-crs-mba', collegeId: 'fd-col-sims', name: 'MBA Analytics', code: 'MBA' }
  });

  await prisma.flowdeskBatch.upsert({
    where: { id: 'fd-bat-1' },
    update: { name: 'Flowdesk Batch 1', academicTerm: '2026-27' },
    create: {
      id: 'fd-bat-1',
      collegeId: 'fd-col-sims',
      courseId: 'fd-crs-mba',
      name: 'Flowdesk Batch 1',
      academicTerm: '2026-27'
    }
  });

  await prisma.flowdeskBatch.upsert({
    where: { id: 'fd-bat-2' },
    update: { name: 'Flowdesk Batch 2', academicTerm: '2026-27' },
    create: {
      id: 'fd-bat-2',
      collegeId: 'fd-col-sims',
      courseId: 'fd-crs-mba',
      name: 'Flowdesk Batch 2',
      academicTerm: '2026-27'
    }
  });

  const parentBatch = await prisma.parentTrainingBatch.upsert({
    where: { name: 'SIMS 1 MBA 2627' },
    update: {},
    create: {
      name: 'SIMS 1 MBA 2627',
      description: 'Combined MBA 2026-27 training cohort',
      createdBy: admin.id
    }
  });

  for (const batchId of ['fd-bat-1', 'fd-bat-2']) {
    await prisma.parentBatchMapping.upsert({
      where: { flowdeskBatchId: batchId },
      update: {},
      create: {
        parentBatchId: parentBatch.id,
        flowdeskBatchId: batchId
      }
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
