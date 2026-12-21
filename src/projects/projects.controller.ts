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
import { ProjectsService } from './projects.service.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectStatus } from './entities/project.entity.js';
import { OptionalJwtAuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/auth.guard.js';

@Controller('projects')
@UseGuards(OptionalJwtAuthGuard)
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  create(
    @Body() createProjectDto: CreateProjectDto,
    @Req() req?: AuthenticatedRequest,
  ) {
    return this.projectsService.create(createProjectDto, req?.user?.name);
  }

  @Get()
  findAll(
    @Query('status') status?: ProjectStatus,
    @Query('search') search?: string,
    @Query('sort') sort?: string,
  ) {
    return this.projectsService.findAll(status, search, sort);
  }

  @Get('stats')
  getStats() {
    return this.projectsService.getStats();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.projectsService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateProjectDto: UpdateProjectDto,
    @Req() req?: AuthenticatedRequest,
  ) {
    return this.projectsService.update(id, updateProjectDto, req?.user?.name);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req?: AuthenticatedRequest) {
    return this.projectsService.remove(id, req?.user?.name);
  }
}
