import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import { JSONFilePreset } from 'lowdb/node';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '../data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const DEFAULT_DATA = {
  sessions: [],
  progress: {},
};

let dbInstance = null;

/**
 * Returns the singleton lowdb instance, creating data directory and file if needed.
 */
export async function getDb() {
  if (dbInstance) return dbInstance;
  await fs.mkdir(DATA_DIR, { recursive: true });
  dbInstance = await JSONFilePreset(DB_PATH, DEFAULT_DATA);
  dbInstance.data ||= { ...DEFAULT_DATA };
  dbInstance.data.sessions ||= [];
  dbInstance.data.progress ||= {};
  await dbInstance.write();
  return dbInstance;
}
