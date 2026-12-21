import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class GenerateTasksDto {
  @IsString()
  @IsOptional()
  projectId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Nama proyek wajib diisi.' })
  projectName: string;

  @IsString()
  @IsOptional()
  projectDescription?: string;

  @IsString()
  @IsOptional()
  goal?: string;

  @IsInt()
  @Min(2)
  @Max(8)
  @IsOptional()
  count?: number;
}

export class ProjectSummaryDto {
  @IsString()
  @IsNotEmpty({ message: 'projectId wajib diisi.' })
  projectId: string;
}
