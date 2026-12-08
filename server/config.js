import 'dotenv/config';

const env = process.env;
if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set in .env and be at least 32 characters');
}

export const config = {
  port: Number(env.PORT || 3000),
  production: env.NODE_ENV === 'production',
  jwtSecret: env.JWT_SECRET,
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'voyara',
  },
};
