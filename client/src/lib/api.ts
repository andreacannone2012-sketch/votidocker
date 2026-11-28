import type { AppSettings, Grade, GradeInput, Period, Profile, SchoolYear, Subject } from '../../../shared/types';

const API = '/api';
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    const body = contentType.includes('application/json') ? await response.json() : { error: await response.text() };
    throw new Error(body.error || 'Si è verificato un errore.');
  }
  if (contentType.includes('application/json')) return response.json();
  return response as unknown as T;
}
export const api = {
  health: () => request<{ status: string }>('/health'),
  years: () => request<SchoolYear[]>('/years'),
  createYear: (data: Partial<SchoolYear>) => request<SchoolYear>('/years', { method: 'POST', body: JSON.stringify(data) }),
  updateYear: (id: string, data: Partial<SchoolYear>) => request<SchoolYear>(`/years/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteYear: (id: string) => request<{ success: boolean }>(`/years/${id}`, { method: 'DELETE' }),
  activateYear: (id: string) => request<SchoolYear>(`/years/${id}/activate`, { method: 'PUT' }),
  periods: (yearId?: string) => request<Period[]>(`/periods${yearId ? `?yearId=${yearId}` : ''}`),
  createPeriod: (data: Partial<Period>) => request<Period>('/periods', { method: 'POST', body: JSON.stringify(data) }),
  updatePeriod: (id: string, data: Partial<Period>) => request<Period>(`/periods/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePeriod: (id: string) => request<{ success: boolean }>(`/periods/${id}`, { method: 'DELETE' }),
  subjects: () => request<Subject[]>('/subjects'),
  createSubject: (data: Partial<Subject>) => request<Subject>('/subjects', { method: 'POST', body: JSON.stringify(data) }),
  updateSubject: (id: string, data: Partial<Subject>) => request<Subject>(`/subjects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSubject: (id: string, confirm = false) => request<{ success: boolean }>(`/subjects/${id}${confirm ? '?confirm=true' : ''}`, { method: 'DELETE' }),
  seedSubjects: () => request<Subject[]>('/subjects/seed', { method: 'POST' }),
  grades: (filters = '') => request<Grade[]>(`/grades${filters ? `?${filters}` : ''}`),
  createGrade: (data: GradeInput) => request<Grade>('/grades', { method: 'POST', body: JSON.stringify(data) }),
  updateGrade: (id: string, data: GradeInput) => request<Grade>(`/grades/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteGrade: (id: string) => request<{ success: boolean }>(`/grades/${id}`, { method: 'DELETE' }),
  profile: () => request<{ profile: Profile; settings: AppSettings }>('/profile'),
  updateProfile: (data: Partial<Profile>) => request<Profile>('/profile', { method: 'PUT', body: JSON.stringify(data) }),
  updateSettings: (data: Partial<AppSettings>) => request<AppSettings>('/settings', { method: 'PUT', body: JSON.stringify(data) }),
  stats: (yearId?: string) => request<any>(`/stats${yearId ? `?yearId=${yearId}` : ''}`),
  simulate: (data: { subject_id: string; target: number; weight: number; year_id?: string }) => request<{ required: number; reachable: boolean; current_average: number | null }>('/simulator', { method: 'POST', body: JSON.stringify(data) }),
};

export function downloadFile(path: string) {
  const a = document.createElement('a'); a.href = path; a.download = ''; document.body.appendChild(a); a.click(); a.remove();
}
