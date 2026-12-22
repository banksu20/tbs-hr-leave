import type {VercelRequest,VercelResponse} from './_lib/platform.js';
import assess from './_handlers/assess.js';
import attendance from './_handlers/attendance.js';
import office from './_handlers/office.js';
import companyHolidays from './_handlers/company-holidays.js';
import emailDecision from './_handlers/email-decision.js';
import employeeRequest from './_handlers/employee-request.js';
import internDecision from './_handlers/intern-decision.js';
import internTerms from './_handlers/intern-terms.js';
import leaveEvidence from './_handlers/leave-evidence.js';
import leavePolicy from './_handlers/leave-policy.js';
import employeeData from './_handlers/employee-data.js';
import registration from './_handlers/registration.js';
import sop from './_handlers/sop.js';
import hrAdmin from './_handlers/hr-admin.js';
import travel from './_handlers/travel.js';
import travelReview from './_handlers/travel-review.js';
import voice from './_handlers/voice.js';
import {json} from './_lib/http.js';
const handlers:Record<string,(req:VercelRequest,res:VercelResponse)=>Promise<unknown>>={
 'email-decision':emailDecision,'employee-data':employeeData,'company-holidays':companyHolidays,'employee-request':employeeRequest,
 'intern-decision':internDecision,'intern-terms':internTerms,
 'leave-evidence':leaveEvidence,'leave-policy':leavePolicy,registration,sop,'hr-admin':hrAdmin,travel,'travel-review':travelReview,attendance,office,voice,assess,
};
export default async function handler(req:VercelRequest,res:VercelResponse){
 const name=new URL(req.url??'','https://local.invalid').pathname.match(/^\/api\/([a-z-]+)\/?$/)?.[1];
 const route=name&&Object.hasOwn(handlers,name)?handlers[name]:undefined;
 if(!route)return json(res,404,{error:'Endpoint not found'});
 return route(req,res);
}
