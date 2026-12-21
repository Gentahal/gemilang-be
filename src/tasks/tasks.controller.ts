import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { TasksService } from './tasks.service.js';
import {
  BulkCreateTasksDto,
  CreateTaskDto,
  UpdateTaskDto,
} from './dto/task.dto.js';
import { OptionalJwtAuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';

@Controller()
@UseGuards(OptionalJwtAuthGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get('tasks')
  findAll(
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('search') search?: string,
  ) {
    return this.tasksService.findAll({ projectId, status, priority, search });
  }

  @Get('projects/:projectId/tasks')
  findByProject(
    @Param('projectId') projectId: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('search') search?: string,
  ) {
    return this.tasksService.findAll({ projectId, status, priority, search });
  }

  @Post('projects/:projectId/tasks')
  create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateTaskDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tasksService.create(projectId, dto, req.user?.name);
  }

  @Post('projects/:projectId/tasks/bulk')
  bulkCreate(
    @Param('projectId') projectId: string,
    @Body() dto: BulkCreateTasksDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tasksService.bulkCreate(projectId, dto.tasks, req.user?.name);
  }

  @Patch('tasks/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tasksService.update(id, dto, req.user?.name);
  }

  @Delete('tasks/:id')
  remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.tasksService.remove(id, req.user?.name);
  }
}
