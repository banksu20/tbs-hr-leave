import OverQuotaNotice from './OverQuotaNotice';
import {employeeData} from "@/lib/employeeData";
import EmployeeCancellations from "./EmployeeCancellations";
import { useState, useEffect, type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import liff from "@line/liff";
import { Skeleton } from "@/components/ui/skeleton";
import { Thermometer, Palmtree, CalendarDays, Users, Plus, ShieldCheck, GraduationCap, FileCheck2, Car, Clock3, MessageCircleHeart, History } from "lucide-react";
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
type Tone = { card: string; label: string; badge: string; track: string; stroke: string };

const tones: Record<'sick' | 'vacation' | 'personal', Tone> = {
  sick: { card: 'from-rose-50 border-rose-100 hover:border-rose-200', label: 'text-rose-600', badge: 'bg-rose-500', track: '#ffe4e6', stroke: '#f43f5e' },
  vacation: { card: 'from-sky-50 border-sky-100 hover:border-sky-200', label: 'text-sky-600', badge: 'bg-sky-500', track: '#e0f2fe', stroke: '#0ea5e9' },
  personal: { card: 'from-amber-50 border-amber-100 hover:border-amber-200', label: 'text-amber-600', badge: 'bg-amber-500', track: '#fef3c7', stroke: '#f59e0b' },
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

function BalanceCard({ label, Icon, tone, loading, configured, unlimited, remaining, total, th, onClick }: {
  label: string; Icon: ComponentType<{ className?: string }>; tone: Tone; loading: boolean; configured: boolean; unlimited: boolean;
  remaining: number | null | undefined; total: number | null | undefined; th: boolean; onClick: () => void;
}) {
  const known = configured && !unlimited && remaining !== null && remaining !== undefined && total !== null && total !== undefined && total > 0;
  const left = known ? Math.max(Number(remaining), 0) : 0;
  const empty = known && left <= 0;
  const share = known ? Math.min(1, left / Number(total)) : unlimited ? 1 : 0;
  return (
    <button type="button" onClick={onClick} aria-label={`${label} · ${th ? 'ขอลา' : 'Request'}`} className={`relative flex flex-col rounded-2xl border bg-linear-to-b/srgb to-white p-2.5 text-left shadow-xs transition active:scale-[0.97] ${tone.card}`}>
      <span className={`flex items-center gap-1 text-[11px] font-bold ${tone.label}`}><Icon className="h-3.5 w-3.5" />{label}</span>
      <span className="mt-1 flex items-baseline gap-1 leading-none">
        {loading ? <Skeleton className="h-6 w-8" /> : <span className={`text-2xl font-extrabold ${empty ? 'text-rose-500' : 'text-slate-900'}`}>{!configured ? '—' : unlimited ? '∞' : known ? left : '—'}</span>}
        {!loading && known && <span className="text-[10px] font-semibold text-slate-400">/{total}</span>}
      </span>
      <span className="mt-1.5 h-1 overflow-hidden rounded-full" style={{ background: tone.track }}><span className="block h-full rounded-full transition-all duration-700" style={{ width: `${loading ? 0 : share * 100}%`, background: tone.stroke }} /></span>
      <span className={`mt-2 inline-flex items-center justify-center gap-0.5 rounded-full py-1 text-[10px] font-bold text-white ${tone.badge}`}><Plus className="h-3 w-3" strokeWidth={3} />{th ? 'ขอลา' : 'Request'}</span>
      <OverQuotaNotice remaining={remaining} configured={configured} unlimited={unlimited} loading={loading} language={th ? 'th' : 'en'} />
    </button>
  );
}

type TileProps = { Icon: ComponentType<{ className?: string }>; label: string; sub: string; icon: string; onClick: () => void; badge?: number; live?: boolean; dark?: boolean; alert?: boolean };
function Tile({ Icon, label, sub, icon, onClick, badge, live, dark, alert }: TileProps) {
  return (
    <button type="button" onClick={onClick} className={`relative flex min-w-0 flex-col items-start rounded-2xl border p-2.5 text-left shadow-xs transition active:scale-[0.96] ${dark ? 'border-slate-900 bg-slate-900' : alert ? 'border-amber-200 bg-amber-50' : 'border-slate-100 bg-white'}`}>
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${icon}`}><Icon className="h-[18px] w-[18px]" /></span>
      <span className={`mt-1.5 line-clamp-1 text-[13px] leading-tight font-bold ${dark ? 'text-white' : 'text-slate-800'}`}>{label}</span>
      <span className={`mt-0.5 flex w-full items-center gap-1 text-[10px] leading-tight font-medium ${dark ? 'text-slate-400' : alert ? 'text-amber-700' : 'text-slate-500'}`}>
        {live && <span className="relative flex h-1.5 w-1.5 shrink-0"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" /></span>}
        <span className="truncate">{sub}</span>
      </span>
      {!!badge && <span className="absolute top-2 right-2 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{badge}</span>}
    </button>
  );
}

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
  const tiles: (TileProps & { key: string })[] = [
    { key: 'holidays', Icon: CalendarDays, label: th ? 'วันหยุด' : 'Holidays', sub: !holidays ? '' : nextHoliday ? (th ? `ถัดไป ${nextDay}` : `Next ${nextDay}`) : (th ? 'หมดแล้วปีนี้' : 'None left'), icon: 'bg-emerald-50 text-emerald-600', onClick: () => setShowHolidaysModal(true) },
    { key: 'team', Icon: Users, label: th ? 'ปฏิทินทีม' : 'Team', sub: teamLine, icon: 'bg-indigo-50 text-indigo-600', onClick: () => setShowTeamCalendar(true) },
    { key: 'leave', Icon: History, label: th ? 'การลาของฉัน' : 'My leave', sub: th ? 'ประวัติ · ยกเลิก' : 'History · cancel', icon: 'bg-amber-50 text-amber-600', onClick: () => setShowLeave(true) },
    ...(isIntern ? [{ key: 'uni', Icon: GraduationCap, label: th ? 'กิจกรรม ม.' : 'University', sub: th ? 'ขอลาไปมหาวิทยาลัย' : 'Request a day', icon: 'bg-violet-50 text-violet-600', onClick: () => navigate('/leave-request?type=university') }] : []),
    { key: 'sops', Icon: FileCheck2, label: th ? 'ระเบียบ' : 'SOPs', sub: sopPending ? (th ? `รอยอมรับ ${sopPending}` : `${sopPending} to accept`) : (th ? 'อ่านแล้วครบ' : 'All read'), icon: sopPending ? 'bg-amber-100 text-amber-700' : 'bg-cyan-50 text-cyan-600', alert: !!sopPending, badge: sopPending ?? 0, onClick: () => navigate('/sops') },
    ...(attendance ? [{ key: 'clock', Icon: Clock3, label: th ? 'ลงเวลา' : 'Clock in', sub: attendance.open ? (th ? `ตั้งแต่ ${clock(attendance.open)}` : `Since ${clock(attendance.open)}`) : attendance.workToday ? (th ? 'ยังไม่ลงเวลา' : 'Not clocked in') : (th ? 'วันเข้าออฟฟิศ' : 'Office day'), live: !!attendance.open, icon: attendance.open ? 'bg-emerald-500 text-white' : 'bg-emerald-50 text-emerald-600', onClick: () => navigate('/attendance') }] : []),
    ...(travel?.configured ? [{ key: 'travel', Icon: Car, label: th ? 'ค่าเดินทาง' : 'Travel', sub: travel.open ? (th ? 'กำลังเดินทาง' : 'Trip open') : travel.paper ? (th ? `ส่งใบเสร็จ ${travel.paper}` : `${travel.paper} receipts due`) : travel.trips ? `฿${money(travel.total)}` : (th ? 'ไปพบลูกค้า' : 'Client visits'), live: travel.open, alert: !!travel.paper, badge: travel.paper, icon: 'bg-linear-to-br/srgb from-sky-500 to-indigo-600 text-white', onClick: () => navigate('/travel') }] : []),
    ...(voice ? [{ key: 'voice', Icon: MessageCircleHeart, label: th ? 'เสียงของคุณ' : 'Your voice', sub: voice.replies ? (th ? `HR ตอบ ${voice.replies}` : `${voice.replies} new repl${voice.replies > 1 ? 'ies' : 'y'}`) : voice.surveys ? (th ? `แบบสอบถาม ${voice.surveys}` : `${voice.surveys} survey${voice.surveys > 1 ? 's' : ''}`) : (th ? 'ส่งความเห็น' : 'Feedback'), badge: voice.surveys + voice.replies, icon: 'bg-linear-to-br/srgb from-violet-500 to-indigo-600 text-white', onClick: () => navigate('/voice') }] : []),
    ...(isCeo ? [{ key: 'ceo', Icon: ShieldCheck, label: th ? 'หลังบ้าน' : 'CEO', sub: th ? 'อนุมัติและจัดการ' : 'Approvals', dark: true, icon: 'bg-amber-400/15 text-amber-400', onClick: () => navigate('/ceo') }] : []),
  ];

  return (
    <div className="min-h-dvh bg-slate-50 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="relative overflow-hidden rounded-b-[1.75rem] bg-linear-to-br/srgb from-sky-500 via-sky-600 to-indigo-600 px-5 pt-5 pb-14 text-white">
        <div className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3 pr-14 md:mx-auto md:max-w-2xl">
          <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/20 text-base font-bold ring-2 ring-white/40">
            {pictureUrl && !pictureFailed
              ? <img src={pictureUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setPictureFailed(true)} />
              : initials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-sky-100">{greeting}</p>
            <h1 className="truncate text-xl leading-tight font-extrabold">{registeredName ? firstName : <Skeleton className="h-6 w-28 bg-white/30" />}</h1>
          </div>
        </div>
      </header>

      <main className="relative -mt-10 flex w-full flex-col gap-3 px-4 md:mx-auto md:max-w-2xl">
        <section className="rounded-3xl border border-slate-100 bg-white p-3 shadow-md shadow-slate-200/60">
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h2 className="text-[13px] font-bold text-slate-800">{th ? 'วันลาคงเหลือ' : 'Leave left'}</h2>
            <span className="text-[11px] font-medium text-slate-400">{isIntern ? (th ? 'ตลอดการฝึกงาน' : 'Whole internship') : th ? `ปี ${year + 543}` : year}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {balances.map(b => (
              <BalanceCard key={b.key} label={b.label} Icon={b.Icon} tone={tones[b.key]} loading={isQuotaLoading} configured={policyConfigured} unlimited={unlimitedLeave}
                remaining={b.remaining} total={b.total} th={th} onClick={() => navigate(`/leave-request?type=${b.key}`)} />
            ))}
          </div>
        </section>

        <nav className="grid grid-cols-3 gap-2">
          {tiles.map(({ key, ...tile }) => <Tile key={key} {...tile} />)}
        </nav>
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
