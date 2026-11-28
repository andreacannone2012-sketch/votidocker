import { useCallback, useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Atom, BarChart3, BookOpen, CalendarDays, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, Clock3, Coffee, Download, FileDown,
  FlaskConical, Globe, GraduationCap, Home, Landmark, Languages, Laptop, Lightbulb, Menu, MoreHorizontal,
  NotebookPen, Palette, Pencil, Plus, Search, Settings, ShieldCheck, Sparkles, Target, TestTube,
  Trash2, TrendingUp, Trophy, Upload, UserRound, X, Calculator, type LucideIcon
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, downloadFile } from './lib/api';
import { Mascot, MascotEyes } from './components/MascotEyes';
import { calculateAverage, formatAverage } from '../../shared/calculator';
import { APP_CONFIG } from '../../shared/config';
import type { AppSettings, Grade, GradeInput, Period, Profile, SchoolYear, Subject } from '../../shared/types';

const COLORS = ['#F36B5D','#F4B0C0','#65C6A7','#F3B449','#8580D8','#398DD7','#E99A64','#8AB6A5'];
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
function Loading() { return <div className="loading-screen"><div className="loading-orbit"><MascotEyes size="lg" /></div><p>Votì sta preparando tutto…</p></div>; }
function Empty({ title, text, action, onAction, expression = 'sleepy' }: { title: string; text: string; action?: string; onAction?: () => void; expression?: 'sleepy'|'curious'|'happy' }) {
  return <div className="empty-state"><Mascot expression={expression} size="lg" /><h3>{title}</h3><p>{text}</p>{action && onAction && <button className="btn btn-primary" onClick={onAction}><Plus size={17}/>{action}</button>}</div>;
}
function SectionTitle({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="section-title"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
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
  useEffect(() => { const media = window.matchMedia('(prefers-color-scheme: dark)'); const apply = () => { document.documentElement.dataset.theme = settings.theme === 'dark' || (settings.theme === 'system' && media.matches) ? 'dark' : 'light'; }; apply(); media.addEventListener?.('change', apply); return () => media.removeEventListener?.('change', apply); }, [settings.theme]);

  const appData: AppData = {
    subjects, grades, years, periods, profile, settings, stats, activeYear: years.find(y => y.id === yearId) || years.find(y => y.is_active),
    refresh, yearId, setYearId, openGrade: (grade) => setModal({ type: 'grade', grade }), openSubject: (subject) => setModal({ type: 'subject', subject }), notify
  };

  const saveGrade = async (input: GradeInput, id?: string) => {
    if (id) await api.updateGrade(id, input); else await api.createGrade(input);
    setModal({ type: null }); await refresh(); notify(id ? 'Voto aggiornato!' : 'Voto aggiunto! Bravissimo!');
  };
  const saveSubject = async (subject: Partial<Subject>, id?: string) => {
    if (id) await api.updateSubject(id, subject); else await api.createSubject(subject);
    setModal({ type: null }); await refresh(); notify(id ? 'Materia aggiornata!' : 'Materia creata!');
  };
  const deleteGrade = async (grade: Grade) => {
    if (!window.confirm(`Vuoi eliminare il voto ${grade.original_display_value} di ${grade.subject_name}?`)) return;
    await api.deleteGrade(grade.id); await refresh(); notify('Voto eliminato.');
  };

  if (loading) return <Loading />;
  const activeSection = location.pathname.startsWith('/materie') ? 'subjects' : location.pathname.startsWith('/statistiche') ? 'stats' : location.pathname.startsWith('/profilo') ? 'profile' : 'home';
  const nav = [
    { to: '/', label: 'Home', icon: Home, key: 'home' },
    { to: '/materie', label: 'Materie', icon: BookOpen, key: 'subjects' },
    { to: '/statistiche', label: 'Statistiche', icon: BarChart3, key: 'stats' },
    { to: '/profilo', label: 'Profilo', icon: UserRound, key: 'profile' }
  ];
  return <div className="app-shell">
    <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
      <Link to="/" className="brand" onClick={() => setMobileMenu(false)}><div className="brand-icon"><MascotEyes size="sm" interactive={false} /></div><span>{APP_CONFIG.name}<small>{APP_CONFIG.tagline}</small></span></Link>
      <div className="sidebar-label">IL TUO SPAZIO</div>
      <nav className="side-nav">
        {nav.slice(0,2).map(item => <Link key={item.key} to={item.to} onClick={() => setMobileMenu(false)} className={activeSection === item.key ? 'active' : ''}><item.icon size={19}/>{item.label}</Link>)}
        <button className="nav-add" onClick={() => { appData.openGrade(); setMobileMenu(false); }}><span><Plus size={20}/></span>Aggiungi voto</button>
        {nav.slice(2).map(item => <Link key={item.key} to={item.to} onClick={() => setMobileMenu(false)} className={activeSection === item.key ? 'active' : ''}><item.icon size={19}/>{item.label}</Link>)}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-mascot"><Mascot expression="happy" size="md" message="Un voto alla volta!" /></div>
      <Link to="/profilo" className="profile-mini"><div className="avatar-mini">{profile.name.slice(0,1).toUpperCase()}</div><span><b>{profile.name}</b><small>Il tuo profilo</small></span><MoreHorizontal size={19}/></Link>
    </aside>
    {mobileMenu && <button className="sidebar-scrim" aria-label="Chiudi menu" onClick={() => setMobileMenu(false)} />}
    <main className="main-area">
      <header className="topbar">
        <button className="icon-btn mobile-menu-btn" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Apri menu"><Menu size={21}/></button>
        <div className="topbar-greeting"><span className="topbar-dot"/> <span>Il tuo spazio scolastico</span></div>
        <div className="topbar-actions">
          <label className="year-select"><CalendarDays size={16}/><select aria-label="Anno scolastico" value={yearId} onChange={e => setYearId(e.target.value)}>{years.map(year => <option key={year.id} value={year.id}>{year.name}</option>)}</select><ChevronDown size={14}/></label>
          <button className="btn btn-primary top-add" onClick={() => appData.openGrade()}><Plus size={18}/> Aggiungi voto</button>
        </div>
      </header>
      <div className="page-content">
        <Routes>
          <Route path="/" element={<HomePage data={appData} onEditGrade={appData.openGrade} />} />
          <Route path="/materie" element={<SubjectsPage data={appData} />} />
          <Route path="/materie/:id" element={<SubjectDetailPage data={appData} onDelete={deleteGrade} />} />
          <Route path="/statistiche" element={<StatisticsPage data={appData} />} />
          <Route path="/profilo" element={<ProfilePage data={appData} onSave={async () => { await refresh(); notify('Impostazioni salvate!'); }} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <footer className="footer-note">Fatto con <span>♥</span> per tenere d’occhio i tuoi progressi.</footer>
    </main>
    <nav className="bottom-nav">
      <Link to="/" className={activeSection === 'home' ? 'active' : ''}><Home size={20}/><span>Home</span></Link>
      <Link to="/materie" className={activeSection === 'subjects' ? 'active' : ''}><BookOpen size={20}/><span>Materie</span></Link>
      <button className="bottom-add" onClick={() => appData.openGrade()}><Plus size={24}/></button>
      <Link to="/statistiche" className={activeSection === 'stats' ? 'active' : ''}><BarChart3 size={20}/><span>Statistiche</span></Link>
      <Link to="/profilo" className={activeSection === 'profile' ? 'active' : ''}><UserRound size={20}/><span>Profilo</span></Link>
    </nav>
    {modal.type === 'grade' && <GradeModal grade={modal.grade} data={appData} onClose={() => setModal({ type: null })} onSave={saveGrade} />}
    {modal.type === 'subject' && <SubjectModal subject={modal.subject} onClose={() => setModal({ type: null })} onSave={saveSubject} />}
    {toast && <div className="toast"><span><Check size={16}/></span>{toast}</div>}
  </div>;
}

function HomePage({ data, onEditGrade }: { data: AppData; onEditGrade: (grade?: Grade) => void }) {
  const { grades, subjects, stats, profile, activeYear } = data;
  const hasGrades = grades.length > 0;
  const average = stats?.average ?? null;
  const mood: 'happy'|'sleepy' = average !== null && average >= 7 ? 'happy' : 'sleepy';
  const subjectStats = new Map((stats?.subjects || []).map((s: any) => [s.id, s]));
  return <div className="dashboard-page">
    <section className="welcome-row"><div><div className="eyebrow">{activeYear?.name || 'ANNO SCOLASTICO'}</div><h1>Ciao, {profile.name.split(' ')[0]}! <span className="wave">✦</span></h1><p>Pronto a dare un'occhiata ai tuoi progressi?</p></div><Mascot expression={hasGrades ? mood : 'curious'} size="lg" message={hasGrades ? (average && average >= 8 ? 'Che risultati!' : 'Continua così!') : 'Da dove iniziamo?'} /></section>

    <section className="hero-grid">
      <div className="average-hero">
        <div className="hero-topline"><span className="hero-chip"><Sparkles size={14}/> LA TUA MEDIA</span><span className="hero-year">{activeYear?.name}</span></div>
        <div className="hero-middle"><div><div className="hero-average">{average === null ? '–' : formatAverage(average, data.settings.decimal_precision)}</div><div className="hero-caption">media generale</div></div><div className="hero-decoration"><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/><MascotEyes size="lg" expression={mood} interactive={false}/></div></div>
        <div className="hero-bottom"><div><b>{stats?.grade_count || 0}</b><span>voti registrati</span></div><div className="hero-divider"/><div><b>{subjects.length}</b><span>materie</span></div><div className="hero-sparkle">✦</div></div>
      </div>
      <div className="quick-stat-stack">
        <div className="quick-stat mint-stat"><span className="quick-icon"><TrendingUp size={19}/></span><div><small>Voti inseriti</small><strong>{stats?.grade_count || 0}</strong><em>nel tuo anno scolastico</em></div><ArrowUpRight size={18} className="quick-arrow"/></div>
        <div className="quick-stat yellow-stat"><span className="quick-icon"><Target size={19}/></span><div><small>Media obiettivo</small><strong>{data.settings.target_average ? formatAverage(data.settings.target_average) : 'Da impostare'}</strong><em>{data.settings.target_average ? 'continua a puntare in alto' : 'scegli il tuo traguardo'}</em></div><ArrowUpRight size={18} className="quick-arrow"/></div>
      </div>
    </section>

    <section className="content-section">
      <div className="section-heading"><div><span className="eyebrow">IL TUO ANDAMENTO</span><h2>Le tue materie <span className="heading-star">✳</span></h2></div><Link to="/materie" className="text-link">Tutte le materie <ArrowRight size={16}/></Link></div>
      {subjects.length === 0 ? <div className="soft-empty"><div className="soft-empty-copy"><span className="eyebrow">SI PARTE!</span><h3>Ancora nessuna materia?</h3><p>Creiamo il tuo spazio: puoi aggiungerle una alla volta oppure partire dai nostri suggerimenti.</p><div className="empty-actions"><button className="btn btn-primary" onClick={() => data.openSubject()}><Plus size={17}/> Crea materia</button><button className="btn btn-outline" onClick={async () => { await api.seedSubjects(); await data.refresh(); data.notify('Materie consigliate aggiunte!'); }}>Inizializza materie</button></div></div><Mascot expression="curious" size="lg"/></div> : <div className="subject-grid home-subject-grid">{subjects.slice(0,6).map(subject => {
        const detail: any = subjectStats.get(subject.id);
        const subjectAverage = detail?.average ?? null;
        const subjectGoal = detail?.target_average ?? subject.target_average ?? null;
        return <Link to={`/materie/${subject.id}`} key={subject.id} className="subject-card" style={{'--subject-color': subject.color} as CSSProperties & { '--subject-color': string }}>
          <div className="subject-card-top"><span className="subject-icon"><SubjectIcon name={subject.icon}/></span><span className="subject-dots"><MoreHorizontal size={18}/></span></div>
          <strong>{subject.name}</strong><div className="subject-card-bottom"><div><b>{subjectAverage === null ? '–' : formatAverage(subjectAverage, data.settings.decimal_precision)}</b><small>media</small></div><span className="grade-count-pill">{detail?.grade_count || 0} voti</span></div>
          <div className="subject-progress"><i style={{width: `${subjectAverage === null ? 0 : Math.max(0, Math.min(100, subjectAverage / (subjectGoal || 10) * 100))}%`}}/></div>{subjectGoal && <small className="subject-goal-note">Obiettivo {formatAverage(subjectGoal)} · {subjectAverage === null ? 'da iniziare' : `${Math.min(100, Math.round(subjectAverage / subjectGoal * 100))}%`}</small>}
        </Link>;
      })}</div>}
    </section>

    <section className="content-section recent-section">
      <div className="section-heading"><div><span className="eyebrow">APPENA REGISTRATI</span><h2>Ultimi voti <span className="heading-star yellow">✦</span></h2></div><button className="text-link button-link" onClick={() => onEditGrade()}><Plus size={16}/> Aggiungi voto</button></div>
      {!hasGrades ? <div className="recent-empty"><MascotEyes size="md" expression="sleepy"/><div><b>Il tuo diario è ancora tutto da scrivere.</b><p>Quando aggiungerai un voto, lo troverai qui!</p></div><button className="btn btn-primary btn-small" onClick={() => onEditGrade()}><Plus size={16}/> Primo voto</button></div> : <div className="grade-list">{grades.slice(0,5).map(grade => <button className="grade-row" key={grade.id} onClick={() => onEditGrade(grade)}>
        <GradeValue grade={grade}/><span className="grade-row-subject" style={{'--subject-color': grade.subject_color || '#F36B5D'} as CSSProperties & { '--subject-color': string }}><span className="grade-subject-dot"/>{grade.subject_name}</span><span className="grade-row-desc">{grade.description || grade.type}</span><span className="grade-row-date"><CalendarDays size={14}/>{formatDate(grade.date)}</span>{grade.weight !== 100 && <span className="weight-pill">{grade.weight}%</span>}<ChevronRight size={17} className="grade-row-arrow"/>
      </button>)}</div>}
    </section>
    <section className="nudge-card"><div className="nudge-icon"><Lightbulb size={22}/></div><div><b>Un piccolo consiglio</b><p>Registra i voti appena li ricevi: così la tua media sarà sempre aggiornata.</p></div><MascotEyes size="sm" expression="happy" interactive={false}/></section>
  </div>;
}

function SubjectsPage({ data }: { data: AppData }) {
  const [search, setSearch] = useState('');
  const list = data.subjects.filter(s => s.name.toLowerCase().includes(search.toLowerCase()));
  return <div className="page-stack"><SectionTitle eyebrow="TUTTE LE DISCIPLINE" title="Le tue materie" description="Ogni materia ha il suo spazio, i suoi voti e i suoi progressi." action={<button className="btn btn-primary" onClick={() => data.openSubject()}><Plus size={18}/> Nuova materia</button>}/>
    <div className="toolbar"><div className="search-box"><Search size={17}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca una materia…"/></div><button className="btn btn-outline" onClick={async () => { await api.seedSubjects(); await data.refresh(); data.notify('Materie consigliate aggiunte!'); }}><Sparkles size={16}/> Materie consigliate</button></div>
    {list.length === 0 ? <Empty title={search ? 'Nessun risultato' : 'Non hai ancora materie'} text={search ? 'Prova con un altro nome.' : 'Aggiungi le tue materie e inizia a registrare i voti.'} action={search ? undefined : 'Crea la prima materia'} onAction={() => data.openSubject()} expression="curious"/> : <div className="subject-grid subjects-page-grid">{list.map(subject => {
      const g = data.grades.filter(grade => grade.subject_id === subject.id);
      const avg = averageFor(g);
      return <div className="subject-card subject-card-large" key={subject.id} style={{'--subject-color': subject.color} as CSSProperties & { '--subject-color': string }}>
        <Link to={`/materie/${subject.id}`} className="subject-card-main"><div className="subject-card-top"><span className="subject-icon"><SubjectIcon name={subject.icon} size={22}/></span><span className="grade-count-pill">{g.length} voti</span></div><strong>{subject.name}</strong><div className="subject-card-bottom"><div><b>{formatAverage(avg, data.settings.decimal_precision)}</b><small>media</small></div><span className="card-view">Apri materia <ArrowRight size={14}/></span></div><div className="subject-progress"><i style={{width: `${avg === null ? 0 : Math.max(0, Math.min(100, avg.toNumber() / (subject.target_average || 10) * 100))}%`}}/></div>{subject.target_average && <small className="subject-goal-note">Obiettivo {formatAverage(subject.target_average)}</small>}</Link>
        <div className="subject-card-actions"><button onClick={() => data.openSubject(subject)} aria-label={`Modifica ${subject.name}`}><Pencil size={15}/></button><button onClick={async () => { try { await api.deleteSubject(subject.id); await data.refresh(); data.notify('Materia eliminata.'); } catch (error) { if (error instanceof Error && window.confirm(error.message)) { await api.deleteSubject(subject.id, true); await data.refresh(); data.notify('Materia e voti associati eliminati.'); } } }} aria-label={`Elimina ${subject.name}`}><Trash2 size={15}/></button></div>
      </div>;
    })}</div>}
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
    <div className="subject-detail-hero" style={{'--subject-color': subject.color} as CSSProperties & { '--subject-color': string }}><div className="detail-title-row"><span className="detail-subject-icon"><SubjectIcon name={subject.icon} size={30}/></span><div><span className="eyebrow">SCHEDA MATERIA</span><h1>{subject.name}</h1><p>Un passo alla volta, verso i tuoi obiettivi.</p></div><button className="detail-edit" onClick={() => data.openSubject(subject)}><Pencil size={16}/> Modifica</button></div><div className="detail-average-row"><div><small>MEDIA ATTUALE</small><strong>{formatAverage(average, data.settings.decimal_precision)}</strong></div><div className="detail-metrics"><div><b>{grades.length}</b><small>voti totali</small></div><div><b>{max === null ? '–' : formatAverage(max)}</b><small>voto più alto</small></div><div><b>{min === null ? '–' : formatAverage(min)}</b><small>voto più basso</small></div><div><b>{formatAverage(lastFiveAverage, data.settings.decimal_precision)}</b><small>ultimi 5 voti</small></div></div></div>{subject.target_average && <div className="subject-goal-detail"><div><span>OBIETTIVO PERSONALE</span><b>{formatAverage(subject.target_average)}</b></div><div className="subject-goal-track"><i style={{width:`${average === null ? 0 : Math.max(0,Math.min(100,average.toNumber()/subject.target_average*100))}%`}}/></div><small>{average === null ? 'Aggiungi il primo voto per iniziare' : average.gte(subject.target_average) ? 'Obiettivo raggiunto! Continua così.' : `Ti mancano ${formatAverage(subject.target_average - average.toNumber())} punti per raggiungerlo`}</small></div>}</div>
    <section className="detail-panel"><div className="section-heading"><div><span className="eyebrow">IL TUO PERCORSO</span><h2>Andamento dei voti</h2></div><button className="btn btn-primary btn-small" onClick={() => data.openGrade()}><Plus size={16}/> Aggiungi voto</button></div>
      {numeric.length ? <div className="chart-wrap detail-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={numeric.map(g => ({ date: formatDate(g.date), value: Number(g.numeric_value), original: g.original_display_value }))} margin={{top:10,right:12,left:-18,bottom:0}}><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#eee7df"/><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{fontSize:11,fill:'#9d918a'}}/><YAxis domain={[0,10]} tickLine={false} axisLine={false} tick={{fontSize:11,fill:'#9d918a'}}/><Tooltip contentStyle={{border:'0',borderRadius:14,boxShadow:'0 8px 24px #302b2a18'}} formatter={(v: any) => [formatAverage(v), 'Voto']}/><Line type="monotone" dataKey="value" stroke={subject.color} strokeWidth={3} dot={{r:4,strokeWidth:2,fill:'#fff'}} activeDot={{r:6}}/></LineChart></ResponsiveContainer></div> : <div className="chart-empty"><MascotEyes expression="curious" size="md"/><p>Quando avrai qualche voto, vedrai qui il tuo andamento.</p></div>}
    </section>
    <section className="detail-panel"><div className="section-heading"><div><span className="eyebrow">STORICO</span><h2>Tutti i voti</h2></div><div className="filters"><input aria-label="Dalla data" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}/><input aria-label="Alla data" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}/><select value={periodFilter} onChange={e => setPeriodFilter(e.target.value)}><option value="Tutti">Tutti i periodi</option>{data.periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option>Tutte</option>{typeNames.map(t => <option key={t}>{t}</option>)}</select></div></div>
      {grades.length ? <div className="grade-list detail-grade-list">{grades.map(g => <div className="grade-row detail-grade-row" key={g.id}><GradeValue grade={g}/><span className="grade-row-desc detail-desc">{g.description || g.type}</span><span className="grade-row-date"><CalendarDays size={14}/>{formatDate(g.date)}</span>{g.weight !== 100 && <span className="weight-pill">{g.weight}%</span>}<button className="row-action" onClick={() => data.openGrade(g)} aria-label="Modifica voto"><Pencil size={15}/></button><button className="row-action danger" onClick={() => onDelete(g)} aria-label="Elimina voto"><Trash2 size={15}/></button></div>)}</div> : <Empty title="Nessun voto con questi filtri" text="Aggiungi un voto oppure modifica i filtri." action="Aggiungi voto" onAction={() => data.openGrade()} expression="sleepy"/>}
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
  if (!stats || stats.grade_count === 0) return <div className="page-stack"><SectionTitle eyebrow="NUMERI E PROGRESSI" title="Le tue statistiche" description="Qui prende forma il tuo percorso, voto dopo voto."/><Empty title="I grafici aspettano i tuoi voti!" text="Quando registrerai le prime valutazioni, potrai vedere medie, confronti e andamento nel tempo." action="Aggiungi il primo voto" onAction={() => data.openGrade()} expression="curious"/></div>;
  return <div className="page-stack"><SectionTitle eyebrow="NUMERI E PROGRESSI" title="Le tue statistiche" description="Guarda quanto stai crescendo: ogni voto racconta un pezzo del tuo percorso."/>
    <div className="stat-summary-grid"><div className="stat-summary coral-summary"><span>MEDIA GENERALE</span><b>{formatAverage(stats.average, data.settings.decimal_precision)}</b><small>{stats.numeric_grade_count} voti numerici</small><MascotEyes size="md" expression="happy" interactive={false}/></div><div className="stat-summary"><span>VOTI REGISTRATI</span><b>{stats.grade_count}</b><small>in questo anno scolastico</small><span className="summary-icon mint-icon"><ClipboardList size={23}/></span></div><div className="stat-summary"><span>MATERIE</span><b>{stats.subject_count}</b><small>discipline monitorate</small><span className="summary-icon yellow-icon"><BookOpen size={23}/></span></div><div className="stat-summary"><span>MIGLIORE MATERIA</span><b className="summary-name">{best?.name || '–'}</b><small>{best ? `Media ${formatAverage(best.average)}` : 'Ancora da scoprire'}</small><span className="summary-icon purple-icon"><Trophy size={23}/></span></div><div className="stat-summary"><span>DA RAFFORZARE</span><b className="summary-name">{low?.name || '–'}</b><small>{low ? `Media ${formatAverage(low.average)}` : 'Ancora da scoprire'}</small><span className="summary-icon pink-icon"><Target size={23}/></span></div></div>
    <div className="charts-grid"><section className="chart-panel chart-wide"><div className="chart-heading"><div><span className="eyebrow">NEL TEMPO</span><h3>Andamento generale</h3></div><span className="chart-tag"><Activity size={14}/> Media mensile</span></div>{stats.trend.length > 1 ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><LineChart data={stats.trend} margin={{top:12,right:14,left:-18,bottom:0}}><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#eee7df"/><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{fontSize:11,fill:'#9d918a'}}/><YAxis domain={[0,10]} tickLine={false} axisLine={false} tick={{fontSize:11,fill:'#9d918a'}}/><Tooltip formatter={(v: any) => [formatAverage(v), 'Media']}/><Line type="monotone" dataKey="average" stroke="#F36B5D" strokeWidth={3} dot={{r:4,fill:'#fff',strokeWidth:2}} activeDot={{r:6}}/></LineChart></ResponsiveContainer></div> : <div className="chart-empty small"><p>Servono voti distribuiti su più mesi per mostrare l’andamento.</p></div>}</section>
      <section className="chart-panel"><div className="chart-heading"><div><span className="eyebrow">A CONFRONTO</span><h3>Medie per materia</h3></div></div>{stats.subjects.some((s: any) => s.average !== null) ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={stats.subjects.filter((s: any) => s.average !== null)} layout="vertical" margin={{top:4,right:12,left:4,bottom:0}}><CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#eee7df"/><XAxis type="number" domain={[0,10]} hide/><YAxis type="category" dataKey="name" width={90} tickLine={false} axisLine={false} tick={{fontSize:11,fill:'#726862'}}/><Tooltip formatter={(v: any) => [formatAverage(v), 'Media']}/><Bar dataKey="average" radius={[0,8,8,0]} barSize={17}>{stats.subjects.filter((s: any) => s.average !== null).map((s: any) => <Cell key={s.id} fill={s.color}/>)}</Bar></BarChart></ResponsiveContainer></div> : <div className="chart-empty"><p>Nessun voto numerico.</p></div>}</section>
      <section className="chart-panel"><div className="chart-heading"><div><span className="eyebrow">DISTRIBUZIONE</span><h3>Fasce di voto</h3></div></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={stats.distribution} dataKey="count" nameKey="name" innerRadius={55} outerRadius={82} paddingAngle={3}>{stats.distribution.map((_: any,i: number) => <Cell key={i} fill={COLORS[i]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div><div className="distribution-legend">{stats.distribution.map((d: any,i: number) => <span key={d.name}><i style={{background:COLORS[i]}}/>{d.name}<b>{d.count}</b></span>)}</div></section>
      <section className="chart-panel"><div className="chart-heading"><div><span className="eyebrow">TIPOLOGIA</span><h3>Media per prova</h3></div></div>{stats.byType.length ? <div className="type-stats">{stats.byType.map((t: any,i: number) => <div className="type-stat" key={t.type}><span className="type-color" style={{background:COLORS[i%COLORS.length]}}/><div><b>{t.type}</b><small>{t.count} valutazioni</small></div><strong>{formatAverage(t.average)}</strong></div>)}</div> : <div className="chart-empty"><p>Non ci sono ancora dati per tipologia.</p></div>}</section></div>
    {data.periods.length >= 2 && <section className="period-compare-panel"><div className="section-heading"><div><span className="eyebrow">GUARDA COME CAMBIANO LE COSE</span><h2>Confronta due periodi</h2></div><span className="compare-spark">✦</span></div><div className="period-pickers"><label>Primo periodo<select value={periodA} onChange={e => setPeriodA(e.target.value)}>{data.periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><span className="compare-vs">VS</span><label>Secondo periodo<select value={periodB} onChange={e => setPeriodB(e.target.value)}>{data.periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div><div className="period-compare-summary"><div><small>{data.periods.find(p => p.id === periodA)?.name || 'Primo periodo'}</small><strong>{formatAverage(periodAverageA, data.settings.decimal_precision)}</strong><em>{gradesA.length} voti</em></div><span className="compare-arrow"><ArrowRight size={19}/></span><div><small>{data.periods.find(p => p.id === periodB)?.name || 'Secondo periodo'}</small><strong>{formatAverage(periodAverageB, data.settings.decimal_precision)}</strong><em>{gradesB.length} voti</em></div><div className="period-difference"><small>DIFFERENZA</small><b>{periodAverageA && periodAverageB ? `${periodAverageB.minus(periodAverageA).gte(0) ? '+' : ''}${formatAverage(periodAverageB.minus(periodAverageA), data.settings.decimal_precision)}` : '–'}</b></div></div><div className="period-subject-table">{subjectPeriodStats.filter(x => x.a !== null || x.b !== null).map(s => <div key={s.subject}><span><i style={{background:s.color}}/>{s.subject}</span><b>{s.a === null ? '–' : formatAverage(s.a)}</b><ArrowRight size={13}/><b>{s.b === null ? '–' : formatAverage(s.b)}</b></div>)}</div></section>}
    <section className="simulator-panel"><div className="simulator-intro"><span className="simulator-icon"><Target size={24}/></span><span className="eyebrow">PIANIFICA IL PROSSIMO PASSO</span><h2>“Cosa mi serve?”</h2><p>Calcola quale voto dovresti prendere per raggiungere la media che desideri.</p><Mascot expression="curious" size="md"/></div><div className="simulator-form"><label>Materia<select value={simSubject} onChange={e => {setSimSubject(e.target.value);setSimResult(null);}}>{data.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><div className="sim-two"><label>Media desiderata<input type="number" min="1" max="10" step="0.25" value={target} onChange={e => setTarget(e.target.value)}/></label><label>Peso del prossimo voto<select value={weight} onChange={e => setWeight(Number(e.target.value))}>{[25,50,75,100,150,200].map(n => <option key={n} value={n}>{n}%</option>)}</select></label></div><button className="btn btn-primary" onClick={runSim} disabled={!simSubject || !target}>Calcola il voto necessario <ArrowRight size={17}/></button>{simError && <p className="sim-error">{simError}</p>}{simResult && <div className={`sim-result ${simResult.reachable ? 'reachable' : 'unreachable'}`}><div><small>TI SERVIREBBE</small><strong>{formatAverage(simResult.required)}</strong></div><p>{simResult.reachable ? 'Obiettivo alla portata! Con impegno e costanza puoi farcela.' : `Servirebbe un ${formatAverage(simResult.required)}: non è raggiungibile con un solo voto di questo peso. Prova ad aumentare il peso o pianifica più verifiche.`}</p><MascotEyes size="md" expression={simResult.reachable ? 'happy' : 'curious'}/></div>}</div></section>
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
  return <div className="page-stack"><SectionTitle eyebrow="IL TUO ACCOUNT PERSONALE" title="Profilo e impostazioni" description="Personalizza Votì come piace a te."/>
    <div className="profile-layout"><div className="profile-main">
      <section className="settings-card profile-card"><div className="profile-avatar" style={{background:accentColor}}><MascotEyes size="md" expression="happy" interactive={false}/></div><div className="profile-fields"><label>Come ti chiami?<input value={name} onChange={e => setName(e.target.value)} placeholder="Il tuo nome"/></label><p>Questo nome verrà usato nel saluto della Home.</p><div className="accent-picker"><span>Colore del profilo</span>{COLORS.slice(0,6).map(c=><button type="button" key={c} aria-label={`Colore profilo ${c}`} className={accentColor===c?'selected':''} style={{background:c}} onClick={()=>setAccentColor(c)}/>)}</div></div></section>
      <section className="settings-card"><div className="settings-heading"><span className="settings-icon pink-icon"><Palette size={19}/></span><div><h3>Aspetto</h3><p>Scegli il tema che preferisci.</p></div></div><div className="theme-options">{(['light','dark','system'] as const).map(t => <button key={t} className={`theme-option ${theme === t ? 'selected' : ''}`} onClick={() => setTheme(t)}><span className={`theme-preview ${t}`}><i/><i/><i/></span><b>{t === 'light' ? 'Chiaro' : t === 'dark' ? 'Scuro' : 'Sistema'}</b>{theme === t && <Check size={16}/>}</button>)}</div></section>
      <section className="settings-card"><div className="settings-heading"><span className="settings-icon yellow-icon"><Calculator size={19}/></span><div><h3>Regole dei voti</h3><p>Personalizza conversioni e precisione delle medie.</p></div></div><div className="rules-grid"><label>Voto con +<div className="input-suffix"><input type="number" step="0.05" min="0" max="1" value={plus} onChange={e => setPlus(e.target.value)}/><span>punti</span></div></label><label>Voto con −<div className="input-suffix"><input type="number" step="0.05" min="0" max="1" value={minus} onChange={e => setMinus(e.target.value)}/><span>punti in meno</span></div></label><label>Voto con ½<div className="input-suffix"><input type="number" step="0.05" min="0" max="1" value={half} onChange={e => setHalf(e.target.value)}/><span>punti</span></div></label><label>Decimali visualizzati<select value={precision} onChange={e => setPrecision(Number(e.target.value))}><option value={0}>0</option><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select></label><label>Media obiettivo<input type="number" min="1" max="10" step="0.25" placeholder="Es. 8" value={target} onChange={e => setTarget(e.target.value)}/></label></div><label className="full-label">Tipologie di voto <input value={typesText} onChange={e => setTypesText(e.target.value)} placeholder="Scritto, Orale, Pratico…"/><small>Separa le tipologie con una virgola.</small></label><div className="formula-note"><ShieldCheck size={17}/><span>La conversione iniziale resta <b>7− = 6,75</b>, <b>7+ = 7,25</b> e <b>7½ = 7,50</b>.</span></div></section>
      <section className="settings-card"><div className="settings-heading"><span className="settings-icon mint-icon"><CalendarDays size={19}/></span><div><h3>Anni scolastici e periodi</h3><p>Organizza lo storico secondo il tuo calendario.</p></div></div><div className="manage-row"><span><b>{data.years.length} anni scolastici</b><small>Attivo: {data.activeYear?.name || 'nessuno'}</small></span><button className="btn btn-outline btn-small" onClick={() => setShowYears(!showYears)}>Gestisci</button></div>{showYears && <div className="manage-details">{data.years.map(y => <div key={y.id} className="manage-item"><span>{y.name} {y.is_active ? <em>Attivo</em> : ''}</span><div className="manage-actions">{!y.is_active && <button onClick={async () => { await api.activateYear(y.id); data.setYearId(y.id); await data.refresh(); }}>Attiva</button>}<button onClick={async () => { const name=window.prompt('Nome dell’anno scolastico',y.name); if(name===null)return; const start_date=window.prompt('Data iniziale (AAAA-MM-GG)',y.start_date); if(start_date===null)return; const end_date=window.prompt('Data finale (AAAA-MM-GG)',y.end_date); if(end_date===null)return; await api.updateYear(y.id,{name,start_date,end_date}); await data.refresh(); data.notify('Anno scolastico aggiornato.'); }}>Modifica</button>{!y.is_active && <button onClick={async () => { if(!window.confirm(`Eliminare ${y.name} e tutti i suoi voti e periodi?`))return; await api.deleteYear(y.id); await data.refresh(); data.notify('Anno scolastico eliminato.'); }}>Elimina</button>}</div></div>)}<div className="inline-form"><input value={newYearName} onChange={e => setNewYearName(e.target.value)} placeholder="Nome anno"/><input type="date" value={yearStart} onChange={e => setYearStart(e.target.value)}/><input type="date" value={yearEnd} onChange={e => setYearEnd(e.target.value)}/><button className="btn btn-primary btn-small" onClick={async () => { await api.createYear({name:newYearName,start_date:yearStart,end_date:yearEnd,is_active:0}); await data.refresh(); }}>Aggiungi</button></div></div>}
        <div className="manage-row"><span><b>{data.periods.length} periodi</b><small>Associazione automatica in base alla data del voto</small></span><button className="btn btn-outline btn-small" onClick={() => setShowPeriods(!showPeriods)}>Gestisci</button></div>{showPeriods && <div className="manage-details">{data.periods.map(p => <div className="manage-item" key={p.id}><span>{p.name} <small>{formatDate(p.start_date)} – {formatDate(p.end_date)}</small></span><div className="manage-actions"><button onClick={async () => { const name=window.prompt('Nome del periodo',p.name); if(name===null)return; const start_date=window.prompt('Data iniziale (AAAA-MM-GG)',p.start_date); if(start_date===null)return; const end_date=window.prompt('Data finale (AAAA-MM-GG)',p.end_date); if(end_date===null)return; await api.updatePeriod(p.id,{name,start_date,end_date}); await data.refresh(); data.notify('Periodo aggiornato.'); }}>Modifica</button><button onClick={async () => { if(!window.confirm(`Eliminare il periodo “${p.name}”? I voti resteranno nello storico senza periodo.`))return; await api.deletePeriod(p.id); await data.refresh(); data.notify('Periodo eliminato.'); }}>Elimina</button></div></div>)}<div className="inline-form"><input value={periodName} onChange={e => setPeriodName(e.target.value)} placeholder="Nome periodo"/><input type="date" value={periodStart} onChange={e => setPeriodStart(e.target.value)}/><input type="date" value={periodEnd} onChange={e => setPeriodEnd(e.target.value)}/><button className="btn btn-primary btn-small" onClick={async () => { await api.createPeriod({school_year_id:data.yearId,name:periodName,start_date:periodStart,end_date:periodEnd}); await data.refresh(); }}>Aggiungi</button></div></div>}
      </section>
      <section className="settings-card"><div className="settings-heading"><span className="settings-icon purple-icon"><FileDown size={19}/></span><div><h3>Backup e ripristino</h3><p>I tuoi dati restano tuoi: esportali quando vuoi.</p></div></div><div className="backup-actions"><button className="backup-action" onClick={() => downloadFile('/api/backup')}><span><Download size={19}/></span><b>Backup completo JSON</b><small>Materie, voti, anni e impostazioni</small><ArrowRight size={17}/></button><button className="backup-action" onClick={() => downloadFile(`/api/export.csv?yearId=${data.yearId}`)}><span><FileDown size={19}/></span><b>Esporta voti CSV</b><small>Compatibile con Excel e Calc</small><ArrowRight size={17}/></button><label className="backup-action import-action"><span><Upload size={19}/></span><b>Ripristina da JSON</b><small>Importa un backup Votì esistente</small><ArrowRight size={17}/><input type="file" accept="application/json,.json" onChange={e => handleImport(e.target.files?.[0])}/></label></div></section>
      <div className="save-settings-row"><button className="btn btn-primary" onClick={save}><Check size={17}/> Salva le modifiche</button></div>
    </div><aside className="profile-aside"><div className="profile-aside-card"><Mascot expression="happy" size="lg"/><h3>Il tuo percorso, le tue regole.</h3><p>Votì tiene tutto in ordine, così puoi concentrarti sui tuoi progressi.</p></div><div className="privacy-note"><ShieldCheck size={18}/><div><b>I dati restano a casa tua</b><p>Votì salva tutto nel database locale del tuo server. Nessun account cloud necessario.</p></div></div></aside></div>
  </div>;
}

function GradeModal({ grade, data, onClose, onSave }: { grade?: Grade; data: AppData; onClose: () => void; onSave: (input: GradeInput, id?: string) => Promise<void> }) {
  const [form, setForm] = useState<GradeInput>(() => ({ ...gradeInputFrom(grade), school_year_id: grade?.school_year_id || data.yearId, weight: grade?.weight ?? data.settings.default_grade_weight }));
  const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const set = (key: keyof GradeInput, value: any) => setForm(current => ({ ...current, [key]: value }));
  const submit = async (e: FormEvent) => { e.preventDefault(); setSaving(true); setError(''); try { await onSave(form, grade?.id); } catch (e) { setError(e instanceof Error ? e.message : 'Non è stato possibile salvare il voto.'); } finally { setSaving(false); } };
  const presets = ['6','6+','7-','7','7+','7½','8','8+','9','10','Assente'];
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><form className="modal-card grade-modal" onSubmit={submit}><div className="modal-top"><div><span className="eyebrow">{grade ? 'AGGIORNA IL TUO DIARIO' : 'NUOVA VALUTAZIONE'}</span><h2>{grade ? 'Modifica voto' : 'Aggiungi un voto'}</h2><p>Un nuovo passo nel tuo percorso!</p></div><MascotEyes size="md" expression="curious"/><button type="button" className="modal-close" onClick={onClose}><X size={20}/></button></div>
    {data.subjects.length === 0 ? <div className="modal-no-subject"><MascotEyes size="md" expression="sleepy"/><p>Prima di aggiungere un voto, crea almeno una materia.</p><button type="button" className="btn btn-primary" onClick={() => {onClose();data.openSubject();}}>Crea materia</button></div> : <>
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
  const [name, setName] = useState(subject?.name || ''); const [color, setColor] = useState(subject?.color || COLORS[0]); const [icon, setIcon] = useState(subject?.icon || 'book-open'); const [targetAverage, setTargetAverage] = useState(subject?.target_average?.toString() || ''); const [error, setError] = useState('');
  const choices = Object.keys(ICONS);
  const submit = async (e: FormEvent) => { e.preventDefault(); try { await onSave({name,color,icon,target_average: targetAverage ? Number(targetAverage) : null},subject?.id); } catch(e) { setError(e instanceof Error ? e.message : 'Errore nel salvataggio.'); } };
  return <div className="modal-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)onClose();}}><form className="modal-card subject-modal" onSubmit={submit}><div className="modal-top"><div><span className="eyebrow">ORGANIZZA IL TUO DIARIO</span><h2>{subject ? 'Modifica materia' : 'Nuova materia'}</h2><p>Dai alla tua materia un po’ di personalità.</p></div><div className="subject-modal-preview" style={{background:color}}><SubjectIcon name={icon} size={28}/></div><button type="button" className="modal-close" onClick={onClose}><X size={20}/></button></div>
    <label className="form-label">Nome della materia<input required autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Es. Matematica"/></label>
    <label className="form-label">Media obiettivo (facoltativa)<input type="number" min="1" max="10" step="0.25" placeholder="Es. 8" value={targetAverage} onChange={e => setTargetAverage(e.target.value)}/><small>Votì mostrerà i tuoi progressi verso questo traguardo.</small></label>
    <div className="form-label"><span>Colore</span><div className="color-picker">{COLORS.map(c => <button type="button" key={c} className={color===c?'selected':''} style={{background:c}} onClick={() => setColor(c)} aria-label={`Colore ${c}`}>{color===c && <Check size={16}/>}</button>)}<label className="custom-color">Personalizza<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label></div></div>
    <div className="form-label"><span>Icona</span><div className="icon-picker">{choices.map(key => <button type="button" key={key} className={icon===key?'selected':''} onClick={() => setIcon(key)}><SubjectIcon name={key} size={19}/></button>)}</div></div>
    {error && <div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Annulla</button><button type="submit" className="btn btn-primary"><Check size={17}/>{subject ? 'Salva materia' : 'Crea materia'}</button></div>
  </form></div>;
}
