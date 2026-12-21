export interface LeaveBalance {year:number;type:string;unlimited:boolean;known:boolean;total:number|null;approved:number;pending:number;requested:number;available:number|null;allowed:boolean}
export interface LeavePolicy {ok:boolean;isIntern?:boolean;unlimited:boolean;balances:LeaveBalance[];annualBalances:LeaveBalance[];deadline:string|null;late:boolean;medicalCertificateRequired:boolean;selfRecorded?:boolean}
export function exceedsBalance(policy:LeavePolicy|null,type:string):boolean {
 return !!policy&&!policy.unlimited&&(type!=='sick'||policy.isIntern)&&policy.balances.some(b=>!b.allowed);
}
export function unsetLeaveYear(policy:LeavePolicy|null,type:string):number|null {
 if(!policy||policy.isIntern||!exceedsBalance(policy,type))return null;
 return policy.balances.find(b=>!b.known&&!b.allowed)?.year??null;
}
