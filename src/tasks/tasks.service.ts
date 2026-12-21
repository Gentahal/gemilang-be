import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Task as PrismaTask,
  TaskPriority as PrismaTaskPriority,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActivitiesService } from '../activities/activities.service.js';
import {
  TaskItem,
  TaskPriority,
  TaskStatus,
} from './entities/task.entity.js';
import { CreateTaskDto, UpdateTaskDto } from './dto/task.dto.js';

type TaskWithProject = PrismaTask & {
  project?: { id: string; name: string; ownerId?: string } | null;
};

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activities: ActivitiesService,
  ) {}

  mapToPrismaStatus(
    status?: TaskStatus | string | null,
  ): PrismaTaskStatus | undefined {
    if (!status) return undefined;
    switch (status) {
      case TaskStatus.TODO:
      case 'TODO':
        return PrismaTaskStatus.TODO;
      case TaskStatus.IN_PROGRESS:
      case 'IN_PROGRESS':
        return PrismaTaskStatus.IN_PROGRESS;
      case TaskStatus.REVIEW:
      case 'REVIEW':
        return PrismaTaskStatus.REVIEW;
      case TaskStatus.DONE:
      case 'DONE':
        return PrismaTaskStatus.DONE;
      default:
        return undefined;
    }
  }

  mapToDomainStatus(status: string): TaskStatus {
    switch (status) {
      case PrismaTaskStatus.TODO:
      case 'To Do':
        return TaskStatus.TODO;
      case PrismaTaskStatus.IN_PROGRESS:
      case 'In Progress':
        return TaskStatus.IN_PROGRESS;
      case PrismaTaskStatus.REVIEW:
      case 'Review':
        return TaskStatus.REVIEW;
      case PrismaTaskStatus.DONE:
      case 'Done':
        return TaskStatus.DONE;
      default:
        return TaskStatus.TODO;
    }
  }

  mapToPrismaPriority(
    priority?: TaskPriority | string | null,
  ): PrismaTaskPriority | undefined {
    if (!priority) return undefined;
    switch (priority) {
      case TaskPriority.LOW:
      case 'LOW':
        return PrismaTaskPriority.LOW;
      case TaskPriority.MEDIUM:
      case 'MEDIUM':
        return PrismaTaskPriority.MEDIUM;
      case TaskPriority.HIGH:
      case 'HIGH':
        return PrismaTaskPriority.HIGH;
      case TaskPriority.URGENT:
      case 'URGENT':
        return PrismaTaskPriority.URGENT;
      default:
        return undefined;
    }
  }

  mapToDomainPriority(priority: string): TaskPriority {
    switch (priority) {
      case PrismaTaskPriority.LOW:
      case 'Low':
        return TaskPriority.LOW;
      case PrismaTaskPriority.MEDIUM:
      case 'Medium':
        return TaskPriority.MEDIUM;
      case PrismaTaskPriority.HIGH:
      case 'High':
        return TaskPriority.HIGH;
      case PrismaTaskPriority.URGENT:
      case 'Urgent':
        return TaskPriority.URGENT;
      default:
        return TaskPriority.MEDIUM;
    }
  }

  private formatTask(task: TaskWithProject): TaskItem {
    return {
      id: task.id,
      projectId: task.projectId,
      projectName: task.project?.name,
      title: task.title,
      description: task.description,
      status: this.mapToDomainStatus(task.status),
      priority: this.mapToDomainPriority(task.priority),
      assignee: task.assignee,
      dueDate: task.dueDate,
      position: task.position,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  }

  async findAll(
    userId: string,
    filters?: {
      projectId?: string;
      status?: string;
      priority?: string;
      search?: string;
    },
  ): Promise<TaskItem[]> {
    const prismaStatus = this.mapToPrismaStatus(filters?.status);
    const prismaPriority = this.mapToPrismaPriority(filters?.priority);
    const search = filters?.search?.trim();

    const tasks = await this.prisma.task.findMany({
      where: {
        project: { ownerId: userId },
        projectId: filters?.projectId || undefined,
        status: prismaStatus,
        priority: prismaPriority,
        OR: search
          ? [
              { title: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              { assignee: { contains: search, mode: 'insensitive' } },
            ]
          : undefined,
      },
      include: {
        project: { select: { id: true, name: true } },
      },
      orderBy: [{ position: 'asc' }, { createdAt: 'desc' }],
    });

    return tasks.map((t) => this.formatTask(t));
  }

  async create(
    userId: string,
    projectId: string,
    dto: CreateTaskDto,
    actor?: string,
  ): Promise<TaskItem> {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, ownerId: userId },
    });
    if (!project) {
      throw new NotFoundException(
        `Project dengan ID ${projectId} tidak ditemukan.`,
      );
    }

    const created = await this.prisma.task.create({
      data: {
        projectId,
        title: dto.title.trim(),
        description: dto.description?.trim() ?? '',
        status: this.mapToPrismaStatus(dto.status) ?? PrismaTaskStatus.TODO,
        priority:
          this.mapToPrismaPriority(dto.priority) ?? PrismaTaskPriority.MEDIUM,
        assignee: dto.assignee?.trim() ?? '',
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        position: dto.position ?? 0,
      },
      include: {
        project: { select: { id: true, name: true } },
      },
    });

    await this.activities.record({
      ownerId: userId,
      projectId,
      actor,
      action: 'task.created',
      target: created.title,
      detail: `Ditambahkan ke proyek ${project.name}`,
    });

    return this.formatTask(created);
  }

  async bulkCreate(
    userId: string,
    projectId: string,
    tasksDto: CreateTaskDto[],
    actor?: string,
  ): Promise<TaskItem[]> {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, ownerId: userId },
    });
    if (!project) {
      throw new NotFoundException(
        `Project dengan ID ${projectId} tidak ditemukan.`,
      );
    }

    const created = await this.prisma.$transaction(
      tasksDto.map((dto, index) =>
        this.prisma.task.create({
          data: {
            projectId,
            title: dto.title.trim(),
            description: dto.description?.trim() ?? '',
            status:
              this.mapToPrismaStatus(dto.status) ?? PrismaTaskStatus.TODO,
            priority:
              this.mapToPrismaPriority(dto.priority) ??
              PrismaTaskPriority.MEDIUM,
            assignee: dto.assignee?.trim() ?? '',
            dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
            position: dto.position ?? index,
          },
          include: {
            project: { select: { id: true, name: true } },
          },
        }),
      ),
    );

    await this.activities.record({
      ownerId: userId,
      projectId,
      actor,
      action: 'task.bulk_created',
      target: `${created.length} tugas AI`,
      detail: `Ditambahkan dari draf AI ke proyek ${project.name}`,
    });

    return created.map((t) => this.formatTask(t));
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTaskDto,
    actor?: string,
  ): Promise<TaskItem> {
    const existing = await this.prisma.task.findFirst({
      where: { id, project: { ownerId: userId } },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Task dengan ID ${id} tidak ditemukan.`);
    }

    const nextStatus = this.mapToPrismaStatus(dto.status);
    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : undefined,
        description:
          dto.description !== undefined ? dto.description.trim() : undefined,
        status: nextStatus,
        priority: this.mapToPrismaPriority(dto.priority),
        assignee:
          dto.assignee !== undefined ? dto.assignee.trim() : undefined,
        dueDate:
          dto.dueDate !== undefined
            ? dto.dueDate
              ? new Date(dto.dueDate)
              : null
            : undefined,
        position: dto.position,
      },
      include: { project: { select: { id: true, name: true } } },
    });

    const statusChanged = nextStatus && nextStatus !== existing.status;
    await this.activities.record({
      ownerId: userId,
      projectId: existing.projectId,
      actor,
      action: statusChanged ? 'task.moved' : 'task.updated',
      target: updated.title,
      detail: statusChanged
        ? `${this.mapToDomainStatus(existing.status)} → ${this.mapToDomainStatus(updated.status)}`
        : `Diperbarui pada proyek ${existing.project?.name ?? ''}`,
    });

    return this.formatTask(updated);
  }

  async remove(
    userId: string,
    id: string,
    actor?: string,
  ): Promise<TaskItem> {
    const existing = await this.prisma.task.findFirst({
      where: { id, project: { ownerId: userId } },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Task dengan ID ${id} tidak ditemukan.`);
    }

    const deleted = await this.prisma.task.delete({
      where: { id },
      include: { project: { select: { id: true, name: true } } },
    });

    await this.activities.record({
      ownerId: userId,
      projectId: existing.projectId,
      actor,
      action: 'task.deleted',
      target: existing.title,
      detail: `Dihapus dari proyek ${existing.project?.name ?? ''}`,
    });

    return this.formatTask(deleted);
  }
}
