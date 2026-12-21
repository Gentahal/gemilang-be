import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface RecordActivityInput {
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

  async findRecent(limit = 25, projectId?: string) {
    const safeLimit = Math.min(Math.max(1, Number(limit) || 25), 100);
    return this.prisma.activityLog.findMany({
      where: projectId ? { projectId } : undefined,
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
