import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export enum DomainUserRole {
  ADMIN = 'Admin',
  PROJECT_MANAGER = 'Project Manager',
  MEMBER = 'Member',
}

export class RegisterDto {
  @IsString()
  @IsNotEmpty({ message: 'Nama lengkap wajib diisi.' })
  @MinLength(2, { message: 'Nama minimal 2 karakter.' })
  name: string;

  @IsEmail({}, { message: 'Format email tidak valid.' })
  email: string;

  @IsString()
  @MinLength(6, { message: 'Password minimal 6 karakter.' })
  password: string;

  @IsEnum(DomainUserRole)
  @IsOptional()
  role?: DomainUserRole;

  @IsString()
  @IsOptional()
  title?: string;
}

export class LoginDto {
  @IsEmail({}, { message: 'Format email tidak valid.' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Password wajib diisi.' })
  password: string;
}

export class UpdateProfileDto {
  @IsString()
  @MinLength(2)
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  title?: string;

  @IsEnum(DomainUserRole)
  @IsOptional()
  role?: DomainUserRole;
}
