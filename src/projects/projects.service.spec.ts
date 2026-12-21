import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ProjectStatus as PrismaProjectStatus,
  TaskStatus as PrismaTaskStatus,
} from '@prisma/client';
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

  it('creates a project scoped to the authenticated userId', async () => {
    prismaMock.project.findFirst.mockResolvedValue(null);
    prismaMock.project.create.mockResolvedValue({
      id: 'proj-1',
      name: 'Portal Akademik',
      description: 'Revamp portal',
      status: PrismaProjectStatus.IN_PROGRESS,
      deadline: null,
      ownerId: 'user-a',
      ownerName: 'Genta',
      createdAt: new Date(),
      updatedAt: new Date(),
      tasks: [],
    });

    const result = await service.create(
      'user-a',
      {
        name: 'Portal Akademik',
        description: 'Revamp portal',
        status: ProjectStatus.IN_PROGRESS,
        ownerName: 'Genta',
      },
      'Genta',
    );

    expect(result.name).toBe('Portal Akademik');
    expect(result.ownerId).toBe('user-a');
    expect(result.ownerName).toBe('Genta');
    expect(result.progress).toBe(0);
    expect(prismaMock.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ ownerId: 'user-a', ownerName: 'Genta' }),
      }),
    );
  });

  it('throws ConflictException when the same user already has a project with that name', async () => {
    prismaMock.project.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(
      service.create('user-a', { name: 'Duplikat' }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when project is missing or belongs to another user', async () => {
    prismaMock.project.findFirst.mockResolvedValue(null);
    await expect(service.findOne('user-b', 'proj-of-user-a')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('scopes findAll and getStats strictly to the current user', async () => {
    prismaMock.project.findMany.mockResolvedValue([]);
    await service.findAll('user-a');
    expect(prismaMock.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ ownerId: 'user-a' }),
      }),
    );

    prismaMock.project.count.mockResolvedValue(2);
    prismaMock.project.groupBy.mockResolvedValue([
      { status: PrismaProjectStatus.IN_PROGRESS, _count: { _all: 2 } },
    ]);
    prismaMock.task.findMany.mockResolvedValue([
      { status: PrismaTaskStatus.DONE, dueDate: null, priority: 'HIGH' },
      { status: PrismaTaskStatus.IN_PROGRESS, dueDate: null, priority: 'MEDIUM' },
    ]);

    const stats = await service.getStats('user-a');
    expect(prismaMock.project.count).toHaveBeenCalledWith({
      where: { ownerId: 'user-a' },
    });
    expect(prismaMock.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { project: { ownerId: 'user-a' } },
      }),
    );
    expect(stats.totalProjects).toBe(2);
    expect(stats.tasks.completionRate).toBe(50);
  });
});
