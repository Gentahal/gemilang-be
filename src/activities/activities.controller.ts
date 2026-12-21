import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ActivitiesService } from './activities.service.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';

@Controller('activities')
@UseGuards(JwtAuthGuard)
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  findRecent(
    @Req() req: AuthenticatedRequest,
    @Query('limit') limit?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.activitiesService.findRecent(
      req.user!.sub,
      limit ? Number(limit) : 25,
      projectId,
    );
  }
}
