// Conexión a MySQL con un pool (reutiliza conexiones en vez de abrir una por consulta)
const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || 'localhost';
const esLocal = host === 'localhost' || host === '127.0.0.1';

const pool = mysql.createPool({
  host,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'obra_al_dia',
  dateStrings: true, // devuelve fechas como '2026-12-01' y no como objetos Date (evita líos de zona horaria)
  connectionLimit: 10,
  // MySQL 8 pide esto para conectarse sin TLS. Solo es seguro en tu propia compu,
  // por eso se activa únicamente con la base local.
  allowPublicKeyRetrieval: esLocal,
});

module.exports = pool;
