import { Controller, Get, Query } from '@nestjs/common';
import { ActivitiesService } from './activities.service.js';

@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  findRecent(
    @Query('limit') limit?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.activitiesService.findRecent(
      limit ? Number(limit) : 25,
      projectId,
    );
  }
}
