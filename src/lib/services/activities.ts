import { prisma } from '../db';
import { requireMembership } from '../permissions';

export async function recordActivity(
  projectId: string,
  actorId: string,
  type: string,
  detail: string,
  taskId: string | null,
) {
  const activity = await prisma.activity.create({ data: { projectId, actorId, type, detail, taskId } });
  // The project list puts the most recently touched project first, but Prisma's
  // @updatedAt only fires when the Project row itself changes: adding a task,
  // moving a card or commenting left the project exactly where it was, so a
  // busy project sank below one nobody had worked in. Every one of those writes
  // records an activity, so touching here covers all of them at once.
  await prisma.project.updateMany({ where: { id: projectId }, data: { updatedAt: new Date() } });
  return activity;
}

export async function listActivities(projectId: string, userId: string, taskId?: string) {
  await requireMembership(projectId, userId);
  return prisma.activity.findMany({
    where: { projectId, ...(taskId ? { taskId } : {}) },
    include: { actor: true },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}
