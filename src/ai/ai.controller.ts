import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { GenerateTasksDto, ProjectSummaryDto } from './dto/ai.dto.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('generate-tasks')
  generateTasks(
    @Body() dto: GenerateTasksDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.aiService.generateTasks(dto, req.user!.sub);
  }

  @Post('project-summary')
  summarizeProject(
    @Body() dto: ProjectSummaryDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.aiService.summarizeProject(dto.projectId, req.user!.sub);
  }
}
