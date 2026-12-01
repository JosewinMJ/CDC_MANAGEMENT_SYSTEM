export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'cdc-dev-jwt-secret-change-in-production',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  portalDirectAccess: (process.env.PORTAL_DIRECT_ACCESS ?? 'true') !== 'false',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@127.0.0.1:5432/cdc_industrial?schema=public',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  supabaseBucket: process.env.SUPABASE_STORAGE_BUCKET || 'cdc-certificates',
  redisUrl: process.env.REDIS_URL || '',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  localStorageDir: process.env.LOCAL_STORAGE_DIR || '',
};
