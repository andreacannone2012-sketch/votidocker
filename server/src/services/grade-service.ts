import { db } from '../db/database.js';
import { parseGradeValue, DEFAULT_CONVERSION_RULES } from '../../../shared/calculator.js';
import type { GradeInput } from '../../../shared/types.js';
import { nanoid } from 'nanoid';

export function getActiveYear() {
  return db.prepare('SELECT * FROM school_years WHERE is_active=1').get() as any;
}

export function autoPeriod(schoolYearId: string, date: string): string | null {
  const period = db.prepare('SELECT id FROM periods WHERE school_year_id=? AND start_date<=? AND end_date>=? ORDER BY start_date LIMIT 1').get(schoolYearId, date, date) as { id: string } | undefined;
  return period?.id ?? null;
}

export function saveGrade(input: GradeInput, id?: string) {
  const subject = db.prepare('SELECT id FROM subjects WHERE id=?').get(input.subject_id);
  if (!subject) throw new Error('Materia non trovata.');
  const yearId = input.school_year_id || getActiveYear()?.id;
  if (!yearId) throw new Error('Nessun anno scolastico attivo.');
  const year = db.prepare('SELECT id FROM school_years WHERE id=?').get(yearId);
  if (!year) throw new Error('Anno scolastico non trovato.');
  const settings = db.prepare('SELECT grade_conversion_rules FROM app_settings WHERE id=1').get() as any;
  const rules = settings ? JSON.parse(settings.grade_conversion_rules) : DEFAULT_CONVERSION_RULES;
  const parsed = parseGradeValue(input.original_display_value, rules);
  const periodOverride = input.period_override === true && Boolean(input.period_id);
  const periodId = periodOverride ? input.period_id! : autoPeriod(yearId, input.date);
  if (periodId) {
    const p = db.prepare('SELECT id FROM periods WHERE id=? AND school_year_id=?').get(periodId, yearId);
    if (!p) throw new Error('Il periodo selezionato non appartiene all’anno scolastico.');
  }
  const normalized: any = {
    subject_id: input.subject_id, school_year_id: yearId, period_id: periodId || null, period_override: periodOverride ? 1 : 0,
    numeric_value: parsed?.toString() ?? null, original_display_value: input.original_display_value.trim(),
    date: input.date, type: input.type || 'Scritto', weight: Number(input.weight ?? 100),
    description: input.description?.trim() || '', notes: input.notes?.trim() || null
  };
  if (!normalized.original_display_value) throw new Error('Inserisci un voto o un’annotazione.');
  if (!Number.isFinite(normalized.weight) || normalized.weight <= 0 || normalized.weight > 1000) throw new Error('Il peso deve essere compreso tra 1% e 1000%.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized.date) || Number.isNaN(Date.parse(`${normalized.date}T00:00:00Z`)) || new Date(`${normalized.date}T00:00:00Z`).toISOString().slice(0,10) !== normalized.date) throw new Error('La data non è valida.');
  if (parsed && (parsed.lt(1) || parsed.gt(10))) throw new Error('I voti numerici devono essere compresi tra 1 e 10.');
  const now = new Date().toISOString();
  if (id) {
    db.prepare(`UPDATE grades SET subject_id=@subject_id,school_year_id=@school_year_id,period_id=@period_id,period_override=@period_override,numeric_value=@numeric_value,
      original_display_value=@original_display_value,date=@date,type=@type,weight=@weight,description=@description,notes=@notes,updated_at=@updated_at WHERE id=@id`)
      .run({ ...normalized, updated_at: now, id });
    return getGrade(id);
  }
  const newId = nanoid(12);
  db.prepare(`INSERT INTO grades (id,subject_id,school_year_id,period_id,period_override,numeric_value,original_display_value,date,type,weight,description,notes,created_at,updated_at)
    VALUES (@id,@subject_id,@school_year_id,@period_id,@period_override,@numeric_value,@original_display_value,@date,@type,@weight,@description,@notes,@created_at,@updated_at)`)
    .run({ ...normalized, id: newId, created_at: now, updated_at: now });
  return getGrade(newId);
}

export function getGrade(id: string) {
  return db.prepare(`SELECT g.*,s.name AS subject_name,s.color AS subject_color,s.icon AS subject_icon FROM grades g JOIN subjects s ON s.id=g.subject_id WHERE g.id=?`).get(id);
}
