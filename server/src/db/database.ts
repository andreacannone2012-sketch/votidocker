import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'data/voti.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

export function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS school_years (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0 CHECK(is_active IN (0,1)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS periods (
      id TEXT PRIMARY KEY, school_year_id TEXT NOT NULL REFERENCES school_years(id) ON DELETE CASCADE,
      name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#F36B5D', icon TEXT NOT NULL DEFAULT 'book-open', target_average REAL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS grades (
      id TEXT PRIMARY KEY, subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      school_year_id TEXT NOT NULL REFERENCES school_years(id) ON DELETE CASCADE,
      period_id TEXT REFERENCES periods(id) ON DELETE SET NULL, period_override INTEGER NOT NULL DEFAULT 0 CHECK(period_override IN (0,1)),
      numeric_value TEXT, original_display_value TEXT NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'Scritto',
      weight REAL NOT NULL DEFAULT 100 CHECK(weight > 0), description TEXT NOT NULL DEFAULT '', notes TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS user_profile (
      id INTEGER PRIMARY KEY CHECK(id = 1), name TEXT NOT NULL DEFAULT 'Studente', avatar TEXT NOT NULL DEFAULT 'sparkles',
      accent_color TEXT NOT NULL DEFAULT '#F36B5D'
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1), theme TEXT NOT NULL DEFAULT 'light', decimal_precision INTEGER NOT NULL DEFAULT 2,
      grade_conversion_rules TEXT NOT NULL DEFAULT '{"plus":0.25,"minus":-0.25,"half":0.5}',
      grade_types TEXT NOT NULL DEFAULT '["Scritto","Orale","Pratico","Progetto","Altro"]',
      default_grade_weight REAL NOT NULL DEFAULT 100, target_average REAL
    );
    CREATE INDEX IF NOT EXISTS idx_grades_date ON grades(date DESC);
    CREATE INDEX IF NOT EXISTS idx_grades_subject ON grades(subject_id);
    CREATE INDEX IF NOT EXISTS idx_grades_year ON grades(school_year_id);
    CREATE INDEX IF NOT EXISTS idx_grades_period ON grades(period_id);
    CREATE INDEX IF NOT EXISTS idx_periods_dates ON periods(school_year_id, start_date, end_date);
  `);
  const active = db.prepare('SELECT id FROM school_years WHERE is_active = 1').get();
  if (!active) {
    const now = new Date();
    const startYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    const endYear = startYear + 1;
    const id = `year-${startYear}-${endYear}`;
    db.prepare('INSERT OR IGNORE INTO school_years (id,name,start_date,end_date,is_active) VALUES (?,?,?,?,1)')
      .run(id, `${startYear}/${endYear}`, `${startYear}-09-01`, `${endYear}-08-31`);
  }
  const subjectColumns = db.prepare('PRAGMA table_info(subjects)').all() as any[];
  if (!subjectColumns.some(column => column.name === 'target_average')) db.exec('ALTER TABLE subjects ADD COLUMN target_average REAL');
  const gradeColumns = db.prepare('PRAGMA table_info(grades)').all() as any[];
  if (!gradeColumns.some(column => column.name === 'period_override')) db.exec('ALTER TABLE grades ADD COLUMN period_override INTEGER NOT NULL DEFAULT 0 CHECK(period_override IN (0,1))');
  db.prepare("INSERT OR IGNORE INTO user_profile (id,name,avatar,accent_color) VALUES (1,'Studente','sparkles','#F36B5D')").run();
  db.prepare("INSERT OR IGNORE INTO app_settings (id) VALUES (1)").run();
}
