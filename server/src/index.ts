import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { nanoid } from 'nanoid';
import { db, migrate } from './db/database.js';
import { APP_CONFIG } from '../../shared/config.js';
import { getActiveYear, saveGrade, getGrade, autoPeriod } from './services/grade-service.js';
import { calculateAverage, calculateRequiredGrade, parseGradeValue, DEFAULT_CONVERSION_RULES } from '../../shared/calculator.js';

migrate();
const app = express();
const PORT = Number(process.env.PORT || 3000);
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

const sendError = (res: express.Response, error: unknown, status = 400) => res.status(status).json({ error: error instanceof Error ? error.message : 'Errore imprevisto.' });
const rows = (sql: string, ...args: any[]) => db.prepare(sql).all(...args) as any[];
const one = (sql: string, ...args: any[]) => db.prepare(sql).get(...args) as any;
const validISODate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const refreshAutoPeriodAssignments = (yearId: string) => {
  const grades = rows('SELECT id,date FROM grades WHERE school_year_id=? AND period_override=0', yearId);
  const update = db.prepare('UPDATE grades SET period_id=?,updated_at=? WHERE id=? AND period_override=0');
  const now = new Date().toISOString();
  const tx = db.transaction(() => { for (const grade of grades) update.run(autoPeriod(yearId, grade.date), now, grade.id); });
  tx();
};

app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: APP_CONFIG.slug, database: 'connected', timestamp: new Date().toISOString() }));
app.get('/api/years', (_req, res) => res.json(rows('SELECT * FROM school_years ORDER BY start_date DESC')));
app.post('/api/years', (req, res) => {
  try {
    const { name, start_date, end_date, is_active = false } = req.body;
    if (!name?.trim() || !validISODate(start_date) || !validISODate(end_date) || start_date > end_date) return sendError(res, new Error('Compila nome e date valide.'));
    const id = nanoid(12);
    const tx = db.transaction(() => {
      if (is_active) db.prepare('UPDATE school_years SET is_active=0').run();
      db.prepare('INSERT INTO school_years (id,name,start_date,end_date,is_active) VALUES (?,?,?,?,?)').run(id, name, start_date, end_date, is_active ? 1 : 0);
      if (is_active || !getActiveYear()) db.prepare('UPDATE school_years SET is_active=CASE WHEN id=? THEN 1 ELSE 0 END').run(id);
    }); tx();
    res.status(201).json(one('SELECT * FROM school_years WHERE id=?', id));
  } catch (e) { sendError(res, e); }
});
app.put('/api/years/:id', (req, res) => {
  try {
    const { name, start_date, end_date } = req.body;
    if (!name?.trim() || !validISODate(start_date) || !validISODate(end_date) || start_date > end_date) throw new Error('Dati dell’anno scolastico non validi.');
    const result = db.prepare('UPDATE school_years SET name=?,start_date=?,end_date=? WHERE id=?').run(name.trim(), start_date, end_date, req.params.id);
    if (!result.changes) return sendError(res, new Error('Anno scolastico non trovato.'), 404);
    res.json(one('SELECT * FROM school_years WHERE id=?', req.params.id));
  } catch (e) { sendError(res, e); }
});
app.put('/api/years/:id/activate', (req, res) => {
  const exists = one('SELECT id FROM school_years WHERE id=?', req.params.id);
  if (!exists) return sendError(res, new Error('Anno non trovato.'), 404);
  db.transaction(() => { db.prepare('UPDATE school_years SET is_active=0').run(); db.prepare('UPDATE school_years SET is_active=1 WHERE id=?').run(req.params.id); })();
  res.json(one('SELECT * FROM school_years WHERE id=?', req.params.id));
});
app.delete('/api/years/:id', (req, res) => {
  try {
    const year = one('SELECT * FROM school_years WHERE id=?', req.params.id);
    if (!year) return res.status(404).json({ error: 'Anno non trovato.' });
    if (year.is_active) return sendError(res, new Error('Non puoi eliminare l’anno attivo. Attivane prima un altro.'));
    db.prepare('DELETE FROM school_years WHERE id=?').run(req.params.id); res.json({ success: true });
  } catch (e) { sendError(res, e); }
});

