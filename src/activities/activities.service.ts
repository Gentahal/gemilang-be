import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface RecordActivityInput {
  ownerId?: string | null;
  projectId?: string | null;
  actor?: string;
  action: string;
  target: string;
  detail?: string;
}

@Injectable()
export class ActivitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: RecordActivityInput): Promise<void> {
    try {
      await this.prisma.activityLog.create({
        data: {
          ownerId: input.ownerId ?? null,
          projectId: input.projectId ?? null,
          actor: input.actor?.trim() || 'Tim Gemilang',
          action: input.action,
          target: input.target,
          detail: input.detail ?? '',
        },
      });
    } catch {
      // Activity logging should never break primary CRUD mutations
    }
  }

  async findRecent(ownerId: string, limit = 25, projectId?: string) {
    const safeLimit = Math.min(Math.max(1, Number(limit) || 25), 100);
    return this.prisma.activityLog.findMany({
      where: {
        ownerId,
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
      include: {
        project: {
          select: { id: true, name: true },
        },
      },
    });
  }
}
