import { useCallback, useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight, Atom, BarChart3, BookOpen, CalendarDays, Check, ChevronDown, ChevronLeft, Download, FileDown, FlaskConical, Globe, Home, Landmark, Languages, Laptop, Menu, NotebookPen, Palette, Pencil, Plus, Search, Sparkles, TestTube, Trash2, Upload, UserRound, X, Calculator, type LucideIcon
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, downloadFile } from './lib/api';
import { MascotEyes } from './components/MascotEyes';
import { calculateAverage, formatAverage } from '../../shared/calculator';
import { APP_CONFIG } from '../../shared/config';
import type { AppSettings, Grade, GradeInput, Period, Profile, SchoolYear, Subject } from '../../shared/types';

const COLORS = ['#F36B5D','#F4B0C0','#65C6A7','#F3B449','#8580D8','#398DD7','#E99A64','#8AB6A5'];
const VOTI_CARD_COLORS = ['#6c4cf1','#fbb931','#151515','#8fd3f4','#f4a6d0','#c9df6b','#65c6a7','#e99a64'];
const VOTI_LIGHT_CARD_TEXT = new Set([0, 2]);
const ICONS: Record<string, LucideIcon> = { 'book-open': BookOpen, calculator: Calculator, languages: Languages, landmark: Landmark, globe: Globe, 'flask-conical': FlaskConical, atom: Atom, 'test-tube': TestTube, palette: Palette, laptop: Laptop, notebook: NotebookPen, sparkles: Sparkles };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const gradeInputFrom = (grade?: Grade): GradeInput => ({
  subject_id: grade?.subject_id || '', school_year_id: grade?.school_year_id, period_id: grade?.period_id ?? undefined, period_override: grade?.period_override === 1,
  original_display_value: grade?.original_display_value || '', date: grade?.date || today(), type: grade?.type || 'Scritto',
  weight: grade?.weight ?? 100, description: grade?.description || '', notes: grade?.notes || ''
});

function SubjectIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Icon = ICONS[name] || BookOpen;
  return <Icon size={size} strokeWidth={2.2} />;
}
const TOOLTIP = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, boxShadow: 'none', color: 'var(--text)', fontSize: 13 };
const TOOLTIP_TEXT = { color: 'var(--text)' };
function useEscape(onClose: () => void) {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
}
function Loading() { return <div className="loading-screen" role="status"><MascotEyes size="lg" /><p>Caricamento…</p></div>; }
function DesktopOnlyNotice() { return <div className="desktop-notice" role="status"><div className="desktop-notice-mark"><MascotEyes size="lg" expression="curious" /></div><h1>Votì funziona solo su telefono</h1><p>Apri Votì dal tuo smartphone per registrare i voti e consultare le tue medie.</p></div>; }
function Empty({ title, text, action, onAction }: { title: string; text: string; action?: string; onAction?: () => void }) {
  return <div className="empty-state"><h3>{title}</h3><p>{text}</p>{action && onAction && <button className="btn btn-primary" onClick={onAction}><Plus size={17}/>{action}</button>}</div>;
}
function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return <div className="section-title"><h1>{title}</h1>{action}</div>;
}
function GradeValue({ grade, large = false }: { grade: Grade; large?: boolean }) {
  const numeric = grade.numeric_value !== null;
  return <span className={`grade-value ${large ? 'large' : ''} ${numeric && Number(grade.numeric_value) >= 8 ? 'grade-good' : numeric && Number(grade.numeric_value) < 6 ? 'grade-low' : ''} ${!numeric ? 'grade-note' : ''}`}>{grade.original_display_value}</span>;
}
function formatDate(date: string) { return new Date(`${date}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }); }
function averageFor(grades: Grade[]) { return calculateAverage(grades.map(g => ({ numericValue: g.numeric_value, weight: g.weight }))); }

interface AppData {
  subjects: Subject[]; grades: Grade[]; years: SchoolYear[]; periods: Period[];
  profile: Profile; settings: AppSettings; stats: any; activeYear: SchoolYear | undefined;
  refresh: () => Promise<void>; yearId: string; setYearId: (id: string) => void;
  openGrade: (grade?: Grade) => void; openSubject: (subject?: Subject) => void;
  notify: (message: string) => void;
}

export default function App() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [years, setYears] = useState<SchoolYear[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [profile, setProfile] = useState<Profile>({ id: 1, name: 'Studente', avatar: 'sparkles', accent_color: '#F36B5D' });
  const [settings, setSettings] = useState<AppSettings>({ theme: 'light', decimal_precision: 2, grade_conversion_rules: { plus: .25, minus: -.25, half: .5 }, grade_types: ['Scritto','Orale','Pratico','Progetto','Altro'], default_grade_weight: 100, target_average: null });
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [yearId, setYearId] = useState('');
  const [modal, setModal] = useState<{ type: 'grade'|'subject'|'year'|'period'|null; grade?: Grade; subject?: Subject }>({ type: null });
  const [toast, setToast] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3000); }, []);
  const refresh = useCallback(async () => {
    try {
      const [y, s, profileData, p] = await Promise.all([api.years(), api.subjects(), api.profile().catch(() => null), api.periods(yearId || undefined)]);
      setYears(y); setSubjects(s); setPeriods(p);
      if (profileData) { setProfile(profileData.profile); setSettings(profileData.settings); }
      const activeId = yearId && y.some(item => item.id === yearId) ? yearId : (y.find(item => item.is_active)?.id || y[0]?.id || '');
      if (activeId !== yearId) setYearId(activeId);
      const [g, st] = await Promise.all([api.grades(`yearId=${activeId}`), api.stats(activeId)]);
      setGrades(g); setStats(st);
    } catch (error) { notify(error instanceof Error ? error.message : 'Impossibile caricare i dati.'); }
    finally { setLoading(false); }
  }, [yearId, notify]);

  useEffect(() => { refresh(); }, []); // Initial load only; mutations explicitly refresh.
  useEffect(() => {
    if (!yearId) return;
    Promise.all([api.grades(`yearId=${yearId}`), api.periods(yearId), api.stats(yearId)]).then(([g,p,s]) => { setGrades(g); setPeriods(p); setStats(s); }).catch(e => notify(e.message));
  }, [yearId]);
  useEffect(() => { document.title = `${APP_CONFIG.name} – ${APP_CONFIG.tagline}`; }, []);
  useEffect(() => { const media = window.matchMedia('(prefers-color-scheme: dark)'); const apply = () => { const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light'; document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute('content', dark ? '#14130f' : '#e9e4d8'); }; apply(); media.addEventListener?.('change', apply); return () => media.removeEventListener?.('change', apply); }, [settings.theme]);

  const appData: AppData = {
    subjects, grades, years, periods, profile, settings, stats, activeYear: years.find(y => y.id === yearId) || years.find(y => y.is_active),
    refresh, yearId, setYearId, openGrade: (grade) => setModal({ type: 'grade', grade }), openSubject: (subject) => setModal({ type: 'subject', subject }), notify
  };

  const saveGrade = async (input: GradeInput, id?: string) => {
    if (id) await api.updateGrade(id, input); else await api.createGrade(input);
    setModal({ type: null }); await refresh(); notify(id ? 'Voto aggiornato' : 'Voto aggiunto');
  };
  const saveSubject = async (subject: Partial<Subject>, id?: string) => {
    if (id) await api.updateSubject(id, subject); else await api.createSubject(subject);
    setModal({ type: null }); await refresh(); notify(id ? 'Materia aggiornata' : 'Materia creata');
  };
  const deleteGrade = async (grade: Grade) => {
    if (!window.confirm(`Vuoi eliminare il voto ${grade.original_display_value} di ${grade.subject_name}?`)) return;
    await api.deleteGrade(grade.id); await refresh(); notify('Voto eliminato');
  };

  if (loading) return <><DesktopOnlyNotice /><div className="mobile-loading"><Loading /></div></>;
  const activeSection = location.pathname.startsWith('/materie') ? 'subjects' : location.pathname.startsWith('/statistiche') ? 'stats' : location.pathname.startsWith('/profilo') ? 'profile' : 'home';
  const nav = [
    { to: '/', label: 'Home', icon: Home, key: 'home' },
    { to: '/materie', label: 'Materie', icon: BookOpen, key: 'subjects' },
    { to: '/statistiche', label: 'Statistiche', icon: BarChart3, key: 'stats' },
    { to: '/profilo', label: 'Profilo', icon: UserRound, key: 'profile' }
  ];
  return <><DesktopOnlyNotice /><div className="app-shell">
    <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
      <Link to="/" className="brand" onClick={() => setMobileMenu(false)}><span className="brand-icon"><MascotEyes size="sm" interactive={false} animated /></span><span>{APP_CONFIG.name}</span></Link>
      <nav className="side-nav" aria-label="Navigazione principale">
        {nav.map(item => <Link key={item.key} to={item.to} onClick={() => setMobileMenu(false)} className={activeSection === item.key ? 'active' : ''} aria-current={activeSection === item.key ? 'page' : undefined}><item.icon size={19}/>{item.label}</Link>)}
      </nav>
    </aside>
    {mobileMenu && <button className="sidebar-scrim" aria-label="Chiudi menu" onClick={() => setMobileMenu(false)} />}
    <main className="main-area">
      <header className="topbar">
        <div className="mobile-user"><span className="mobile-user-avatar"><MascotEyes size="sm" interactive={false} animated /></span><span className="mobile-user-copy"><b>{profile.name}</b><small>Votì</small></span></div>
        <button className="icon-btn mobile-menu-btn" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Apri menu"><Menu size={21}/></button>
        <label className="year-select"><CalendarDays size={16}/><select aria-label="Anno scolastico" value={yearId} onChange={e => setYearId(e.target.value)}>{years.map(year => <option key={year.id} value={year.id}>{year.name}</option>)}</select><ChevronDown size={14}/></label>
        <button className="btn btn-primary top-add" onClick={() => appData.openGrade()}><Plus size={18}/> Aggiungi voto</button>
      </header>
      <div className="page-content">
        <Routes>
          <Route path="/" element={<HomePage data={appData} onEditGrade={appData.openGrade} />} />
          <Route path="/materie" element={<SubjectsPage data={appData} />} />
          <Route path="/materie/:id" element={<SubjectDetailPage data={appData} onDelete={deleteGrade} />} />
          <Route path="/statistiche" element={<StatisticsPage data={appData} />} />
          <Route path="/profilo" element={<ProfilePage data={appData} onSave={async () => { await refresh(); notify('Impostazioni salvate'); }} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </main>
    <nav className="bottom-nav" aria-label="Navigazione principale">
      <Link to="/" className={activeSection === 'home' ? 'active' : ''}><Home size={21}/><span>Home</span></Link>
      <Link to="/materie" className={activeSection === 'subjects' ? 'active' : ''}><BookOpen size={21}/><span>Materie</span></Link>
      <button className="bottom-add" onClick={() => appData.openGrade()} aria-label="Aggiungi voto"><Plus size={24}/></button>
      <Link to="/statistiche" className={activeSection === 'stats' ? 'active' : ''}><BarChart3 size={21}/><span>Statistiche</span></Link>
      <Link to="/profilo" className={activeSection === 'profile' ? 'active' : ''}><UserRound size={21}/><span>Profilo</span></Link>
    </nav>
    {modal.type === 'grade' && <GradeModal grade={modal.grade} data={appData} onClose={() => setModal({ type: null })} onSave={saveGrade} />}
    {modal.type === 'subject' && <SubjectModal subject={modal.subject} onClose={() => setModal({ type: null })} onSave={saveSubject} />}
    {toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}
  </div></>;
}

function HomePage({ data, onEditGrade }: { data: AppData; onEditGrade: (grade?: Grade) => void }) {
  const { grades, subjects, stats, settings } = data;
  const hasGrades = grades.length > 0;
  const average: number | null = stats?.average ?? null;
  const target = settings.target_average;
  const expression = !hasGrades ? 'curious' : average !== null && average >= 7 ? 'happy' : 'neutral';
  const subjectStats = new Map((stats?.subjects || []).map((s: any) => [s.id, s]));
  const count = stats?.grade_count || 0;
  const addCommon = async () => { await api.seedSubjects(); await data.refresh(); data.notify('Materie aggiunte'); };
  return <div className="dashboard-page">
    <SectionTitle title="I miei voti" />

    <section className="hero" aria-label="Media generale">
      <div className="hero-main">
        <span className="hero-label">Media generale</span>
        <strong className="hero-average">{average === null ? '–' : formatAverage(average, settings.decimal_precision)}</strong>
        <span className="hero-meta">{count === 1 ? '1 voto' : `${count} voti`} · {subjects.length === 1 ? '1 materia' : `${subjects.length} materie`}</span>
      </div>
      <div className="hero-foot">
        {target
          ? <><span className="hero-chip">Obiettivo {formatAverage(target)}</span>{average !== null && <span className="hero-chip hero-chip-light">{average >= target ? 'Obiettivo raggiunto' : `Mancano ${formatAverage(target - average)}`}</span>}</>
          : <Link className="hero-chip hero-chip-light" to="/profilo">Imposta un obiettivo</Link>}
      </div>
    </section>

    <div className="home-columns">
      <section>
        <div className="section-heading"><h2>Materie</h2>{subjects.length > 0 && <Link to="/materie" className="text-link">Tutte le materie</Link>}</div>
        {subjects.length === 0
          ? <div className="empty-inline"><p>Nessuna materia. Creane una oppure parti da un elenco di materie comuni.</p><div className="empty-actions"><button className="btn btn-primary" onClick={() => data.openSubject()}><Plus size={17}/> Crea materia</button><button className="btn btn-outline" onClick={addCommon}>Aggiungi materie comuni</button></div></div>
          : <ul className="subject-list">{subjects.slice(0, 8).map((subject, index) => {
              const detail: any = subjectStats.get(subject.id);
              const subjectAverage: number | null = detail?.average ?? null;
              const goal: number | null = detail?.target_average ?? subject.target_average ?? null;
              return <li key={subject.id}><Link to={`/materie/${subject.id}`} className="subject-row" style={{ '--subject-color': subject.color, '--card-color': VOTI_CARD_COLORS[index % VOTI_CARD_COLORS.length], '--card-ink': VOTI_LIGHT_CARD_TEXT.has(index % VOTI_CARD_COLORS.length) ? '#fff' : '#151515' } as CSSProperties}>
                <span className="subject-icon"><SubjectIcon name={subject.icon} size={21}/></span>
                <span className="subject-row-name">{subject.name}{goal && <small>Obiettivo {formatAverage(goal)}</small>}</span>
                <span className="subject-bar" aria-hidden="true"><i style={{ width: `${subjectAverage === null ? 0 : Math.max(0, Math.min(100, subjectAverage / (goal || 10) * 100))}%` }} /></span>
                <b className="subject-row-avg">{subjectAverage === null ? '–' : formatAverage(subjectAverage, settings.decimal_precision)}</b>
                <span className="subject-go" aria-hidden="true">↗</span>
              </Link></li>;
            })}</ul>}
      </section>

      <section>
        <div className="section-heading"><h2>Ultimi voti</h2></div>
        {!hasGrades
          ? <div className="empty-inline"><p>Nessun voto. I voti che inserisci compaiono qui.</p><button className="btn btn-primary btn-small" onClick={() => onEditGrade()}><Plus size={16}/> Aggiungi voto</button></div>
          : <div className="grade-list">{grades.slice(0, 6).map(grade => <button className="grade-row" key={grade.id} onClick={() => onEditGrade(grade)} style={{ '--subject-color': grade.subject_color || '#F36B5D' } as CSSProperties}>
              <GradeValue grade={grade}/>
              <span className="grade-row-main"><b><i className="dot"/>{grade.subject_name}</b><small>{grade.description || grade.type}</small></span>
              <span className="grade-row-meta">{grade.weight !== 100 && <span className="weight-pill">{grade.weight}%</span>}{formatDate(grade.date)}</span>
            </button>)}</div>}
      </section>
    </div>
  </div>;
}

function SubjectsPage({ data }: { data: AppData }) {
  const [search, setSearch] = useState('');
  const list = data.subjects.filter(s => s.name.toLowerCase().includes(search.toLowerCase()));
  const addCommon = async () => { await api.seedSubjects(); await data.refresh(); data.notify('Materie aggiunte'); };
  const remove = async (subject: Subject) => {
    try { await api.deleteSubject(subject.id); await data.refresh(); data.notify('Materia eliminata'); }
    catch (error) { if (error instanceof Error && window.confirm(error.message)) { await api.deleteSubject(subject.id, true); await data.refresh(); data.notify('Materia e voti associati eliminati'); } }
  };
  return <div className="page-stack"><SectionTitle title="Materie" action={<button className="btn btn-primary" onClick={() => data.openSubject()}><Plus size={18}/> Nuova materia</button>}/>
    <div className="toolbar"><label className="search-box"><Search size={17}/><input type="search" aria-label="Cerca una materia" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca una materia"/></label><button className="btn btn-outline" onClick={addCommon}>Aggiungi materie comuni</button></div>
    {list.length === 0 ? <Empty title={search ? 'Nessun risultato' : 'Nessuna materia'} text={search ? 'Prova con un altro nome.' : 'Aggiungi le materie per iniziare a registrare i voti.'} action={search ? undefined : 'Crea la prima materia'} onAction={() => data.openSubject()}/> : <ul className="subject-list subject-list-manage">{list.map(subject => {
      const g = data.grades.filter(grade => grade.subject_id === subject.id);
      const avg = averageFor(g);
      return <li key={subject.id}>
        <Link to={`/materie/${subject.id}`} className="subject-row" style={{ '--subject-color': subject.color } as CSSProperties}>
          <span className="subject-icon"><SubjectIcon name={subject.icon} size={18}/></span>
          <span className="subject-row-name">{subject.name}<small>{g.length === 1 ? '1 voto' : `${g.length} voti`}{subject.target_average ? `, obiettivo ${formatAverage(subject.target_average)}` : ''}</small></span>
          <span className="subject-bar" aria-hidden="true"><i style={{ width: `${avg === null ? 0 : Math.max(0, Math.min(100, avg.toNumber() / (subject.target_average || 10) * 100))}%` }} /></span>
          <b className="subject-row-avg">{avg === null ? '–' : formatAverage(avg, data.settings.decimal_precision)}</b>
        </Link>
        <div className="row-actions"><button onClick={() => data.openSubject(subject)} aria-label={`Modifica ${subject.name}`}><Pencil size={16}/></button><button className="danger" onClick={() => remove(subject)} aria-label={`Elimina ${subject.name}`}><Trash2 size={16}/></button></div>
      </li>;
    })}</ul>}
  </div>;
}

function SubjectDetailPage({ data, onDelete }: { data: AppData; onDelete: (grade: Grade) => void }) {
  const { id = '' } = useParams(); const subject = data.subjects.find(s => s.id === id); const navigate = useNavigate();
  const [typeFilter, setTypeFilter] = useState('Tutte');
  const [periodFilter, setPeriodFilter] = useState('Tutti');
  const [dateFrom, setDateFrom] = useState(''); const [dateTo, setDateTo] = useState('');
  const grades = data.grades.filter(g => g.subject_id === id && (typeFilter === 'Tutte' || g.type === typeFilter) && (periodFilter === 'Tutti' || g.period_id === periodFilter) && (!dateFrom || g.date >= dateFrom) && (!dateTo || g.date <= dateTo));
  if (!subject) return <div className="page-stack"><Empty title="Materia non trovata" text="Potrebbe essere stata eliminata o non esistere." action="Torna alle materie" onAction={() => navigate('/materie')}/></div>;
  const average = averageFor(grades);
  const numeric = grades.filter(g => g.numeric_value !== null).slice().reverse();
  const max = numeric.length ? Math.max(...numeric.map(g => Number(g.numeric_value))) : null;
  const min = numeric.length ? Math.min(...numeric.map(g => Number(g.numeric_value))) : null;
  const lastFiveAverage = averageFor(numeric.slice(-5));
  const typeNames = [...new Set(data.grades.filter(g => g.subject_id === id).map(g => g.type))];
  return <div className="page-stack">
    <button className="back-link" onClick={() => navigate('/materie')}><ChevronLeft size={17}/> Tutte le materie</button>
    <div className="detail-head" style={{ '--subject-color': subject.color } as CSSProperties}>
      <div className="detail-title-row"><span className="subject-icon large" style={{ '--subject-color': subject.color } as CSSProperties}><SubjectIcon name={subject.icon} size={26}/></span><h1>{subject.name}</h1><button className="btn btn-outline btn-small" onClick={() => data.openSubject(subject)}><Pencil size={15}/> Modifica</button></div>
      <dl className="stat-strip">
        <div className="primary"><dt>Media</dt><dd>{average === null ? '–' : formatAverage(average, data.settings.decimal_precision)}</dd></div>
        <div><dt>Voti</dt><dd>{grades.length}</dd></div>
        <div><dt>Più alto</dt><dd>{max === null ? '–' : formatAverage(max)}</dd></div>
        <div><dt>Più basso</dt><dd>{min === null ? '–' : formatAverage(min)}</dd></div>
        <div><dt>Ultimi 5 voti</dt><dd>{lastFiveAverage === null ? '–' : formatAverage(lastFiveAverage, data.settings.decimal_precision)}</dd></div>
      </dl>
      {subject.target_average && <div className="goal-line"><span>Obiettivo {formatAverage(subject.target_average)}</span><span className="goal-track" aria-hidden="true"><i style={{ width: `${average === null ? 0 : Math.max(0, Math.min(100, average.toNumber() / subject.target_average * 100))}%` }} /></span><small>{average === null ? 'Aggiungi il primo voto per iniziare.' : average.gte(subject.target_average) ? 'Obiettivo raggiunto.' : `Mancano ${formatAverage(subject.target_average - average.toNumber())} punti.`}</small></div>}
    </div>
    <section className="detail-panel"><div className="section-heading"><div><h2>Andamento dei voti</h2></div><button className="btn btn-primary btn-small" onClick={() => data.openGrade()}><Plus size={16}/> Aggiungi voto</button></div>
      {numeric.length ? <div className="chart-wrap detail-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={numeric.map(g => ({ date: formatDate(g.date), value: Number(g.numeric_value), original: g.original_display_value }))} margin={{top:10,right:12,left:-18,bottom:0}}><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--line)"/><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{fontSize:12,fill:'var(--text-3)'}}/><YAxis domain={[0,10]} tickLine={false} axisLine={false} tick={{fontSize:12,fill:'var(--text-3)'}}/><Tooltip contentStyle={TOOLTIP} itemStyle={TOOLTIP_TEXT} labelStyle={TOOLTIP_TEXT} formatter={(v: any) => [formatAverage(v), 'Voto']}/><Line type="monotone" dataKey="value" stroke={subject.color} strokeWidth={3} dot={{r:4,strokeWidth:2,fill:'var(--surface)'}} activeDot={{r:6}}/></LineChart></ResponsiveContainer></div> : <div className="chart-empty"><p>Il grafico compare dopo il primo voto numerico.</p></div>}
    </section>
    <section className="detail-panel"><div className="section-heading"><div><h2>Tutti i voti</h2></div><div className="filters"><input aria-label="Dalla data" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}/><input aria-label="Alla data" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}/><select value={periodFilter} onChange={e => setPeriodFilter(e.target.value)}><option value="Tutti">Tutti i periodi</option>{data.periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option>Tutte</option>{typeNames.map(t => <option key={t}>{t}</option>)}</select></div></div>
      {grades.length ? <div className="grade-list detail-grade-list">{grades.map(g => <div className="grade-row" key={g.id}><GradeValue grade={g}/><span className="grade-row-main"><b>{g.description || g.type}</b>{g.description && <small>{g.type}</small>}</span><span className="grade-row-meta">{g.weight !== 100 && <span className="weight-pill">{g.weight}%</span>}{formatDate(g.date)}</span><span className="row-actions"><button onClick={() => data.openGrade(g)} aria-label="Modifica voto"><Pencil size={16}/></button><button className="danger" onClick={() => onDelete(g)} aria-label="Elimina voto"><Trash2 size={16}/></button></span></div>)}</div> : <Empty title="Nessun voto con questi filtri" text="Aggiungi un voto oppure modifica i filtri." action="Aggiungi voto" onAction={() => data.openGrade()}/>}
    </section>
  </div>;
}

function StatisticsPage({ data }: { data: AppData }) {
  const stats = data.stats; const [simSubject, setSimSubject] = useState(data.subjects[0]?.id || ''); const [target, setTarget] = useState('8'); const [weight, setWeight] = useState(100); const [simResult, setSimResult] = useState<any>(null); const [simError, setSimError] = useState('');
  useEffect(() => { if (!simSubject && data.subjects[0]) setSimSubject(data.subjects[0].id); }, [data.subjects, simSubject]);
  const [periodA, setPeriodA] = useState(data.periods[0]?.id || ''); const [periodB, setPeriodB] = useState(data.periods[1]?.id || '');
  useEffect(() => { if (!data.periods.some(p => p.id === periodA)) setPeriodA(data.periods[0]?.id || ''); if (!data.periods.some(p => p.id === periodB)) setPeriodB(data.periods[1]?.id || data.periods[0]?.id || ''); }, [data.periods, periodA, periodB]);
  const gradesA = data.grades.filter(g => g.period_id === periodA); const gradesB = data.grades.filter(g => g.period_id === periodB);
  const periodAverageA = averageFor(gradesA); const periodAverageB = averageFor(gradesB);
  const subjectPeriodStats = data.subjects.map(s => ({ subject: s.name, color: s.color, a: averageFor(gradesA.filter(g => g.subject_id === s.id))?.toNumber() ?? null, b: averageFor(gradesB.filter(g => g.subject_id === s.id))?.toNumber() ?? null }));
  const runSim = async () => { setSimError(''); setSimResult(null); try { setSimResult(await api.simulate({ subject_id: simSubject, target: Number(target), weight, year_id: data.yearId })); } catch (e) { setSimError(e instanceof Error ? e.message : 'Non riesco a calcolare il risultato.'); } };
  const best = (stats?.subjects || []).filter((s: any) => s.average !== null).sort((a: any,b: any) => b.average-a.average)[0];
  const low = (stats?.subjects || []).filter((s: any) => s.average !== null).sort((a: any,b: any) => a.average-b.average)[0];
  if (!stats || stats.grade_count === 0) return <div className="page-stack"><SectionTitle title="Statistiche"/><Empty title="Nessun dato da mostrare" text="Registra qualche voto per vedere medie, confronti e andamento nel tempo." action="Aggiungi voto" onAction={() => data.openGrade()}/></div>;
  return <div className="page-stack">
    <section className="simulator-panel"><div className="simulator-intro"><h1>Quale voto mi serve?</h1><p>Calcola il voto da prendere per raggiungere la media che vuoi in una materia.</p></div><div className="simulator-form"><label>Materia<select value={simSubject} onChange={e => {setSimSubject(e.target.value);setSimResult(null);}}>{data.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><div className="sim-two"><label>Media desiderata<input type="number" min="1" max="10" step="0.25" value={target} onChange={e => setTarget(e.target.value)}/></label><label>Peso del prossimo voto<select value={weight} onChange={e => setWeight(Number(e.target.value))}>{[25,50,75,100,150,200].map(n => <option key={n} value={n}>{n}%</option>)}</select></label></div><button className="btn btn-primary" onClick={runSim} disabled={!simSubject || !target}>Calcola</button>{simError && <p className="sim-error" role="alert">{simError}</p>}{simResult && <div className={`sim-result ${simResult.reachable ? 'reachable' : 'unreachable'}`} role="status"><small>Voto necessario</small><strong>{formatAverage(simResult.required)}</strong><p>{simResult.reachable ? 'È raggiungibile con un solo voto di questo peso.' : 'Con un solo voto di questo peso non è raggiungibile. Prova ad aumentare il peso o conta più verifiche.'}</p></div>}</div></section>
    <dl className="stat-strip panel">
      <div className="primary"><dt>Media generale</dt><dd>{formatAverage(stats.average, data.settings.decimal_precision)}</dd><small>{stats.numeric_grade_count} voti numerici</small></div>
      <div><dt>Voti registrati</dt><dd>{stats.grade_count}</dd></div>
      <div><dt>Materie</dt><dd>{stats.subject_count}</dd></div>
      <div><dt>Migliore</dt><dd className="text">{best?.name || '–'}</dd>{best && <small>Media {formatAverage(best.average)}</small>}</div>
      <div><dt>Da rafforzare</dt><dd className="text">{low?.name || '–'}</dd>{low && <small>Media {formatAverage(low.average)}</small>}</div>
    </dl>
    <div className="charts-grid"><section className="chart-panel chart-wide"><div className="chart-heading"><div><h3>Andamento generale</h3></div><span className="chart-tag">Media mensile</span></div>{stats.trend.length > 1 ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><LineChart data={stats.trend} margin={{top:12,right:14,left:-18,bottom:0}}><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--line)"/><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{fontSize:12,fill:'var(--text-3)'}}/><YAxis domain={[0,10]} tickLine={false} axisLine={false} tick={{fontSize:12,fill:'var(--text-3)'}}/><Tooltip contentStyle={TOOLTIP} itemStyle={TOOLTIP_TEXT} labelStyle={TOOLTIP_TEXT} formatter={(v: any) => [formatAverage(v), 'Media']}/><Line type="monotone" dataKey="average" stroke="#F36B5D" strokeWidth={3} dot={{r:4,fill:'var(--surface)',strokeWidth:2}} activeDot={{r:6}}/></LineChart></ResponsiveContainer></div> : <div className="chart-empty small"><p>Servono voti distribuiti su più mesi per mostrare l’andamento.</p></div>}</section>
      <section className="chart-panel"><div className="chart-heading"><div><h3>Medie per materia</h3></div></div>{stats.subjects.some((s: any) => s.average !== null) ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={stats.subjects.filter((s: any) => s.average !== null)} layout="vertical" margin={{top:4,right:12,left:4,bottom:0}}><CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="var(--line)"/><XAxis type="number" domain={[0,10]} hide/><YAxis type="category" dataKey="name" width={90} tickLine={false} axisLine={false} tick={{fontSize:12,fill:'var(--text-2)'}}/><Tooltip contentStyle={TOOLTIP} itemStyle={TOOLTIP_TEXT} labelStyle={TOOLTIP_TEXT} formatter={(v: any) => [formatAverage(v), 'Media']}/><Bar dataKey="average" radius={[0,8,8,0]} barSize={17}>{stats.subjects.filter((s: any) => s.average !== null).map((s: any) => <Cell key={s.id} fill={s.color}/>)}</Bar></BarChart></ResponsiveContainer></div> : <div className="chart-empty"><p>Nessun voto numerico.</p></div>}</section>
      <section className="chart-panel"><div className="chart-heading"><div><h3>Fasce di voto</h3></div></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={stats.distribution} dataKey="count" nameKey="name" innerRadius={55} outerRadius={82} paddingAngle={3}>{stats.distribution.map((_: any,i: number) => <Cell key={i} fill={COLORS[i]} stroke="var(--surface)"/>)}</Pie><Tooltip contentStyle={TOOLTIP} itemStyle={TOOLTIP_TEXT} labelStyle={TOOLTIP_TEXT}/></PieChart></ResponsiveContainer></div><div className="distribution-legend">{stats.distribution.map((d: any,i: number) => <span key={d.name}><i style={{background:COLORS[i]}}/>{d.name}<b>{d.count}</b></span>)}</div></section>
      <section className="chart-panel"><div className="chart-heading"><div><h3>Media per prova</h3></div></div>{stats.byType.length ? <div className="type-stats">{stats.byType.map((t: any,i: number) => <div className="type-stat" key={t.type}><span className="type-color" style={{background:COLORS[i%COLORS.length]}}/><div><b>{t.type}</b><small>{t.count} valutazioni</small></div><strong>{formatAverage(t.average)}</strong></div>)}</div> : <div className="chart-empty"><p>Non ci sono ancora dati per tipologia.</p></div>}</section></div>
    {data.periods.length >= 2 && <section className="period-compare-panel"><div className="section-heading"><div><h2>Confronta due periodi</h2></div></div><div className="period-pickers"><label>Primo periodo<select value={periodA} onChange={e => setPeriodA(e.target.value)}>{data.periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><span className="compare-vs">contro</span><label>Secondo periodo<select value={periodB} onChange={e => setPeriodB(e.target.value)}>{data.periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div><div className="period-compare-summary"><div><small>{data.periods.find(p => p.id === periodA)?.name || 'Primo periodo'}</small><strong>{formatAverage(periodAverageA, data.settings.decimal_precision)}</strong><em>{gradesA.length} voti</em></div><span className="compare-arrow"><ArrowRight size={19}/></span><div><small>{data.periods.find(p => p.id === periodB)?.name || 'Secondo periodo'}</small><strong>{formatAverage(periodAverageB, data.settings.decimal_precision)}</strong><em>{gradesB.length} voti</em></div><div className="period-difference"><small>Differenza</small><b>{periodAverageA && periodAverageB ? `${periodAverageB.minus(periodAverageA).gte(0) ? '+' : ''}${formatAverage(periodAverageB.minus(periodAverageA), data.settings.decimal_precision)}` : '–'}</b></div></div><div className="period-subject-table">{subjectPeriodStats.filter(x => x.a !== null || x.b !== null).map(s => <div key={s.subject}><span><i style={{background:s.color}}/>{s.subject}</span><b>{s.a === null ? '–' : formatAverage(s.a)}</b><ArrowRight size={13}/><b>{s.b === null ? '–' : formatAverage(s.b)}</b></div>)}</div></section>}

  </div>;
}

function ProfilePage({ data, onSave }: { data: AppData; onSave: () => Promise<void> }) {
  const [name, setName] = useState(data.profile.name); const [accentColor, setAccentColor] = useState(data.profile.accent_color || '#F36B5D'); const [theme, setTheme] = useState(data.settings.theme); const [precision, setPrecision] = useState(data.settings.decimal_precision);
  const [target, setTarget] = useState(data.settings.target_average?.toString() || ''); const [typesText, setTypesText] = useState(data.settings.grade_types.join(', '));
  const [plus, setPlus] = useState(data.settings.grade_conversion_rules.plus.toString()); const [minus, setMinus] = useState(Math.abs(data.settings.grade_conversion_rules.minus).toString()); const [half, setHalf] = useState(data.settings.grade_conversion_rules.half.toString());
  const [newYearName, setNewYearName] = useState('2027/2028'); const [yearStart, setYearStart] = useState('2027-09-01'); const [yearEnd, setYearEnd] = useState('2028-08-31');
  const [periodName, setPeriodName] = useState('Primo quadrimestre'); const [periodStart, setPeriodStart] = useState(data.activeYear?.start_date || '2026-09-01'); const [periodEnd, setPeriodEnd] = useState('2027-01-31');
  const [showYears, setShowYears] = useState(false); const [showPeriods, setShowPeriods] = useState(false);
  const save = async () => {
    await api.updateProfile({ name, accent_color: accentColor });
    await api.updateSettings({ theme, decimal_precision: precision, target_average: target ? Number(target) : null, grade_types: typesText.split(',').map(s => s.trim()).filter(Boolean), grade_conversion_rules: { plus: Number(plus), minus: -Math.abs(Number(minus)), half: Number(half) } });
    await onSave();
  };
  const handleImport = async (file?: File) => {
    if (!file) return;
    try { const json = JSON.parse(await file.text()); if (!window.confirm('Il ripristino sostituirà i dati attualmente presenti. Vuoi continuare?')) return;
      const response = await fetch('/api/backup/restore', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(json) }); const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Backup non valido.'); await data.refresh(); window.alert('Backup ripristinato correttamente.');
    } catch(e) { window.alert(e instanceof Error ? e.message : 'Impossibile leggere il file.'); }
  };
  return <div className="page-stack"><SectionTitle title="Profilo e impostazioni"/>
    <div className="profile-layout"><div className="profile-main">
      <section className="settings-card profile-card"><div className="profile-fields"><label>Come ti chiami?<input value={name} onChange={e => setName(e.target.value)} placeholder="Il tuo nome"/></label><p>Questo nome verrà usato nel saluto della Home.</p><div className="accent-picker"><span>Colore del riepilogo</span>{COLORS.slice(0,6).map(c=><button type="button" key={c} aria-label={`Colore profilo ${c}`} className={accentColor===c?'selected':''} style={{background:c}} onClick={()=>setAccentColor(c)}/>)}</div></div></section>
      <section className="settings-card"><div className="settings-heading"><div><h3>Aspetto</h3><p>Scegli il tema che preferisci.</p></div></div><div className="theme-options">{(['light','dark','system'] as const).map(t => <button key={t} className={`theme-option ${theme === t ? 'selected' : ''}`} onClick={() => setTheme(t)}><span className={`theme-preview ${t}`}><i/><i/><i/></span><b>{t === 'light' ? 'Chiaro' : t === 'dark' ? 'Scuro' : 'Sistema'}</b>{theme === t && <Check size={16}/>}</button>)}</div></section>
      <section className="settings-card"><div className="settings-heading"><div><h3>Regole dei voti</h3><p>Personalizza conversioni e precisione delle medie.</p></div></div><div className="rules-grid"><label>Voto con +<div className="input-suffix"><input type="number" step="0.05" min="0" max="1" value={plus} onChange={e => setPlus(e.target.value)}/><span>punti</span></div></label><label>Voto con −<div className="input-suffix"><input type="number" step="0.05" min="0" max="1" value={minus} onChange={e => setMinus(e.target.value)}/><span>punti in meno</span></div></label><label>Voto con ½<div className="input-suffix"><input type="number" step="0.05" min="0" max="1" value={half} onChange={e => setHalf(e.target.value)}/><span>punti</span></div></label><label>Decimali visualizzati<select value={precision} onChange={e => setPrecision(Number(e.target.value))}><option value={0}>0</option><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select></label><label>Media obiettivo<input type="number" min="1" max="10" step="0.25" placeholder="Es. 8" value={target} onChange={e => setTarget(e.target.value)}/></label></div><label className="full-label">Tipologie di voto <input value={typesText} onChange={e => setTypesText(e.target.value)} placeholder="Scritto, Orale, Pratico…"/><small>Separa le tipologie con una virgola.</small></label><p className="formula-note">Con queste regole: <b>7− = {(7 - Math.abs(Number(minus) || 0)).toLocaleString('it-IT')}</b>, <b>7+ = {(7 + (Number(plus) || 0)).toLocaleString('it-IT')}</b>, <b>7½ = {(7 + (Number(half) || 0)).toLocaleString('it-IT')}</b>.</p></section>
      <section className="settings-card"><div className="settings-heading"><div><h3>Anni scolastici e periodi</h3><p>Organizza lo storico secondo il tuo calendario.</p></div></div><div className="manage-row"><span><b>{data.years.length} anni scolastici</b><small>Attivo: {data.activeYear?.name || 'nessuno'}</small></span><button className="btn btn-outline btn-small" onClick={() => setShowYears(!showYears)}>Gestisci</button></div>{showYears && <div className="manage-details">{data.years.map(y => <div key={y.id} className="manage-item"><span>{y.name} {y.is_active ? <em>Attivo</em> : ''}</span><div className="manage-actions">{!y.is_active && <button onClick={async () => { await api.activateYear(y.id); data.setYearId(y.id); await data.refresh(); }}>Attiva</button>}<button onClick={async () => { const name=window.prompt('Nome dell’anno scolastico',y.name); if(name===null)return; const start_date=window.prompt('Data iniziale (AAAA-MM-GG)',y.start_date); if(start_date===null)return; const end_date=window.prompt('Data finale (AAAA-MM-GG)',y.end_date); if(end_date===null)return; await api.updateYear(y.id,{name,start_date,end_date}); await data.refresh(); data.notify('Anno scolastico aggiornato'); }}>Modifica</button>{!y.is_active && <button onClick={async () => { if(!window.confirm(`Eliminare ${y.name} e tutti i suoi voti e periodi?`))return; await api.deleteYear(y.id); await data.refresh(); data.notify('Anno scolastico eliminato.'); }}>Elimina</button>}</div></div>)}<div className="inline-form"><input value={newYearName} onChange={e => setNewYearName(e.target.value)} placeholder="Nome anno"/><input type="date" value={yearStart} onChange={e => setYearStart(e.target.value)}/><input type="date" value={yearEnd} onChange={e => setYearEnd(e.target.value)}/><button className="btn btn-primary btn-small" onClick={async () => { await api.createYear({name:newYearName,start_date:yearStart,end_date:yearEnd,is_active:0}); await data.refresh(); }}>Aggiungi</button></div></div>}
        <div className="manage-row"><span><b>{data.periods.length} periodi</b><small>Associazione automatica in base alla data del voto</small></span><button className="btn btn-outline btn-small" onClick={() => setShowPeriods(!showPeriods)}>Gestisci</button></div>{showPeriods && <div className="manage-details">{data.periods.map(p => <div className="manage-item" key={p.id}><span>{p.name} <small>{formatDate(p.start_date)} – {formatDate(p.end_date)}</small></span><div className="manage-actions"><button onClick={async () => { const name=window.prompt('Nome del periodo',p.name); if(name===null)return; const start_date=window.prompt('Data iniziale (AAAA-MM-GG)',p.start_date); if(start_date===null)return; const end_date=window.prompt('Data finale (AAAA-MM-GG)',p.end_date); if(end_date===null)return; await api.updatePeriod(p.id,{name,start_date,end_date}); await data.refresh(); data.notify('Periodo aggiornato.'); }}>Modifica</button><button onClick={async () => { if(!window.confirm(`Eliminare il periodo “${p.name}”? I voti resteranno nello storico senza periodo.`))return; await api.deletePeriod(p.id); await data.refresh(); data.notify('Periodo eliminato.'); }}>Elimina</button></div></div>)}<div className="inline-form"><input value={periodName} onChange={e => setPeriodName(e.target.value)} placeholder="Nome periodo"/><input type="date" value={periodStart} onChange={e => setPeriodStart(e.target.value)}/><input type="date" value={periodEnd} onChange={e => setPeriodEnd(e.target.value)}/><button className="btn btn-primary btn-small" onClick={async () => { await api.createPeriod({school_year_id:data.yearId,name:periodName,start_date:periodStart,end_date:periodEnd}); await data.refresh(); }}>Aggiungi</button></div></div>}
      </section>
      <section className="settings-card"><div className="settings-heading"><div><h3>Backup e ripristino</h3><p>I dati sono salvati nel database di questo server.</p></div></div><div className="backup-actions"><button className="backup-action" onClick={() => downloadFile('/api/backup')}><span><Download size={19}/></span><b>Backup completo JSON</b><small>Materie, voti, anni e impostazioni</small><ArrowRight size={17}/></button><button className="backup-action" onClick={() => downloadFile(`/api/export.csv?yearId=${data.yearId}`)}><span><FileDown size={19}/></span><b>Esporta voti CSV</b><small>Compatibile con Excel e Calc</small><ArrowRight size={17}/></button><label className="backup-action import-action"><span><Upload size={19}/></span><b>Ripristina da JSON</b><small>Importa un backup Votì esistente</small><ArrowRight size={17}/><input type="file" accept="application/json,.json" onChange={e => handleImport(e.target.files?.[0])}/></label></div></section>
      <div className="save-settings-row"><button className="btn btn-primary" onClick={save}><Check size={17}/> Salva modifiche</button></div>
    </div></div>
  </div>;
}

function GradeModal({ grade, data, onClose, onSave }: { grade?: Grade; data: AppData; onClose: () => void; onSave: (input: GradeInput, id?: string) => Promise<void> }) {
  useEscape(onClose);
  const [form, setForm] = useState<GradeInput>(() => ({ ...gradeInputFrom(grade), school_year_id: grade?.school_year_id || data.yearId, weight: grade?.weight ?? data.settings.default_grade_weight }));
  const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const set = (key: keyof GradeInput, value: any) => setForm(current => ({ ...current, [key]: value }));
  const submit = async (e: FormEvent) => { e.preventDefault(); setSaving(true); setError(''); try { await onSave(form, grade?.id); } catch (e) { setError(e instanceof Error ? e.message : 'Non è stato possibile salvare il voto.'); } finally { setSaving(false); } };
  const presets = ['6','6+','7-','7','7+','7½','8','8+','9','10','Assente'];
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><form className="modal-card grade-modal" role="dialog" aria-modal="true" aria-label="Voto" onSubmit={submit}><div className="modal-top"><div><h2>{grade ? 'Modifica voto' : 'Nuovo voto'}</h2></div><button type="button" className="modal-close" aria-label="Chiudi" onClick={onClose}><X size={20}/></button></div>
    {data.subjects.length === 0 ? <div className="modal-no-subject"><p>Prima di aggiungere un voto, crea almeno una materia.</p><button type="button" className="btn btn-primary" onClick={() => {onClose();data.openSubject();}}>Crea materia</button></div> : <>
      <label className="form-label">Materia<select required value={form.subject_id} onChange={e => set('subject_id',e.target.value)}><option value="">Scegli una materia…</option>{data.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="form-label">Voto o annotazione<input required autoFocus value={form.original_display_value} onChange={e => set('original_display_value',e.target.value)} placeholder="Es. 8, 7+, 7½, Assente…"/><small>Usa la virgola o il punto per i decimali.</small></label>
      <div className="grade-presets">{presets.map(v => <button type="button" key={v} className={form.original_display_value === v ? 'selected' : ''} onClick={() => set('original_display_value',v)}>{v}</button>)}</div>
      <div className="form-two"><label className="form-label">Data<input type="date" required value={form.date} onChange={e => set('date',e.target.value)}/></label><label className="form-label">Tipologia<select value={form.type} onChange={e => set('type',e.target.value)}>{data.settings.grade_types.map(t => <option key={t}>{t}</option>)}</select></label></div>
      <div className="form-label"><div className="form-label-heading"><span>Peso del voto</span><div className="weight-custom"><input type="number" min="1" max="1000" value={form.weight} onChange={e => set('weight', Number(e.target.value))}/><b>%</b></div></div><div className="weight-presets">{[25,50,75,100,150,200].map(n => <button type="button" key={n} className={form.weight === n ? 'selected' : ''} onClick={() => set('weight',n)}>{n}%</button>)}</div><input className="weight-range" type="range" min="25" max="200" step="25" value={Math.min(200,form.weight)} onChange={e => set('weight',Number(e.target.value))}/></div>
      <label className="form-label">Periodo <select value={form.period_id || ''} onChange={e => setForm(current => ({...current,period_id:e.target.value || undefined,period_override:Boolean(e.target.value)}))}><option value="">Automatico in base alla data</option>{data.periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="form-label">Descrizione <input value={form.description || ''} onChange={e => set('description',e.target.value)} placeholder="Es. Verifica sulle equazioni"/></label>
      <label className="form-label">Note <textarea rows={2} value={form.notes || ''} onChange={e => set('notes',e.target.value)} placeholder="Qualche dettaglio in più…"/></label>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Annulla</button><button type="submit" className="btn btn-primary" disabled={saving}><Check size={17}/>{saving ? 'Salvataggio…' : grade ? 'Salva modifiche' : 'Registra voto'}</button></div>
      </>}
  </form></div>;
}

function SubjectModal({ subject, onClose, onSave }: { subject?: Subject; onClose: () => void; onSave: (data: Partial<Subject>, id?: string) => Promise<void> }) {
  useEscape(onClose);
  const [name, setName] = useState(subject?.name || ''); const [color, setColor] = useState(subject?.color || COLORS[0]); const [icon, setIcon] = useState(subject?.icon || 'book-open'); const [targetAverage, setTargetAverage] = useState(subject?.target_average?.toString() || ''); const [error, setError] = useState('');
  const choices = Object.keys(ICONS);
  const submit = async (e: FormEvent) => { e.preventDefault(); try { await onSave({name,color,icon,target_average: targetAverage ? Number(targetAverage) : null},subject?.id); } catch(e) { setError(e instanceof Error ? e.message : 'Errore nel salvataggio.'); } };
  return <div className="modal-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)onClose();}}><form className="modal-card subject-modal" role="dialog" aria-modal="true" aria-label="Materia" onSubmit={submit}><div className="modal-top"><div><h2>{subject ? 'Modifica materia' : 'Nuova materia'}</h2></div><div className="subject-modal-preview" style={{background:color}}><SubjectIcon name={icon} size={28}/></div><button type="button" className="modal-close" aria-label="Chiudi" onClick={onClose}><X size={20}/></button></div>
    <label className="form-label">Nome della materia<input required autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Es. Matematica"/></label>
    <label className="form-label">Media obiettivo (facoltativa)<input type="number" min="1" max="10" step="0.25" placeholder="Es. 8" value={targetAverage} onChange={e => setTargetAverage(e.target.value)}/><small>Serve per la barra di avanzamento.</small></label>
    <div className="form-label"><span>Colore</span><div className="color-picker">{COLORS.map(c => <button type="button" key={c} className={color===c?'selected':''} style={{background:c}} onClick={() => setColor(c)} aria-label={`Colore ${c}`}>{color===c && <Check size={16}/>}</button>)}<label className="custom-color">Personalizza<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label></div></div>
    <div className="form-label"><span>Icona</span><div className="icon-picker">{choices.map(key => <button type="button" key={key} className={icon===key?'selected':''} onClick={() => setIcon(key)}><SubjectIcon name={key} size={19}/></button>)}</div></div>
    {error && <div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Annulla</button><button type="submit" className="btn btn-primary"><Check size={17}/>{subject ? 'Salva materia' : 'Crea materia'}</button></div>
  </form></div>;
}