app.get('/api/periods', (req, res) => {
  const yearId = String(req.query.yearId || getActiveYear()?.id || '');
  res.json(rows('SELECT * FROM periods WHERE school_year_id=? ORDER BY start_date', yearId));
});
app.post('/api/periods', (req, res) => {
  try {
    const { school_year_id, name, start_date, end_date } = req.body;
    if (!school_year_id || !name?.trim() || !validISODate(start_date) || !validISODate(end_date) || start_date > end_date) throw new Error('Compila tutti i campi del periodo con date valide.');
    if (!one('SELECT id FROM school_years WHERE id=?', school_year_id)) throw new Error('Anno scolastico non trovato.');
    if (one('SELECT id FROM periods WHERE school_year_id=? AND NOT(end_date < ? OR start_date > ?)', school_year_id, start_date, end_date)) throw new Error('Questo periodo si sovrappone a un periodo già esistente.');
    const id = nanoid(12);
    db.prepare('INSERT INTO periods (id,school_year_id,name,start_date,end_date) VALUES (?,?,?,?,?)').run(id, school_year_id, name.trim(), start_date, end_date);
    refreshAutoPeriodAssignments(school_year_id);
    res.status(201).json(one('SELECT * FROM periods WHERE id=?', id));
  } catch (e) { sendError(res, e); }
});
app.put('/api/periods/:id', (req, res) => {
  try {
    const { name, start_date, end_date } = req.body;
    if (!name?.trim() || !validISODate(start_date) || !validISODate(end_date) || start_date > end_date) throw new Error('Dati del periodo non validi.');
    const existing = one('SELECT school_year_id FROM periods WHERE id=?', req.params.id);
    if (!existing) return sendError(res, new Error('Periodo non trovato.'), 404);
    if (one('SELECT id FROM periods WHERE school_year_id=? AND id<>? AND NOT(end_date < ? OR start_date > ?)', existing.school_year_id, req.params.id, start_date, end_date)) throw new Error('Questo periodo si sovrappone a un periodo già esistente.');
    const result = db.prepare('UPDATE periods SET name=?,start_date=?,end_date=? WHERE id=?').run(name.trim(), start_date, end_date, req.params.id);
    if (!result.changes) return sendError(res, new Error('Periodo non trovato.'), 404);
    refreshAutoPeriodAssignments(existing.school_year_id);
    res.json(one('SELECT * FROM periods WHERE id=?', req.params.id));
  } catch (e) { sendError(res, e); }
});
app.delete('/api/periods/:id', (req, res) => {
  const period = one('SELECT school_year_id FROM periods WHERE id=?', req.params.id);
  if (!period) return sendError(res, new Error('Periodo non trovato.'), 404);
  const tx = db.transaction(() => {
    db.prepare('UPDATE grades SET period_override=0 WHERE period_id=?').run(req.params.id);
    db.prepare('DELETE FROM periods WHERE id=?').run(req.params.id);
    refreshAutoPeriodAssignments(period.school_year_id);
  });
  tx(); res.json({ success: true });
});

