import {useDashboardText} from "@/hooks/useDashboardText";
import { useQuery } from '@tanstack/react-query';
import { BarChart3, CheckCircle2, FileSpreadsheet, History, Users, UserPlus } from 'lucide-react';

const tabs = [
  { id: 'overview', label: 'Overview', Icon: BarChart3 },
  { id: 'pending', label: 'Approvals', Icon: CheckCircle2 },
  { id: 'manage', label: 'Manage interns', Icon: Users },
  { id: 'records', label: 'Sheet', Icon: FileSpreadsheet },
  { id: 'registrations', label: 'Registrations', Icon: UserPlus },
  { id: 'history', label: 'History', Icon: History },
];

export default function InternNavigation({ tab, onChange, pendingCount = 0 }: { tab: string; onChange: (tab: string) => void; pendingCount?: number }) {
 const dt = useDashboardText();

  const registrations = useQuery({
    queryKey: ['intern-registration-count'],
    queryFn: async () => {
      const response = await fetch('/api/registration?review=1', { cache: 'no-store' });
      if (!response.ok) throw new Error('Unable to load registration count');
      const body = await response.json();
      return body.registrations.filter((row: { employment_type: string }) => row.employment_type === 'intern').length as number;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const cancellations = useQuery({
    queryKey: ['cancellations', 'intern'],
    queryFn: async () => {
      const response = await fetch('/api/cancellations?view=boss&cohort=intern', { cache: 'no-store' });
      if (!response.ok) throw new Error('Unable to load pending cancellations');
      return (await response.json()).requests as { id: number }[];
    },
    refetchInterval: 30_000,
  });
  const approvalCount = pendingCount + (cancellations.data?.length ?? 0);
  const count = registrations.data ?? 0;
  const buttonClass = 'flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300';

  return <nav aria-label={dt("Intern dashboard views")} className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 rounded-3xl bg-white p-2 shadow-sm ring-1 ring-slate-100">
    {tabs.map(({ id, label, Icon }) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => onChange(id)} className={`${buttonClass} ${tab === id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}><Icon aria-hidden="true" className="hidden h-4 w-4 sm:block"/>{dt(label)}{id === 'pending' && approvalCount > 0 && <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-none text-white" aria-label={dt("{0} {1} awaiting approval", [approvalCount, approvalCount === 1 ? 'request' : 'requests'])} role="status">{approvalCount > 99 ? '99+' : approvalCount}</span>}{id === 'registrations' && count > 0 && <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-none text-white" aria-label={dt("{0} pending registrations", [count])}>{count}</span>}</button>)}
  </nav>;
}
