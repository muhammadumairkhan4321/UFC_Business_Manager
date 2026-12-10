import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  closeDatabase,
  DEFAULT_BACKUP_DIR,
  getDb,
  getDbPath,
  initDatabase,
} from '../db/database.js';

export function createBackup(label = 'manual') {
  const db = getDb();
  const dbPath = getDbPath();
  if (!dbPath || dbPath === ':memory:') {
    throw new Error('Cannot backup in-memory database');
  }

  fs.mkdirSync(DEFAULT_BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeLabel = String(label || 'manual').replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `ufc-backup-${stamp}-${safeLabel}.sqlite`;
  const targetPath = path.join(DEFAULT_BACKUP_DIR, filename);

  db.exec(`VACUUM INTO '${targetPath.replace(/'/g, "''")}'`);
  const stat = fs.statSync(targetPath);

  return {
    filename,
    path: targetPath,
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

export function listBackups() {
  fs.mkdirSync(DEFAULT_BACKUP_DIR, { recursive: true });
  return fs
    .readdirSync(DEFAULT_BACKUP_DIR)
    .filter((f) => f.endsWith('.sqlite') || f.endsWith('.db'))
    .map((filename) => {
      const full = path.join(DEFAULT_BACKUP_DIR, filename);
      const stat = fs.statSync(full);
      return {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getBackupFilePath(filename) {
  const safeName = path.basename(filename);
  const full = path.join(DEFAULT_BACKUP_DIR, safeName);
  if (!fs.existsSync(full)) {
    throw new Error('Backup file not found');
  }
  return full;
}

export function validateBackupFile(filePath) {
  const testDb = new DatabaseSync(filePath, { readOnly: true });
  try {
    const check = testDb.prepare('PRAGMA integrity_check').get();
    if (check?.integrity_check !== 'ok') {
      throw new Error('Backup SQLite integrity check failed');
    }
    const tables = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r) => r.name);
    for (const req of ['users', 'products', 'invoices', 'ledger_entries']) {
      if (!tables.includes(req)) {
        throw new Error(`Invalid UFC backup: missing required table "${req}"`);
      }
    }
  } finally {
    testDb.close();
  }
}

export function restoreFromBackupFile(sourceFilePath) {
  const activePath = getDbPath();
  if (!activePath || activePath === ':memory:') {
    throw new Error('Cannot restore into in-memory database');
  }

  validateBackupFile(sourceFilePath);
  // Create safety backup of current state before overwriting
  const safety = createBackup('pre-restore-safety');

  closeDatabase();
  for (const suffix of ['', '-wal', '-shm']) {
    const sidecar = `${activePath}${suffix}`;
    if (suffix && fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }
  fs.copyFileSync(sourceFilePath, activePath);
  initDatabase(activePath);

  return {
    restored: true,
    safetyBackup: safety.filename,
  };
}
