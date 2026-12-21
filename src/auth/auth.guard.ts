import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { verifyJwt, JwtPayload } from './jwt.util.js';

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: JwtPayload;
}

function extractBearerToken(req: AuthenticatedRequest): string | null {
  const header = req.headers['authorization'];
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw || !raw.startsWith('Bearer ')) return null;
  return raw.slice(7).trim() || null;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractBearerToken(req);
    if (!token) {
      throw new UnauthorizedException(
        'Sesi autentikasi diperlukan. Silakan masuk terlebih dahulu.',
      );
    }
    const payload = verifyJwt(token);
    if (!payload) {
      throw new UnauthorizedException(
        'Token tidak valid atau telah kedaluwarsa. Silakan masuk kembali.',
      );
    }
    req.user = payload;
    return true;
  }
}

@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifyJwt(token);
      if (payload) {
        req.user = payload;
      }
    }
    return true;
  }
}
