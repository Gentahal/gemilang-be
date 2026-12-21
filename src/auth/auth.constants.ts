export const JWT_SECRET =
  process.env.JWT_SECRET ?? 'dev-secret-ganti-di-produksi';

export const JWT_EXPIRES_IN_SECONDS = 60 * 60 * 24 * 7; // 7 days
