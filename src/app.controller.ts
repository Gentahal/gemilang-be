import { Controller, Get, Optional } from '@nestjs/common';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  async getHealth() {
    let database: 'connected' | 'disconnected' = 'disconnected';
    if (this.prisma) {
      try {
        await this.prisma.$queryRaw`SELECT 1`;
        database = 'connected';
      } catch {
        database = 'disconnected';
      }
    }

    const hasGroq = Boolean(
      process.env.GROQ_API_KEY &&
        process.env.GROQ_API_KEY.trim() !== '' &&
        process.env.GROQ_API_KEY !== 'isi-dengan-api-key-anda',
    );

    return {
      status: database === 'connected' ? 'ok' : 'degraded',
      service: 'gemilang-be',
      database,
      aiProvider: hasGroq ? 'groq' : 'smart-planner',
      environment: process.env.NODE_ENV || 'development',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}
