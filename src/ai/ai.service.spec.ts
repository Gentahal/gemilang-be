import { Test, TestingModule } from '@nestjs/testing';
import { AiService } from './ai.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('AiService', () => {
  let service: AiService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        {
          provide: PrismaService,
          useValue: {
            task: { findMany: vi.fn().mockResolvedValue([]) },
            project: { findUnique: vi.fn() },
          },
        },
      ],
    }).compile();

    service = module.get<AiService>(AiService);
  });

  it('generates structured draft tasks via smart-planner fallback when GROQ_API_KEY is unset', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    try {
      const result = await service.generateTasks({
        projectName: 'Portal Akademik',
        goal: 'Rilis MVP semester ganjil',
        count: 4,
      });
      expect(result.source).toBe('smart-planner');
      expect(result.tasks).toHaveLength(4);
      expect(result.tasks[0].title).toBeTruthy();
    } finally {
      if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    }
  });
});
