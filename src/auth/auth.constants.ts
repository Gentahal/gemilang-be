export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'JWT_SECRET environment variable wajib diatur di lingkungan production.',
    );
  }
  return 'dev-local-only-jwt-secret';
}

export const JWT_EXPIRES_IN_SECONDS = 60 * 60 * 24 * 7; // 7 days
