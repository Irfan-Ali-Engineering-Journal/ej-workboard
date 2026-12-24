export interface ValidatedEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL: string;
  JWT_REFRESH_SECRET: string;
  JWT_REFRESH_TTL: string;
  INVITATION_TTL_HOURS: number;
  FRONTEND_URL: string;
}

export function validateEnv(config: Record<string, unknown>): ValidatedEnv {
  const requiredStrings = [
    'DATABASE_URL',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
  ] as const;

  for (const key of requiredStrings) {
    const val = config[key];
    if (typeof val !== 'string' || val.trim().length === 0) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  const accessSecret = String(config.JWT_ACCESS_SECRET);
  const refreshSecret = String(config.JWT_REFRESH_SECRET);
  if (accessSecret.length < 32 || refreshSecret.length < 32) {
    throw new Error(
      'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must each be at least 32 characters',
    );
  }

  const rawNodeEnv = String(config.NODE_ENV ?? 'development');
  if (!['development', 'test', 'production'].includes(rawNodeEnv)) {
    throw new Error(`Invalid NODE_ENV: ${rawNodeEnv}`);
  }

  const port = Number(config.PORT ?? 4000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT: ${String(config.PORT)}`);
  }

  const invitationTtlHours = Number(config.INVITATION_TTL_HOURS ?? 72);
  if (!Number.isFinite(invitationTtlHours) || invitationTtlHours <= 0) {
    throw new Error(
      `Invalid INVITATION_TTL_HOURS: ${String(config.INVITATION_TTL_HOURS)}`,
    );
  }

  return {
    NODE_ENV: rawNodeEnv as ValidatedEnv['NODE_ENV'],
    PORT: port,
    DATABASE_URL: String(config.DATABASE_URL),
    JWT_ACCESS_SECRET: accessSecret,
    JWT_ACCESS_TTL: String(config.JWT_ACCESS_TTL ?? '15m'),
    JWT_REFRESH_SECRET: refreshSecret,
    JWT_REFRESH_TTL: String(config.JWT_REFRESH_TTL ?? '7d'),
    INVITATION_TTL_HOURS: invitationTtlHours,
    FRONTEND_URL: String(config.FRONTEND_URL ?? 'http://localhost:3000'),
  };
}
