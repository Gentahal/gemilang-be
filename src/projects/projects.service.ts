import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  Project as PrismaProject,
  ProjectStatus as PrismaProjectStatus,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
import { CreateProjectDto } from './dto/create-project.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { Project, ProjectStatus } from './entities/project.entity.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActivitiesService } from '../activities/activities.service.js';

type ProjectWithTaskSummary = PrismaProject & {
  tasks?: Array<{ status: PrismaTaskStatus }>;
};

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activities?: ActivitiesService,
  ) {}

  private mapToPrismaStatus(
    status?: ProjectStatus | string | null,
  ): PrismaProjectStatus | undefined {
    if (!status) return undefined;
    switch (status) {
      case ProjectStatus.PLANNING:
      case 'PLANNING':
        return PrismaProjectStatus.PLANNING;
      case ProjectStatus.IN_PROGRESS:
      case 'IN_PROGRESS':
        return PrismaProjectStatus.IN_PROGRESS;
      case ProjectStatus.ON_HOLD:
      case 'ON_HOLD':
        return PrismaProjectStatus.ON_HOLD;
      case ProjectStatus.COMPLETED:
      case 'COMPLETED':
        return PrismaProjectStatus.COMPLETED;
      default:
        return undefined;
    }
  }

  private mapToDomainStatus(status: string): ProjectStatus {
    switch (status) {
      case PrismaProjectStatus.PLANNING:
      case 'Planning':
        return ProjectStatus.PLANNING;
      case PrismaProjectStatus.IN_PROGRESS:
      case 'In Progress':
        return ProjectStatus.IN_PROGRESS;
      case PrismaProjectStatus.ON_HOLD:
      case 'On Hold':
        return ProjectStatus.ON_HOLD;
      case PrismaProjectStatus.COMPLETED:
      case 'Completed':
        return ProjectStatus.COMPLETED;
      default:
        return status as ProjectStatus;
    }
  }

  private computeProgress(
    status: ProjectStatus,
    taskCount: number,
    completedTaskCount: number,
  ): number {
    if (taskCount > 0) {
      return Math.round((completedTaskCount / taskCount) * 100);
    }
    if (status === ProjectStatus.COMPLETED) return 100;
    return 0;
  }

  private formatProject(project: ProjectWithTaskSummary): Project {
    const domainStatus = this.mapToDomainStatus(project.status);
    const tasks = project.tasks ?? [];
    const taskCount = tasks.length;
    const completedTaskCount = tasks.filter(
      (t) => t.status === PrismaTaskStatus.DONE,
    ).length;

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      status: domainStatus,
      deadline: project.deadline,
      ownerId: project.ownerId,
      ownerName: project.ownerName || project.ownerId,
      taskCount,
      completedTaskCount,
      progress: this.computeProgress(
        domainStatus,
        taskCount,
        completedTaskCount,
      ),
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }

  async create(
    userId: string,
    createProjectDto: CreateProjectDto,
    actorName?: string,
  ): Promise<Project> {
    const trimmedName = createProjectDto.name.trim();
    const isDuplicate = await this.prisma.project.findFirst({
      where: { ownerId: userId, name: trimmedName },
    });
    if (isDuplicate) {
      throw new ConflictException(
        `Project dengan nama "${trimmedName}" sudah ada di akun Anda.`,
      );
    }

    const prismaStatus =
      this.mapToPrismaStatus(createProjectDto.status) ??
      PrismaProjectStatus.PLANNING;

    const resolvedOwnerName =
      createProjectDto.ownerName?.trim() ||
      createProjectDto.ownerId?.trim() ||
      actorName?.trim() ||
      'Tim Gemilang';

    const created = await this.prisma.project.create({
      data: {
        name: trimmedName,
        description: createProjectDto.description?.trim() || '',
        status: prismaStatus,
        deadline: createProjectDto.deadline
          ? new Date(createProjectDto.deadline)
          : null,
        ownerId: userId,
        ownerName: resolvedOwnerName,
      },
      include: {
        tasks: { select: { status: true } },
      },
    });

    await this.activities?.record({
      ownerId: userId,
      projectId: created.id,
      actor: actorName || resolvedOwnerName,
      action: 'project.created',
      target: created.name,
      detail: `Status awal: ${this.mapToDomainStatus(created.status)}`,
    });

    return this.formatProject(created);
  }

  async findAll(
    userId: string,
    status?: ProjectStatus,
    search?: string,
    sort?: string,
  ): Promise<Project[]> {
    const prismaStatus = this.mapToPrismaStatus(status);
    const trimmedSearch = search?.trim();

    const orderBy =
      sort === 'name'
        ? { name: 'asc' as const }
        : sort === 'deadline'
          ? [{ deadline: 'asc' as const }, { createdAt: 'desc' as const }]
          : { createdAt: 'desc' as const };

    const projects = await this.prisma.project.findMany({
      where: {
        ownerId: userId,
        status: prismaStatus,
        OR: trimmedSearch
          ? [
              { name: { contains: trimmedSearch, mode: 'insensitive' } },
              { description: { contains: trimmedSearch, mode: 'insensitive' } },
              { ownerName: { contains: trimmedSearch, mode: 'insensitive' } },
            ]
          : undefined,
      },
      include: {
        tasks: { select: { status: true } },
      },
      orderBy,
    });

    return projects.map((p) => this.formatProject(p));
  }

  async findOne(userId: string, id: string): Promise<Project> {
    const project = await this.prisma.project.findFirst({
      where: { id, ownerId: userId },
      include: {
        tasks: { select: { status: true } },
      },
    });
    if (!project) {
      throw new NotFoundException(`Project dengan ID ${id} tidak ditemukan.`);
    }
    return this.formatProject(project);
  }

  async update(
    userId: string,
    id: string,
    updateProjectDto: UpdateProjectDto,
    actorName?: string,
  ): Promise<Project> {
    const existing = await this.findOne(userId, id);
    const trimmedName = updateProjectDto.name?.trim();

    if (trimmedName) {
      const duplicate = await this.prisma.project.findFirst({
        where: {
          ownerId: userId,
          name: trimmedName,
          NOT: { id },
        },
      });
      if (duplicate) {
        throw new ConflictException(
          `Project dengan nama "${trimmedName}" sudah ada di akun Anda.`,
        );
      }
    }

    const prismaStatus = this.mapToPrismaStatus(updateProjectDto.status);
    const nextOwnerName =
      updateProjectDto.ownerName !== undefined
        ? updateProjectDto.ownerName.trim()
        : updateProjectDto.ownerId !== undefined
          ? updateProjectDto.ownerId.trim()
          : undefined;

    const updated = await this.prisma.project.update({
      where: { id },
      data: {
        name: trimmedName,
        description:
          updateProjectDto.description !== undefined
            ? updateProjectDto.description.trim()
            : undefined,
        status: prismaStatus,
        deadline:
          updateProjectDto.deadline !== undefined
            ? updateProjectDto.deadline
              ? new Date(updateProjectDto.deadline)
              : null
            : undefined,
        ownerName: nextOwnerName,
      },
      include: {
        tasks: { select: { status: true } },
      },
    });

    const formatted = this.formatProject(updated);
    await this.activities?.record({
      ownerId: userId,
      projectId: updated.id,
      actor: actorName || formatted.ownerName,
      action:
        updateProjectDto.status && updateProjectDto.status !== existing.status
          ? 'project.status_changed'
          : 'project.updated',
      target: updated.name,
      detail:
        updateProjectDto.status && updateProjectDto.status !== existing.status
          ? `${existing.status} → ${formatted.status}`
          : 'Detail proyek diperbarui',
    });

    return formatted;
  }

  async remove(
    userId: string,
    id: string,
    actorName?: string,
  ): Promise<Project> {
    const project = await this.prisma.project.findFirst({
      where: { id, ownerId: userId },
    });
    if (!project) {
      throw new NotFoundException(
        `Project dengan ID ${id} tidak ditemukan untuk dihapus.`,
      );
    }

    const deleted = await this.prisma.project.delete({
      where: { id },
    });

    await this.activities?.record({
      ownerId: userId,
      projectId: null,
      actor: actorName || project.ownerName,
      action: 'project.deleted',
      target: project.name,
      detail: 'Proyek dihapus permanen',
    });

    return this.formatProject(deleted);
  }

  async getStats(userId: string) {
    const [totalProjects, byStatus, tasks] = await Promise.all([
      this.prisma.project.count({ where: { ownerId: userId } }),
      this.prisma.project.groupBy({
        by: ['status'],
        where: { ownerId: userId },
        _count: { _all: true },
      }),
      this.prisma.task
        ? this.prisma.task.findMany({
            where: { project: { ownerId: userId } },
            select: { status: true, dueDate: true, priority: true },
          })
        : Promise.resolve([]),
    ]);

    const now = Date.now();
    const sevenDaysMs = 7 * 86400000;

    let todo = 0;
    let inProgress = 0;
    let review = 0;
    let done = 0;
    let overdue = 0;
    let dueSoon = 0;

    for (const task of tasks) {
      if (task.status === PrismaTaskStatus.TODO) todo++;
      else if (task.status === PrismaTaskStatus.IN_PROGRESS) inProgress++;
      else if (task.status === PrismaTaskStatus.REVIEW) review++;
      else if (task.status === PrismaTaskStatus.DONE) done++;

      if (task.status !== PrismaTaskStatus.DONE && task.dueDate) {
        const diff = task.dueDate.getTime() - now;
        if (diff < 0) overdue++;
        else if (diff <= sevenDaysMs) dueSoon++;
      }
    }

    const totalTasks = tasks.length;
    const completionRate =
      totalTasks > 0 ? Math.round((done / totalTasks) * 100) : 0;

    return {
      totalProjects,
      byStatus: byStatus.map((item) => ({
        status: this.mapToDomainStatus(item.status),
        count: item._count._all,
      })),
      tasks: {
        total: totalTasks,
        todo,
        inProgress,
        review,
        done,
        overdue,
        dueSoon,
        completionRate,
      },
    };
  }
}
