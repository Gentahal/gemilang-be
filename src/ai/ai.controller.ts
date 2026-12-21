import { Body, Controller, Post } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { GenerateTasksDto, ProjectSummaryDto } from './dto/ai.dto.js';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('generate-tasks')
  generateTasks(@Body() dto: GenerateTasksDto) {
    return this.aiService.generateTasks(dto);
  }

  @Post('project-summary')
  summarizeProject(@Body() dto: ProjectSummaryDto) {
    return this.aiService.summarizeProject(dto.projectId);
  }
}
