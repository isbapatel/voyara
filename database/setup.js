import 'dotenv/config';
import fs from 'node:fs/promises';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { destinations } from './seed-data.js';
import { slugify } from '../server/utils.js';

const {
  DB_HOST = '127.0.0.1', DB_PORT = 3306, DB_USER = 'root', DB_PASSWORD = '',
  DB_NAME = 'voyara', ADMIN_EMAIL, ADMIN_PASSWORD,
} = process.env;

if (!/^\w+$/.test(DB_NAME)) throw new Error('DB_NAME may only contain letters, digits and _');
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');

const db = await mysql.createConnection({
  host: DB_HOST, port: Number(DB_PORT), user: DB_USER, password: DB_PASSWORD, multipleStatements: true,
});

if (process.argv.includes('--reset')) await db.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\``);
await db.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4`);
await db.query(`USE \`${DB_NAME}\``);
await db.query(await fs.readFile(new URL('./schema.sql', import.meta.url), 'utf8'));

for (const d of destinations) {
  await db.execute(
    `INSERT IGNORE INTO destinations
     (slug,name,country,category,description,price,duration_days,seats,latitude,longitude,wiki_title)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [slugify(d.name), d.name, d.country, d.category, d.description, d.price,
      d.days, d.seats, d.lat, d.lon, d.wiki],
  );
}

await db.execute(
  `INSERT IGNORE INTO users (name,email,password_hash,role) VALUES ('Admin',?,?,'admin')`,
  [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 12)],
);

console.log(`Database "${DB_NAME}" is ready: ${destinations.length} destinations, admin ${ADMIN_EMAIL}`);
await db.end();
