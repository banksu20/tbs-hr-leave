import OverQuotaNotice from './OverQuotaNotice';
import {employeeData} from "@/lib/employeeData";
import EmployeeCancellations from "./EmployeeCancellations";
import { useState, useEffect, type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import liff from "@line/liff";
import { Skeleton } from "@/components/ui/skeleton";
import { Thermometer, Palmtree, CalendarDays, Users, Plus, ShieldCheck, GraduationCap, FileCheck2, Car, Clock3, MessageCircleHeart, History, ChevronRight } from "lucide-react";
import { fetchSops } from "@/lib/sop";
import { loadTravel, money, monthSummary } from "@/lib/travel";
import { clock, loadAttendance } from "@/lib/attendance";
import { loadVoice } from "@/lib/voice";
import HolidaysModal from "./HolidaysModal";
import { useLeaveQuota } from "@/hooks/useLeaveQuota";
import { useLanguage } from "@/hooks/useLanguage";
import { useNotificationLanguage } from "@/hooks/useNotificationLanguage";
import TeamCalendar from "./TeamCalendar";
import { loadTeamMonth, savedTeamMonth, teamDepartments } from "@/lib/teamCalendar";
import { loadCompanyHolidays, savedCompanyHolidays, type CompanyHoliday } from "@/lib/companyHolidays";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const LIFF_ID = "2008617589-89gR1Y3Y";

type KnownProfile = { userId: string; displayName: string; pictureUrl?: string };
type KnownRegistration = { name: string; department: string };
type Tone = { label: string; chip: string; track: string; stroke: string };

const tones: Record<'sick' | 'vacation' | 'personal', Tone> = {
  sick: { label: 'text-rose-600', chip: 'bg-rose-50', track: '#ffe4e6', stroke: '#f43f5e' },
  vacation: { label: 'text-sky-600', chip: 'bg-sky-50', track: '#e0f2fe', stroke: '#0ea5e9' },
  personal: { label: 'text-amber-600', chip: 'bg-amber-50', track: '#fef3c7', stroke: '#f59e0b' },
};
const RING = 2 * Math.PI * 30;

const bangkokNow = () => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
};
const dayDiff = (from: string, to: string) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);

function splitName(registered: string | null) {
  const parts = (registered || "").split('|').map(p => p.trim().replace(/[()]/g, "")).filter(Boolean);
  if (parts.length >= 3) return { full: `${parts[0]} ${parts[1]}`, nick: parts[2] };
  if (parts.length === 2) return { full: parts[0], nick: parts[1] };
  return { full: parts[0] || "", nick: parts[0] || "" };
}

function BalanceRing({ label, tone, loading, configured, unlimited, remaining, total, th, onClick }: {
  label: string; tone: Tone; loading: boolean; configured: boolean; unlimited: boolean;
  remaining: number | null | undefined; total: number | null | undefined; th: boolean; onClick: () => void;
}) {
  const known = configured && !unlimited && remaining !== null && remaining !== undefined && total !== null && total !== undefined && total > 0;
  const left = known ? Math.max(Number(remaining), 0) : 0;
  const empty = known && left <= 0;
  const share = known ? Math.min(1, left / Number(total)) : unlimited ? 1 : 0;
  return (
    <button type="button" onClick={onClick} aria-label={`${label} · ${th ? 'ขอลา' : 'Request'}`} className="group flex flex-col items-center rounded-2xl py-1 transition active:scale-[0.96]">
      <span className="relative grid h-[72px] w-[72px] place-items-center">
        <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90">
          <circle cx="36" cy="36" r="30" fill="none" stroke={tone.track} strokeWidth="6" />
          <circle cx="36" cy="36" r="30" fill="none" stroke={tone.stroke} strokeWidth="6" strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING * (1 - (loading ? 0 : share))} />
        </svg>
        {loading ? <Skeleton className="h-6 w-8" /> : <span className="flex flex-col items-center leading-none">
          <span className={`text-[22px] font-extrabold ${empty ? 'text-rose-500' : 'text-slate-900'}`}>{!configured ? '—' : unlimited ? '∞' : known ? left : '—'}</span>
          {known && <span className="mt-0.5 text-[10px] font-semibold text-slate-400">/{total}</span>}
        </span>}
      </span>
      <span className="mt-1 text-xs font-bold text-slate-700">{label}</span>
      <span className={`mt-1 inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${tone.label} ${tone.chip}`}><Plus className="h-3 w-3" strokeWidth={3} />{th ? 'ขอลา' : 'Request'}</span>
      <OverQuotaNotice remaining={remaining} configured={configured} unlimited={unlimited} loading={loading} language={th ? 'th' : 'en'} />
    </button>
  );
}

