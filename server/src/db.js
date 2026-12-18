import mysql from 'mysql2/promise';
import { config } from './config.js';

// Every date is handled in UTC and returned as a plain string, so
// "today" means the same day here as it does in the stored rows.
export const pool = mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.name,
    waitForConnections: true,
    connectionLimit: 10,
    timezone: 'Z',
    dateStrings: true,
    decimalNumbers: true,
    charset: 'utf8mb4',
});

export async function query(sql, params = []) {
    const [rows] = await pool.query(sql, params);
    return rows;
}

export async function one(sql, params = []) {
    const rows = await query(sql, params);
    return rows[0] ?? null;
}

export async function value(sql, params = []) {
    const row = await one(sql, params);
    return row ? Object.values(row)[0] : null;
}

export async function insert(table, data) {
    const cols = Object.keys(data);
    const [res] = await pool.query(
        `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
        cols.map((c) => data[c]),
    );
    return res.insertId;
}

export async function update(table, data, whereSql, whereParams = []) {
    const cols = Object.keys(data);
    if (!cols.length) return 0;
    const [res] = await pool.query(
        `UPDATE \`${table}\` SET ${cols.map((c) => `\`${c}\` = ?`).join(', ')} WHERE ${whereSql}`,
        [...cols.map((c) => data[c]), ...whereParams],
    );
    return res.affectedRows;
}
