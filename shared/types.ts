export type GradeType = 'Scritto' | 'Orale' | 'Pratico' | 'Progetto' | 'Altro' | string;
export interface Subject {
  id: string; name: string; color: string; icon: string; created_at: string;
  average?: number | null; grade_count?: number; target_average?: number | null;
}
export interface SchoolYear { id: string; name: string; start_date: string; end_date: string; is_active: number; }
export interface Period { id: string; school_year_id: string; name: string; start_date: string; end_date: string; }
export interface Grade {
  id: string; subject_id: string; school_year_id: string; period_id: string | null; period_override: number;
  numeric_value: string | null; original_display_value: string; date: string; type: string;
  weight: number; description: string; notes: string | null; created_at: string; updated_at: string;
  subject_name?: string; subject_color?: string; subject_icon?: string;
}
export interface Profile { id: number; name: string; avatar: string; accent_color: string; }
export interface AppSettings {
  theme: 'light' | 'dark' | 'system'; decimal_precision: number;
  grade_conversion_rules: { plus: number; minus: number; half: number };
  grade_types: string[]; default_grade_weight: number; target_average: number | null;
}
export interface GradeInput {
  subject_id: string; school_year_id?: string; period_id?: string | null; period_override?: boolean;
  original_display_value: string; date: string; type: string; weight: number;
  description?: string; notes?: string | null;
}