type AppProps = { Icon: ComponentType<{ className?: string }>; label: string; icon: string; onClick: () => void; badge?: number; live?: boolean };
function AppIcon({ Icon, label, icon, onClick, badge, live }: AppProps) {
  return (
    <button type="button" onClick={onClick} className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl py-1 transition active:scale-[0.94]">
      <span className={`relative grid h-14 w-14 place-items-center rounded-[18px] shadow-sm ${icon}`}>
        <Icon className="h-6 w-6" />
        {live && <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full border-2 border-white bg-emerald-500" /></span>}
        {!!badge && <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-slate-50 bg-rose-500 px-1 text-[10px] font-bold text-white">{badge}</span>}
      </span>
      <span className="w-full truncate text-center text-[11px] leading-tight font-semibold text-slate-600">{label}</span>
    </button>
  );
}

type Note = { key: string; Icon: ComponentType<{ className?: string }>; text: string; dot: string; onClick: () => void };

const Dashboard = ({ employeePreview = false, profile, registration }: { employeePreview?: boolean; profile?: KnownProfile | null; registration?: KnownRegistration | null } = {}) => {
  const navigate = useNavigate();
  const [openOnLoad] = useState(() => new URLSearchParams(window.location.search).get("open"));
  const [showHolidaysModal, setShowHolidaysModal] = useState(openOnLoad === "holidays");
  const [showTeamCalendar, setShowTeamCalendar] = useState(openOnLoad === "team");
  const [showLeave, setShowLeave] = useState(openOnLoad === "leave");
  const [userId, setUserId] = useState<string | null>(profile?.userId ?? null);
  const [userName, setUserName] = useState<string>(profile?.displayName ?? "");
  const [pictureUrl, setPictureUrl] = useState<string | undefined>(profile?.pictureUrl);
  const [pictureFailed, setPictureFailed] = useState(false);
  const [registeredName, setRegisteredName] = useState<string | null>(registration?.name ?? null);
  const [userDept, setUserDept] = useState<string>(registration?.department ?? "");
  const now = bangkokNow();
  const year = Number(now.date.slice(0, 4));
  const [holidays, setHolidays] = useState<CompanyHoliday[] | null>(() => savedCompanyHolidays(year));
  const [offToday, setOffToday] = useState<number | null>(null);
  const [isIntern, setIsIntern] = useState(false);
  const [sopPending, setSopPending] = useState<number | null>(null);
  const [attendance, setAttendance] = useState<{ open: string | null; workToday: boolean } | null>(null);
  const [voice, setVoice] = useState<{ surveys: number; replies: number } | null>(null);
  const [travel, setTravel] = useState<{ open: boolean; configured: boolean; client: string; total: number; trips: number; paper: number } | null>(null);

  const { t, language } = useLanguage();
  const th = language === 'th';
  useNotificationLanguage(employeePreview ? null : userId);

  const { policyConfigured, unlimitedLeave, remainingDays, sickRemaining, annualTotal, sickTotal, personalRemaining, personalTotal, isLoading: isQuotaLoading, refetch: refreshQuota } = useLeaveQuota(userId);

  const Boom_userId = "Uc229f2377a2b8839adab478d92c0c26f";
  const cleanDept = userDept?.trim();
  const isTechTeam = cleanDept === "Web Developer" || cleanDept === "UX/UI Designer";
  const isCreativeTeam = userId === Boom_userId && (cleanDept === "Graphic" || cleanDept === "Content");
  const displayDeptName = isTechTeam ? "DEV & UX/UI" : isCreativeTeam ? "Graphic & Content" : cleanDept;
  const isCeo = !employeePreview && (userId === (import.meta.env.VITE_CEO_USER_ID || "Uc229f2377a2b8839adab478d92c0c26f") || import.meta.env.DEV);

  const { nick } = splitName(registeredName);
  const firstName = nick || userName || (th ? 'คุณ' : 'there');
  const greeting = now.hour < 12 ? (th ? 'สวัสดีตอนเช้า' : 'Good morning') : now.hour < 17 ? (th ? 'สวัสดีตอนบ่าย' : 'Good afternoon') : (th ? 'สวัสดีตอนเย็น' : 'Good evening');
  const initials = (firstName || '?').slice(0, 2).toUpperCase();

  useEffect(() => {
    if (employeePreview || !liff.getAccessToken()) return;
    let active = true;
    fetchSops().then(docs => { if (active) setSopPending(docs.filter(d => !d.acceptedAt).length); }).catch(() => undefined);
    loadAttendance().then(a => { if (active) setAttendance(a.eligible ? { open: a.open?.in ?? null, workToday: a.workToday } : null); }).catch(() => undefined);
    loadVoice().then(v => { if (active) setVoice(v.access ? { surveys: (v.surveys ?? []).filter(x => !x.mine).length, replies: (v.feedback ?? []).filter(f => f.reply && !f.seen).length } : null); }).catch(() => undefined);
    loadTravel().then(t => { if (active) setTravel(t.eligible ? { open: !!t.trip, configured: t.configured, client: t.trip?.stops.at(-1)?.clientName ?? '', ...monthSummary(t.recent) } : null); }).catch(() => undefined);
    return () => { active = false; };
  }, [employeePreview]);

  useEffect(() => { if (profile?.pictureUrl) { setPictureUrl(profile.pictureUrl); setPictureFailed(false); } }, [profile?.pictureUrl]);

  useEffect(() => {
    if (!userId) return;
    const key = `tbs_is_intern_${userId}`;
    try { if (localStorage.getItem(key) === '1') setIsIntern(true); } catch { void 0; }
    let active = true;
    const token = employeePreview ? 'preview' : liff.getAccessToken();
    if (!token) return;
    fetch('/api/leave-policy', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ type: 'sick', dates: [], daysPerDate: 1 }) })
      .then(r => r.ok ? r.json() : null)
      .then(result => {
        if (!active || !result?.ok) return;
        const intern = result.isIntern === true;
        setIsIntern(intern);
        try { if (intern) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch { void 0; }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [userId, employeePreview]);

  useEffect(() => {
    let active = true;
    loadCompanyHolidays(year).then(list => { if (active) setHolidays(list); }).catch(() => undefined);
    return () => { active = false; };
  }, [year]);

  useEffect(() => {
    if (!userDept || !userId) return;
    const departments = teamDepartments(userDept, userId);
    if (!departments.length) return;
    const today = bangkokNow().date;
    const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1;
    let active = true;
    const count = (data: Record<string, unknown[]>) => { if (active) setOffToday(Array.isArray(data[today]) ? data[today].length : 0); };
    const saved = savedTeamMonth(departments, y, m);
    if (saved) count(saved);
    const timer = window.setTimeout(() => { loadTeamMonth(departments, y, m).then(count).catch(() => undefined); }, 400);
    return () => { active = false; window.clearTimeout(timer); };
  }, [userDept, userId]);

  useEffect(() => {
    if (profile && registration) return;
    const initLiff = async () => {
      try {
        await liff.init({ liffId: LIFF_ID });
        if(!liff.isLoggedIn()){
          liff.login();
          return;
        }
        const lineProfile = await liff.getProfile();
        setUserId(lineProfile.userId);
        setUserName(lineProfile.displayName);
        setPictureUrl(lineProfile.pictureUrl);
        fetchRegisteredName();
      } catch (err) {
        console.error("LIFF error:", err);
      }
    };
    initLiff();
  }, [profile, registration]);

  const fetchRegisteredName = async () => {
    try {
      const data = await employeeData('check-user');
      if(data.found) {
        setRegisteredName(data.name);
        if (data.department) setUserDept(data.department);
      }
    } catch (err) {
      console.error("Error fetching registered name:", err);
    }
  };

  const nextHoliday = holidays?.find(h => h.date >= now.date);
  const teamLine = offToday === null ? (displayDeptName || (th ? 'ทีมของคุณ' : 'Your team')) : offToday === 0 ? (th ? 'ไม่มีใครลา' : 'All in today') : (th ? `วันนี้ลา ${offToday} คน` : `${offToday} off today`);

  const balances = [
    { key: 'sick' as const, label: th ? 'ลาป่วย' : 'Sick', Icon: Thermometer, remaining: sickRemaining, total: sickTotal },
    { key: 'vacation' as const, label: th ? 'พักร้อน' : 'Annual', Icon: Palmtree, remaining: remainingDays, total: annualTotal },
    { key: 'personal' as const, label: th ? 'ลากิจ' : 'Personal', Icon: CalendarDays, remaining: personalRemaining, total: personalTotal },
  ];

  const nextDay = nextHoliday ? new Date(nextHoliday.date + 'T12:00:00+07:00').toLocaleDateString(th ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }) : '';
  const apps: (AppProps & { key: string })[] = [
    { key: 'leave', Icon: History, label: th ? 'การลาของฉัน' : 'My leave', icon: 'bg-white text-amber-600', onClick: () => setShowLeave(true) },
    { key: 'team', Icon: Users, label: th ? 'ทีม' : 'Team', icon: 'bg-white text-indigo-600', onClick: () => setShowTeamCalendar(true) },
    { key: 'holidays', Icon: CalendarDays, label: th ? 'วันหยุด' : 'Holidays', icon: 'bg-white text-emerald-600', onClick: () => setShowHolidaysModal(true) },
    { key: 'sops', Icon: FileCheck2, label: th ? 'ระเบียบ' : 'SOPs', icon: 'bg-white text-cyan-600', badge: sopPending ?? 0, onClick: () => navigate('/sops') },
    ...(isIntern ? [{ key: 'uni', Icon: GraduationCap, label: th ? 'กิจกรรม ม.' : 'University', icon: 'bg-white text-violet-600', onClick: () => navigate('/leave-request?type=university') }] : []),
    ...(attendance ? [{ key: 'clock', Icon: Clock3, label: th ? 'ลงเวลา' : 'Clock in', live: !!attendance.open, icon: 'bg-linear-to-br/srgb from-emerald-400 to-teal-600 text-white', onClick: () => navigate('/attendance') }] : []),
    ...(travel?.configured ? [{ key: 'travel', Icon: Car, label: th ? 'ค่าเดินทาง' : 'Travel', live: travel.open, badge: travel.paper, icon: 'bg-linear-to-br/srgb from-sky-400 to-blue-600 text-white', onClick: () => navigate('/travel') }] : []),
    ...(voice ? [{ key: 'voice', Icon: MessageCircleHeart, label: th ? 'เสียงของคุณ' : 'Your voice', badge: voice.surveys + voice.replies, icon: 'bg-linear-to-br/srgb from-violet-500 to-fuchsia-500 text-white', onClick: () => navigate('/voice') }] : []),
    ...(isCeo ? [{ key: 'ceo', Icon: ShieldCheck, label: th ? 'หลังบ้าน' : 'CEO', icon: 'bg-slate-900 text-amber-400', onClick: () => navigate('/ceo') }] : []),
  ];

  const notes: Note[] = [
    ...(attendance?.open ? [{ key: 'clock', Icon: Clock3, dot: 'bg-emerald-100 text-emerald-600', text: th ? `ลงเวลาเข้าแล้ว ${clock(attendance.open)}` : `Clocked in at ${clock(attendance.open)}`, onClick: () => navigate('/attendance') }]
      : attendance?.workToday ? [{ key: 'clock', Icon: Clock3, dot: 'bg-emerald-100 text-emerald-600', text: th ? 'ยังไม่ได้ลงเวลาเข้างานวันนี้' : 'You have not clocked in today', onClick: () => navigate('/attendance') }] : []),
    ...(sopPending ? [{ key: 'sops', Icon: FileCheck2, dot: 'bg-amber-100 text-amber-600', text: th ? `มีระเบียบรอยอมรับ ${sopPending} ฉบับ` : `${sopPending} SOP${sopPending > 1 ? 's' : ''} to accept`, onClick: () => navigate('/sops') }] : []),
    ...(travel?.open ? [{ key: 'trip', Icon: Car, dot: 'bg-sky-100 text-sky-600', text: th ? 'กำลังเดินทางอยู่' : 'You have a trip open', onClick: () => navigate('/travel') }] : travel?.paper ? [{ key: 'trip', Icon: Car, dot: 'bg-sky-100 text-sky-600', text: th ? `ส่งใบเสร็จ ${travel.paper} ใบ` : `${travel.paper} receipt${travel.paper > 1 ? 's' : ''} to hand in`, onClick: () => navigate('/travel') }] : []),
    ...(voice?.replies ? [{ key: 'reply', Icon: MessageCircleHeart, dot: 'bg-violet-100 text-violet-600', text: th ? `HR ตอบความเห็นของคุณ` : 'HR replied to your feedback', onClick: () => navigate('/voice') }] : voice?.surveys ? [{ key: 'survey', Icon: MessageCircleHeart, dot: 'bg-violet-100 text-violet-600', text: th ? `มีแบบสอบถามสั้น ๆ ${voice.surveys} ชุด` : `${voice.surveys} short survey${voice.surveys > 1 ? 's' : ''} for you`, onClick: () => navigate('/voice') }] : []),
    { key: 'team', Icon: Users, dot: 'bg-indigo-100 text-indigo-600', text: offToday ? (th ? `วันนี้ทีมลา ${offToday} คน` : `${offToday} teammate${offToday > 1 ? 's' : ''} off today`) : (th ? 'วันนี้ทีมมาครบ' : 'Everyone in your team is in today'), onClick: () => setShowTeamCalendar(true) },
    ...(nextHoliday ? [{ key: 'holiday', Icon: CalendarDays, dot: 'bg-emerald-100 text-emerald-600', text: th ? `วันหยุดถัดไป ${nextDay} · ${nextHoliday.localName || nextHoliday.name}` : `Next holiday ${nextDay} · ${nextHoliday.name}`, onClick: () => setShowHolidaysModal(true) }] : []),
  ].slice(0, 3);

  return (
    <div className="min-h-dvh bg-[#f4f6fa] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="flex items-center gap-3 px-5 pt-4 pb-3 md:mx-auto md:max-w-2xl">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-slate-500">{greeting}</p>
          <h1 className="truncate text-2xl leading-tight font-extrabold tracking-tight text-slate-900">{registeredName ? firstName : <Skeleton className="h-7 w-28" />}</h1>
        </div>
        <div className="mr-12 grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-linear-to-br/srgb from-sky-400 to-indigo-500 text-sm font-bold text-white ring-2 ring-white shadow-sm">
          {pictureUrl && !pictureFailed
            ? <img src={pictureUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setPictureFailed(true)} />
            : initials}
        </div>
      </header>

      <main className="flex w-full flex-col gap-3.5 px-4 md:mx-auto md:max-w-2xl">
        <section className="rounded-[28px] bg-white px-3 pt-3.5 pb-3 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.18)]">
          <div className="mb-2 flex items-baseline justify-between px-2">
            <h2 className="text-sm font-bold text-slate-900">{th ? 'วันลาคงเหลือ' : 'Leave left'}</h2>
            <span className="text-xs font-medium text-slate-400">{isIntern ? (th ? 'ตลอดการฝึกงาน' : 'Whole internship') : th ? `ปี ${year + 543}` : year}</span>
          </div>
          <div className="grid grid-cols-3">
            {balances.map(b => (
              <BalanceRing key={b.key} label={b.label} tone={tones[b.key]} loading={isQuotaLoading} configured={policyConfigured} unlimited={unlimitedLeave}
                remaining={b.remaining} total={b.total} th={th} onClick={() => navigate(`/leave-request?type=${b.key}`)} />
            ))}
          </div>
        </section>

        <nav className="grid grid-cols-4 gap-x-2 gap-y-2.5 px-1">
          {apps.map(({ key, ...app }) => <AppIcon key={key} {...app} />)}
        </nav>

        <section className="rounded-[28px] bg-white p-2 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.12)]">
          <h2 className="px-3 pt-1.5 pb-1 text-sm font-bold text-slate-900">{th ? 'วันนี้' : 'Today'}</h2>
          {notes.map(n => (
            <button key={n.key} type="button" onClick={n.onClick} className="flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition active:bg-slate-50">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${n.dot}`}><n.Icon className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-700">{n.text}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
            </button>
          ))}
        </section>
      </main>

      <Dialog open={showTeamCalendar} onOpenChange={setShowTeamCalendar}>
        <DialogContent className="w-[90%] max-w-md rounded-2xl p-0 border-0 overflow-hidden bg-transparent shadow-none">
          <DialogTitle className="sr-only">{t('team_calendar')}</DialogTitle>
          {userDept ? <TeamCalendar department={userDept} userId={userId ?? undefined} /> : <div className="p-8 bg-white rounded-2xl text-center"><Skeleton className="w-full h-64" /></div>}
        </DialogContent>
      </Dialog>

      <Dialog open={showLeave} onOpenChange={setShowLeave}>
        <DialogContent className="inset-x-0 top-[8dvh] mx-auto max-h-[84dvh] w-[92%] max-w-md translate-x-0 translate-y-0 overflow-y-auto rounded-3xl border-0 p-0">
          <DialogTitle className="sr-only">{th ? 'การลาของฉัน' : 'My leave'}</DialogTitle>
          <EmployeeCancellations userId={userId} onChanged={refreshQuota} embedded />
        </DialogContent>
      </Dialog>

      <HolidaysModal open={showHolidaysModal} onOpenChange={setShowHolidaysModal} />
    </div>
  );
};

export default Dashboard;
