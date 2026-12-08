import mysql from 'mysql2/promise';
import { config } from './config.js';

export const pool = mysql.createPool({
  ...config.db,
  connectionLimit: 10,
  decimalNumbers: true,
  dateStrings: true,
});

/** Parameterised query: values are never concatenated into SQL. */
export const query = async (sql, params = []) => (await pool.execute(sql, params))[0];

/** Run work inside a transaction; commit on success, roll back on any error. */
export async function transaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
