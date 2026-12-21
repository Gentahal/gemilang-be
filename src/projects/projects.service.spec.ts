import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ProjectStatus as PrismaProjectStatus, TaskStatus as PrismaTaskStatus } from '@prisma/client';
import { ProjectsService } from './projects.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProjectStatus } from './entities/project.entity.js';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let prismaMock: {
    project: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      groupBy: ReturnType<typeof vi.fn>;
    };
    task: {
      findMany: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prismaMock = {
      project: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        count: vi.fn(),
        groupBy: vi.fn(),
      },
      task: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectsService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<ProjectsService>(ProjectsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates a project and computes initial progress', async () => {
    prismaMock.project.findUnique.mockResolvedValue(null);
    prismaMock.project.create.mockResolvedValue({
      id: 'proj-1',
      name: 'Portal Akademik',
      description: 'Revamp portal',
      status: PrismaProjectStatus.IN_PROGRESS,
      deadline: null,
      ownerId: 'Genta',
      createdAt: new Date(),
      updatedAt: new Date(),
      tasks: [],
    });

    const result = await service.create({
      name: 'Portal Akademik',
      description: 'Revamp portal',
      status: ProjectStatus.IN_PROGRESS,
      ownerId: 'Genta',
    });

    expect(result.name).toBe('Portal Akademik');
    expect(result.status).toBe(ProjectStatus.IN_PROGRESS);
    expect(result.progress).toBe(0);
    expect(result.taskCount).toBe(0);
  });

  it('throws ConflictException when project name already exists', async () => {
    prismaMock.project.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(service.create({ name: 'Duplikat' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('throws NotFoundException when project id is missing', async () => {
    prismaMock.project.findUnique.mockResolvedValue(null);
    await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
  });

  it('computes aggregated stats including task breakdown', async () => {
    prismaMock.project.count.mockResolvedValue(2);
    prismaMock.project.groupBy.mockResolvedValue([
      { status: PrismaProjectStatus.IN_PROGRESS, _count: { _all: 2 } },
    ]);
    prismaMock.task.findMany.mockResolvedValue([
      { status: PrismaTaskStatus.DONE, dueDate: null, priority: 'HIGH' },
      { status: PrismaTaskStatus.IN_PROGRESS, dueDate: null, priority: 'MEDIUM' },
    ]);

    const stats = await service.getStats();
    expect(stats.totalProjects).toBe(2);
    expect(stats.tasks.total).toBe(2);
    expect(stats.tasks.done).toBe(1);
    expect(stats.tasks.completionRate).toBe(50);
  });
});