app.get('/api/subjects', (_req, res) => {
  const active = getActiveYear();
  const subjects = rows(`SELECT s.*,COUNT(g.id) AS grade_count,AVG(CASE WHEN g.numeric_value IS NOT NULL THEN CAST(g.numeric_value AS REAL) END) AS average
    FROM subjects s LEFT JOIN grades g ON g.subject_id=s.id AND g.school_year_id=? GROUP BY s.id ORDER BY s.name COLLATE NOCASE`, active?.id || '');
  res.json(subjects);
});
app.post('/api/subjects', (req, res) => {
  try {
    const { name, color = '#F36B5D', icon = 'book-open', target_average = null } = req.body;
    if (!name?.trim()) throw new Error('Inserisci il nome della materia.');
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error('Scegli un colore valido.');
    const id = nanoid(12); if (target_average !== null && target_average !== '' && (!Number.isFinite(Number(target_average)) || Number(target_average) < 1 || Number(target_average) > 10)) throw new Error('La media obiettivo deve essere tra 1 e 10.');
    db.prepare('INSERT INTO subjects (id,name,color,icon,target_average) VALUES (?,?,?,?,?)').run(id, name.trim(), color, icon, target_average === null || target_average === '' ? null : Number(target_average));
    res.status(201).json(one('SELECT * FROM subjects WHERE id=?', id));
  } catch (e) { sendError(res, e); }
});
app.put('/api/subjects/:id', (req, res) => {
  try {
    const { name, color, icon, target_average = null } = req.body;
    if (!name?.trim()) throw new Error('Il nome della materia è obbligatorio.');
    if (!/^#[0-9a-fA-F]{6}$/.test(color || '')) throw new Error('Scegli un colore valido.');
    if (target_average !== null && target_average !== '' && (!Number.isFinite(Number(target_average)) || Number(target_average) < 1 || Number(target_average) > 10)) throw new Error('La media obiettivo deve essere tra 1 e 10.');
    const result = db.prepare('UPDATE subjects SET name=?,color=?,icon=?,target_average=? WHERE id=?').run(name.trim(), color, icon, target_average === null || target_average === '' ? null : Number(target_average), req.params.id);
    if (!result.changes) return sendError(res, new Error('Materia non trovata.'), 404);
    res.json(one('SELECT * FROM subjects WHERE id=?', req.params.id));
  } catch (e) { sendError(res, e); }
});
app.delete('/api/subjects/:id', (req, res) => {
  const count = one('SELECT COUNT(*) AS count FROM grades WHERE subject_id=?', req.params.id)?.count || 0;
  if (count && req.query.confirm !== 'true') return res.status(409).json({ error: `Questa materia contiene ${count} voti. Conferma l’eliminazione per cancellare anche lo storico.`, gradeCount: count });
  db.prepare('DELETE FROM subjects WHERE id=?').run(req.params.id); res.json({ success: true, deletedGrades: count });
});
app.post('/api/subjects/seed', (_req, res) => {
  const suggested = [
    ['Italiano','#F36B5D','book-open'],['Matematica','#8580D8','calculator'],['Inglese','#398DD7','languages'],['Storia','#F3B449','landmark'],['Geografia','#65C6A7','globe'],
    ['Scienze','#65C6A7','flask-conical'],['Fisica','#8580D8','atom'],['Chimica','#F4B0C0','test-tube'],['Arte','#F4B0C0','palette'],['Informatica','#398DD7','laptop']
  ];
  const insert = db.prepare('INSERT INTO subjects (id,name,color,icon) VALUES (?,?,?,?)');
  const tx = db.transaction(() => suggested.forEach(([name,color,icon]) => { if (!one('SELECT id FROM subjects WHERE lower(name)=lower(?)', name)) insert.run(nanoid(12), name, color, icon); }));
  tx(); res.json(rows('SELECT * FROM subjects ORDER BY name'));
});

app.get('/api/grades', (req, res) => {
  const filters: string[] = []; const params: any[] = [];
  if (req.query.yearId) { filters.push('g.school_year_id=?'); params.push(req.query.yearId); }
  else { filters.push('g.school_year_id=?'); params.push(getActiveYear()?.id || ''); }
  if (req.query.subjectId) { filters.push('g.subject_id=?'); params.push(req.query.subjectId); }
  if (req.query.periodId) { filters.push('g.period_id=?'); params.push(req.query.periodId); }
  if (req.query.type) { filters.push('g.type=?'); params.push(req.query.type); }
  if (req.query.from) { filters.push('g.date>=?'); params.push(req.query.from); }
  if (req.query.to) { filters.push('g.date<=?'); params.push(req.query.to); }
  const data = rows(`SELECT g.*,s.name AS subject_name,s.color AS subject_color,s.icon AS subject_icon FROM grades g JOIN subjects s ON s.id=g.subject_id WHERE ${filters.join(' AND ')} ORDER BY g.date DESC,g.created_at DESC`, ...params);
  res.json(data);
});
app.post('/api/grades', (req, res) => {
  try { const saved = saveGrade(req.body); res.status(201).json(saved); } catch (e) { sendError(res, e); }
});
app.put('/api/grades/:id', (req, res) => {
  try { if (!getGrade(req.params.id)) return sendError(res, new Error('Voto non trovato.'), 404); res.json(saveGrade(req.body, req.params.id)); } catch (e) { sendError(res, e); }
});
app.delete('/api/grades/:id', (req, res) => {
  const result = db.prepare('DELETE FROM grades WHERE id=?').run(req.params.id);
  if (!result.changes) return sendError(res, new Error('Voto non trovato.'), 404);
  res.json({ success: true });
});

app.get('/api/profile', (_req, res) => res.json({ profile: one('SELECT * FROM user_profile WHERE id=1'), settings: (() => { const s = one('SELECT * FROM app_settings WHERE id=1'); return { ...s, grade_conversion_rules: JSON.parse(s.grade_conversion_rules), grade_types: JSON.parse(s.grade_types) }; })() }));
app.put('/api/profile', (req, res) => {
  const { name, avatar, accent_color } = req.body;
  if (!name?.trim()) return sendError(res, new Error('Il nome non può essere vuoto.'));
  if (accent_color && !/^#[0-9a-fA-F]{6}$/.test(accent_color)) return sendError(res, new Error('Il colore del profilo non è valido.'));
  db.prepare('UPDATE user_profile SET name=?,avatar=?,accent_color=? WHERE id=1').run(name.trim(), avatar || 'sparkles', accent_color || '#F36B5D');
  res.json(one('SELECT * FROM user_profile WHERE id=1'));
});
app.put('/api/settings', (req, res) => {
  try {
    const current = one('SELECT * FROM app_settings WHERE id=1');
    const next = { ...current, ...req.body };
    if (!['light','dark','system'].includes(next.theme)) throw new Error('Tema non valido.');
    if (!Number.isInteger(Number(next.decimal_precision)) || Number(next.decimal_precision) < 0 || Number(next.decimal_precision) > 4) throw new Error('Precisione decimale non valida.');
    if (!Array.isArray(next.grade_types) || !next.grade_types.length) throw new Error('Inserisci almeno una tipologia di voto.');
    if (!next.grade_conversion_rules || typeof next.grade_conversion_rules !== 'object') throw new Error('Regole di conversione non valide.');
    for (const key of ['plus','minus','half']) if (!Number.isFinite(Number(next.grade_conversion_rules[key])) || Math.abs(Number(next.grade_conversion_rules[key])) > 1) throw new Error('Ogni regola di conversione deve essere compresa tra -1 e 1.');
    if (!Number.isFinite(Number(next.default_grade_weight)) || Number(next.default_grade_weight) <= 0 || Number(next.default_grade_weight) > 1000) throw new Error('Il peso predefinito deve essere compreso tra 1% e 1000%.');
    if (next.target_average !== null && next.target_average !== '' && (!Number.isFinite(Number(next.target_average)) || Number(next.target_average) < 1 || Number(next.target_average) > 10)) throw new Error('La media obiettivo deve essere tra 1 e 10.');
    db.prepare('UPDATE app_settings SET theme=?,decimal_precision=?,grade_conversion_rules=?,grade_types=?,default_grade_weight=?,target_average=? WHERE id=1')
      .run(next.theme, Number(next.decimal_precision), JSON.stringify(next.grade_conversion_rules), JSON.stringify(next.grade_types), Number(next.default_grade_weight), next.target_average === null || next.target_average === '' ? null : Number(next.target_average));
    const saved = one('SELECT * FROM app_settings WHERE id=1');
    res.json({ ...saved, grade_conversion_rules: JSON.parse(saved.grade_conversion_rules), grade_types: JSON.parse(saved.grade_types) });
  } catch (e) { sendError(res, e); }
});

app.get('/api/stats', (req, res) => {
  const yearId = String(req.query.yearId || getActiveYear()?.id || '');
  const grades = rows(`SELECT g.*,s.name AS subject_name,s.color AS subject_color FROM grades g JOIN subjects s ON s.id=g.subject_id WHERE g.school_year_id=? ORDER BY g.date`, yearId);
  const numeric = grades.filter(g => g.numeric_value !== null).map(g => ({ numericValue: g.numeric_value, weight: g.weight }));
  const average = calculateAverage(numeric);
  const subjectRows = rows(`SELECT s.id,s.name,s.color,s.icon,s.target_average,g.id AS grade_id,g.numeric_value,g.weight FROM subjects s LEFT JOIN grades g ON g.subject_id=s.id AND g.school_year_id=? ORDER BY s.name`, yearId);
  const grouped = new Map<string, any>();
  for (const g of subjectRows) {
    if (!grouped.has(g.id)) grouped.set(g.id, { id: g.id, name: g.name, color: g.color, icon: g.icon, target_average: g.target_average, grades: [], grade_count: 0 });
    if (g.grade_id) grouped.get(g.id).grade_count += 1;
    if (g.numeric_value !== null) grouped.get(g.id).grades.push({ numericValue: g.numeric_value, weight: g.weight });
  }
  const subjects = [...grouped.values()].map(s => ({ ...s, average: calculateAverage(s.grades)?.toNumber() ?? null, grade_count: s.grade_count })).map(({ grades: _grades, ...s }) => s);
  const typeGroups = new Map<string, any[]>();
  for (const g of grades) if (g.numeric_value !== null) typeGroups.set(g.type, [...(typeGroups.get(g.type) || []), { numericValue: g.numeric_value, weight: g.weight }]);
  const byType = [...typeGroups.entries()].map(([type, values]) => ({ type, average: calculateAverage(values)?.toNumber() ?? null, count: values.length }));
  const distribution = [{ name: 'Meno di 6', min: -Infinity, max: 6 }, { name: '6 – 6,99', min: 6, max: 7 }, { name: '7 – 7,99', min: 7, max: 8 }, { name: '8 – 8,99', min: 8, max: 9 }, { name: '9 – 10', min: 9, max: Infinity }]
    .map(b => ({ name: b.name, count: grades.filter(g => g.numeric_value !== null && Number(g.numeric_value) >= b.min && Number(g.numeric_value) < b.max).length }));
  const trend = grades.filter(g => g.numeric_value !== null).reduce((acc: any[], g) => {
    const key = g.date.slice(0,7); const previous = acc.find(x => x.month === key);
    if (previous) { previous.items.push({ numericValue: g.numeric_value, weight: g.weight }); previous.average = calculateAverage(previous.items)?.toNumber() ?? null; }
    else acc.push({ month: key, items: [{ numericValue: g.numeric_value, weight: g.weight }], average: Number(g.numeric_value) });
    return acc;
  }, []).map(({ items, ...x }) => x);
  res.json({ average: average?.toNumber() ?? null, grade_count: grades.length, numeric_grade_count: numeric.length, subject_count: subjects.length, subjects, byType, distribution, trend, recent: grades.slice(-8).reverse() });
});
app.post('/api/simulator', (req, res) => {
  try {
    const { subject_id, target, weight = 100, year_id = getActiveYear()?.id } = req.body;
    if (!subject_id || target === undefined || !Number.isFinite(Number(target)) || Number(target) < 1 || Number(target) > 10) throw new Error('Seleziona una materia e una media obiettivo tra 1 e 10.');
    if (!Number.isFinite(Number(weight)) || Number(weight) <= 0 || Number(weight) > 1000) throw new Error('Il peso del prossimo voto deve essere tra 1% e 1000%.');
    const grades = rows('SELECT numeric_value,weight FROM grades WHERE subject_id=? AND school_year_id=?', subject_id, year_id).map(g => ({ numericValue: g.numeric_value, weight: g.weight }));
    const result = calculateRequiredGrade(grades, target, weight);
    res.json({ required: result.required.toNumber(), reachable: result.reachable, current_average: result.currentAverage?.toNumber() ?? null });
  } catch (e) { sendError(res, e); }
});

app.get('/api/backup', (_req, res) => {
  const backup = {
    app: 'voti', schemaVersion: 1, exportedAt: new Date().toISOString(),
    data: {
      subjects: rows('SELECT * FROM subjects'), school_years: rows('SELECT * FROM school_years'), periods: rows('SELECT * FROM periods'),
      grades: rows('SELECT * FROM grades'), user_profile: rows('SELECT * FROM user_profile'), app_settings: rows('SELECT * FROM app_settings')
    }
  };
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Content-Disposition', `attachment; filename="voti-backup-${new Date().toISOString().slice(0,10)}.json"`); res.send(JSON.stringify(backup, null, 2));
});
app.post('/api/backup/restore', (req, res) => {
  try {
    const backup = req.body;
    if (backup?.app !== 'voti' || backup?.schemaVersion !== 1 || !backup?.data || !Array.isArray(backup.data.subjects) || !Array.isArray(backup.data.grades) || !Array.isArray(backup.data.school_years) || backup.data.school_years.length === 0) throw new Error('Il file non è un backup Votì valido o la versione non è supportata.');
    const d = backup.data;
    const tx = db.transaction(() => {
      db.exec('DELETE FROM grades; DELETE FROM periods; DELETE FROM subjects; DELETE FROM school_years; DELETE FROM user_profile; DELETE FROM app_settings;');
      const allowedTables = ['school_years', 'subjects', 'periods', 'grades', 'user_profile', 'app_settings'];
      const insertRows = (table: string, entries: any[]) => {
        if (!allowedTables.includes(table) || !Array.isArray(entries)) throw new Error(`Sezione ${table} non valida.`);
        const allowedColumns = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as any[]).map(column => column.name));
        for (const entry of entries) {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Record non valido nella sezione ${table}.`);
          const keys = Object.keys(entry);
          if (!keys.length || keys.some(k => !allowedColumns.has(k))) throw new Error(`Campi non riconosciuti nella sezione ${table}.`);
          const columns = keys.map(k => `"${k}"`).join(','); const placeholders = keys.map(() => '?').join(',');
          db.prepare(`INSERT INTO ${table} (${columns}) VALUES (${placeholders})`).run(...keys.map(k => entry[k]));
        }
      };
      insertRows('school_years', d.school_years); insertRows('subjects', d.subjects); insertRows('periods', d.periods || []); insertRows('grades', d.grades);
      if (Array.isArray(d.user_profile) && d.user_profile.length) insertRows('user_profile', d.user_profile);
      else db.prepare("INSERT INTO user_profile (id,name,avatar,accent_color) VALUES (1,'Studente','sparkles','#F36B5D')").run();
      if (Array.isArray(d.app_settings) && d.app_settings.length) insertRows('app_settings', d.app_settings);
      else db.prepare('INSERT INTO app_settings (id) VALUES (1)').run();
    });
    try { tx(); } finally { db.pragma('foreign_keys = ON'); }
    const foreignKeyErrors = db.pragma('foreign_key_check') as any[];
    if (foreignKeyErrors.length) throw new Error('Il backup contiene riferimenti non validi.');
    res.json({ success: true });
  } catch (e) { db.pragma('foreign_keys = ON'); sendError(res, e); }
});
app.get('/api/export.csv', (req, res) => {
  const yearId = String(req.query.yearId || getActiveYear()?.id || '');
  const data = rows('SELECT g.date,s.name AS subject,g.original_display_value,g.numeric_value,g.type,g.weight,g.description,g.notes FROM grades g JOIN subjects s ON s.id=g.subject_id WHERE g.school_year_id=? ORDER BY g.date', yearId);
  const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Data;Materia;Voto;Valore numerico;Tipologia;Peso %;Descrizione;Note', ...data.map(g => [g.date,g.subject,g.original_display_value,g.numeric_value,g.type,g.weight,g.description,g.notes].map(escape).join(';'))].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', 'attachment; filename="voti.csv"'); res.send('\uFEFF' + csv);
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(process.cwd(), 'client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => req.path.startsWith('/api/') ? next() : res.sendFile(path.join(clientDist, 'index.html')));
}
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => sendError(res, err, 500));
app.listen(PORT, '0.0.0.0', () => console.log(`Votì è pronto sulla porta ${PORT}`));
