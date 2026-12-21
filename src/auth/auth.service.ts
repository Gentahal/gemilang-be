import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { User as PrismaUser, UserRole as PrismaUserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DomainUserRole,
  LoginDto,
  RegisterDto,
  UpdateProfileDto,
} from './dto/auth.dto.js';
import { hashPassword, signJwt, verifyPassword } from './jwt.util.js';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: DomainUserRole;
  title: string;
  createdAt: Date;
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  private mapToPrismaRole(role?: DomainUserRole): PrismaUserRole {
    switch (role) {
      case DomainUserRole.ADMIN:
        return PrismaUserRole.ADMIN;
      case DomainUserRole.MEMBER:
        return PrismaUserRole.MEMBER;
      case DomainUserRole.PROJECT_MANAGER:
      default:
        return PrismaUserRole.PROJECT_MANAGER;
    }
  }

  private mapToDomainRole(role: PrismaUserRole): DomainUserRole {
    switch (role) {
      case PrismaUserRole.ADMIN:
        return DomainUserRole.ADMIN;
      case PrismaUserRole.MEMBER:
        return DomainUserRole.MEMBER;
      case PrismaUserRole.PROJECT_MANAGER:
      default:
        return DomainUserRole.PROJECT_MANAGER;
    }
  }

  private toSafeUser(user: PrismaUser): SafeUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: this.mapToDomainRole(user.role),
      title: user.title,
      createdAt: user.createdAt,
    };
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email sudah terdaftar. Silakan masuk.');
    }

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash: hashPassword(dto.password),
        role: this.mapToPrismaRole(dto.role),
        title: dto.title?.trim() ?? '',
      },
    });

    const safeUser = this.toSafeUser(user);
    const accessToken = signJwt({
      sub: safeUser.id,
      email: safeUser.email,
      name: safeUser.name,
      role: safeUser.role,
    });

    return { accessToken, user: safeUser };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Email atau password tidak sesuai.');
    }

    const safeUser = this.toSafeUser(user);
    const accessToken = signJwt({
      sub: safeUser.id,
      email: safeUser.email,
      name: safeUser.name,
      role: safeUser.role,
    });

    return { accessToken, user: safeUser };
  }

  async getMe(userId: string): Promise<SafeUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }
    return this.toSafeUser(user);
  }

  async updateMe(userId: string, dto: UpdateProfileDto): Promise<SafeUser> {
    await this.getMe(userId);
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        name: dto.name?.trim(),
        title: dto.title !== undefined ? dto.title.trim() : undefined,
        role: dto.role ? this.mapToPrismaRole(dto.role) : undefined,
      },
    });
    return this.toSafeUser(updated);
  }

  async listUsers(): Promise<SafeUser[]> {
    const users = await this.prisma.user.findMany({
      orderBy: { name: 'asc' },
      take: 50,
    });
    return users.map((u) => this.toSafeUser(u));
  }
}
