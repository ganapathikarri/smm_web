import {useEffect,useState} from 'react';
import {apiRequest,unwrap} from '../api/http';
import {catalogApi,type ServiceDto,type InputDto,type PriceDto} from '../api/catalogApi';
import {inr,when} from '../api/customerApi';
import './provider.css';

type Item={id:string;name:string;category:string;rate:number;min:number;max:number};
type Route={service_id:number;remote_id:string;remote_name:string;max_rate:number;rate_unit:number;input_key:string;stale:boolean};
type Summary={enabled:boolean;configured:boolean;balance:number|null;synced:string|null;observed:string|null;items:Item[];routes:Route[];clicks:number;counts:{state:string;amount:number}[];issues:{order_number:string;reason:string;state:string}[];settled:{captured:number;provider_cost:number;margin:number}[]};
async function request<T>(path:string,body?:unknown){
 return unwrap<T>(await apiRequest('/api/v1/admin/provider'+path,body===undefined?{}:{method:'POST',body:JSON.stringify(body)}));
}
const errorText=(e:unknown)=>e instanceof Error?e.message:'Unable to load provider';
export async function getProviderSummary(query=''){
 const data=await request<Summary>('?q='+encodeURIComponent(query));
 if(!data || ![data.items,data.routes,data.settled,data.counts,data.issues].every(Array.isArray)) throw new Error('Invalid provider response');
 return data;
}

export function isStale(route:Route){
 return Number(route.stale)===1 || String(route.stale)==='true';
}

type MappingProps={refreshKey:number;onInputs:(id:number)=>void;onSaved?:()=>void};
export function MappingWorkspace({refreshKey,onInputs,onSaved}:MappingProps){
 const [services,setServices]=useState<ServiceDto[]>();
 const [failed,fail]=useState(false);
 const [retry,reload]=useState(0);
 useEffect(()=>{
  let active=true;
  fail(false);
  catalogApi.services().then(all=>{if(active)setServices(all.filter(s=>s.status!=='RETIRED'))})
   .catch(()=>{if(active)fail(true)});
  return ()=>{active=false};
 },[refreshKey,retry]);
 if(failed)return <div role="alert" className="panel49">Services unavailable. <button onClick={()=>reload(n=>n+1)}>Retry</button></div>;
 if(!services)return <p role="status">Loading local services…</p>;
 return <ProviderPanel services={services} expanded onInputs={onInputs} onSaved={onSaved} refreshKey={refreshKey}/>;
}

export function ProviderPanel({services,openOrder,expanded,onInputs,onSaved,refreshKey}:{services?:ServiceDto[],openOrder?:(n:string)=>void;expanded?:boolean;onInputs?:(id:number)=>void;onSaved?:()=>void;refreshKey?:number}){
 const [group,setGroup]=useState('All');
 const [fieldStatus,fieldState]=useState<'loading'|'ready'|'failed'>('loading');
 const [retryFields,retry]=useState(0);
 const [searching,wait]=useState(true);
 const [summary,set]=useState<Summary>(),[err,error]=useState(''),[note,notify]=useState('');
 const [query,search]=useState(''),[version,bump]=useState(0),[busy,working]=useState(false);
 const [id,choose]=useState(''),[key,map]=useState(''),[remote,select]=useState(''),[unit,basis]=useState(''),[approved,approve]=useState(false);
 const [fields,inputs]=useState<InputDto[]>([]),[price,pricing]=useState<PriceDto>();
 useEffect(()=>{
  let active=true;
  wait(true);
  const timer=setTimeout(()=>getProviderSummary(query).then(v=>{
   if(active){set(v);approve(false);error('')}
  }).catch(e=>{if(active){set(undefined);approve(false);error(errorText(e))}}).finally(()=>{if(active)wait(false)}),query?250:0);
  return ()=>{active=false;clearTimeout(timer)};
 },[query,version,refreshKey]);
 useEffect(()=>{
  let active=true;fieldState('loading');inputs([]);pricing(undefined);map('');select('');approve(false);basis('');
  if(id)Promise.all([catalogApi.inputs(Number(id)),catalogApi.prices(Number(id))]).then(([a,p])=>{
    if(active){fieldState('ready');inputs(a.filter(i=>i.inputType==='URL'&&i.required&&i.active));pricing(p.find(i=>!i.effectiveTo))}
  }).catch(()=>{if(active)fieldState('failed')});
  return ()=>{active=false};
 },[id,retryFields]);
 const options=services?.filter(s=>{
  const r=summary?.routes.find(row=>Number(row.service_id)===s.id);
  return group==='All'||group===(s.fulfilmentMode==='WHATSAPP'?'Enquiries':!r?'Manual':isStale(r)?'Review':'Mapped');
 });
 function changeService(next:string){
  choose(next);notify('');map('');select('');approve(false);basis('');search('');fieldState('loading');
 }
 const current=services?.find(s=>String(s.id)===id),route=summary?.routes.find(r=>String(r.service_id)===id);
 const item=summary?.items.find(i=>String(i.id)===remote);
 const contact=current?.fulfilmentMode==='WHATSAPP';
 async function save(mode:'sync'|'manual'|'auto'){
  if(busy)return;
  if(mode==='manual'&&!window.confirm('Stop forwarding future orders for this service?'))return;
  working(true);error('');notify('');
  try{
   if(mode==='sync')await request('/sync',{});
   else await request('/map/'+id,mode==='manual'?{remoteId:''}:{remoteId:remote,inputKey:key,maxRate:item?.rate,unit:Number(unit),approved});
   notify(mode==='sync'?'Catalogue refreshed':mode==='manual'?'Manual processing selected':'Mapping saved for new orders');
   setGroup('All');approve(false);bump(n=>n+1);onSaved?.();
  }catch(e){error(errorText(e))}finally{working(false)}
 }
 const totals=summary?.settled[0];
 return <section className="panel49">
 <header><div><small>ORDER AUTOMATION</small><h3>{services?'Service mapping':'Provider activity'}</h3></div>
 <button disabled={busy} onClick={()=>services?void save('sync'):bump(v=>v+1)}>{busy?'Updating…':services?'Sync provider services':'Refresh activity'}</button></header>
 {err&&<p role="alert">{err} <button onClick={()=>bump(n=>n+1)}>Refresh status</button></p>}
 {searching&&!summary&&<p>Loading provider…</p>}{note&&<p role="status">{note}</p>}
 {summary&&<>
 <div className="chips49"><span>{!summary.configured?'Key not configured':summary.enabled?'Dispatch enabled':'Dispatch off'}</span>
 <span>Balance {summary.balance==null?'unavailable':inr(summary.balance)}</span><span>{summary.routes.filter(r=>!isStale(r)).length} mapped</span><span>{summary.routes.filter(isStale).length} to review</span><span>{summary.clicks} WhatsApp clicks</span></div>
 {summary.synced&&<p>Last sync {when(summary.synced)} IST</p>}
 {!services&&<>
 <div className="chips49">{summary.counts.map(c=><span key={c.state}>{c.state} · {c.amount}</span>)}</div>
 {totals&&<p>Settled API orders · Captured {inr(totals.captured)} · Cost {inr(totals.provider_cost)} · Margin before fees {inr(totals.margin)}</p>}
 {summary.issues.length>0&&<strong>Needs attention</strong>}
 {summary.issues.map(i=><button key={i.order_number} onClick={()=>openOrder?.(i.order_number)}>{i.order_number} · {i.reason||'Over 24 hours'}</button>)}
 </>}
 {services&&<details open={expanded||undefined}><summary>Configure a service</summary>
 <div className="nh-filters">{['All','Mapped','Manual','Review','Enquiries'].map(f=><button key={f} type="button" disabled={busy} aria-pressed={group===f} onClick={()=>{if(group!==f){setGroup(f);changeService('')}}}>{f}</button>)}</div>
 <label>Local service<select disabled={busy} value={id} onChange={e=>changeService(e.target.value)}><option value="">{options?.length?'Select a service':'No services in this group'}</option>{options?.map(s=><option key={s.id} value={s.id}>{s.name} · {s.serviceCode} · {s.fulfilmentMode==='WHATSAPP'?'Enquiry only':summary.routes.some(r=>Number(r.service_id)===s.id&&isStale(r))?'Review':summary.routes.some(r=>Number(r.service_id)===s.id)?'Mapped':'Manual'}</option>)}</select></label>
 {current&&<>
 <div className="nh-serviceid"><strong>{current.name}</strong> · {current.serviceCode} · ID {current.id} · {current.status}</div>
 {route&&<p>Mapped to #{route.remote_id} · {route.remote_name} · {route.input_key} · {inr(route.max_rate)} / {route.rate_unit} {isStale(route)&&' · Review changes before forwarding'}</p>}
 {contact?<p>WhatsApp enquiries only. Checkout is disabled.</p>:current.status!=='ACTIVE'||!current.platformId?<p>Publish a platform-specific service to enable automatic fulfilment.</p>:<>
 {fieldStatus==='failed'?<p role="alert">Could not load service inputs or prices. <button onClick={()=>retry(n=>n+1)}>Retry</button></p>:fieldStatus==='loading'?<p>Loading inputs…</p>:!fields.length?<p className="nh-blocked">This service needs an active, required URL field. {onInputs&&<button onClick={()=>onInputs(current.id)}>Open service inputs</button>}</p>:null}
 <div className="fields49" onChangeCapture={e=>{if((e.target as HTMLInputElement).name!=='approve49')approve(false)}}>
 <label>Provider ID, category or name<input type="search" value={query} onChange={e=>{search(e.target.value);select('');wait(true);approve(false)}} placeholder="Search the synced catalogue"/></label>
 <label>Provider service · first 100 matches<select disabled={searching||busy} value={remote} onChange={e=>select(e.target.value)}><option value="">Select a Default service</option>{summary.items.map(p=><option key={p.id} value={p.id}>#{p.id} · {p.category} · {p.name}</option>)}</select></label>
 <label>Customer field sent as link<select value={key} onChange={e=>map(e.target.value)}><option value="">{fields.length?'Select public link':'Add a required URL input first'}</option>{fields.map(i=><option key={i.inputKey} value={i.inputKey}>{i.label} · {i.inputKey}</option>)}</select></label>
 <label>Verified supplier rate basis<select value={unit} onChange={e=>basis(e.target.value)}><option value="">Confirm rate basis</option><option value="1">Per unit</option><option value="1000">Per 1,000</option></select></label>
 {item&&<p>Provider rate ₹{item.rate} · Quantity {item.min}–{item.max}
 {price&&<> · Selling rate {inr(price.rateAmount)} {price.rateUnit}
 {unit&&price.rateUnit!=='FIXED'&&price.taxMode!=='INCLUSIVE'&&<> · Estimated margin per 1,000 before minimum charges and fees {inr(price.rateAmount*(price.rateUnit==='PER_1000'?1:1000)-item.rate*1000/Number(unit))}</>}</>}</p>}
 <label className="check49"><input name="approve49" type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>I verified platform policy, public link, provider service, pricing unit and customer data sharing.</label>
 <button disabled={searching||fieldStatus!=='ready'||!approved||!fields.some(f=>f.inputKey===key)||!item||!unit||busy} onClick={()=>save('auto')}>Save automatic mapping</button>
 </div></>}
 {route&&<button className="nh-manual" disabled={busy} onClick={()=>save('manual')}>Switch to manual</button>}
 </>}
 </details>}
 </>}
 </section>
}

type Job={state:string;reason?:string;remote_order?:string;remote_id:string;remaining?:number;charge?:number;refill_state?:string;cancel_requested?:boolean};
type Detail={job?:Job;route?:Route[];cancel:boolean;refill:boolean;events:{event_type:string;occurred_at:string}[]};
export function ProviderJob({number,status,changed,managed}:{number:string;status:string;changed:()=>void;managed:(value:boolean)=>void}){
 const [v,set]=useState<Detail>(),[msg,notice]=useState(''),[busy,lock]=useState(false),[version,bump]=useState(0);
 const url='/job/'+encodeURIComponent(number);
 useEffect(()=>{let active=true; request<Detail>(url).then(d=>{if(active){set(d);managed(!!d.job&&d.job.state!=='MANUAL')}}).catch(e=>{if(active)notice(errorText(e))});return()=>{active=false}},[url,version]);
 async function run(action:string,confirmText:string){
  if(busy||!window.confirm(number+' · '+confirmText))return;
  lock(true);managed(true);notice('');
  try{await request(url,{action,verified:true});notice('Request recorded. Refresh to check progress.');changed()}catch(e){notice(errorText(e))}finally{lock(false);bump(x=>x+1)}
 }
 const j=v?.job,route=v?.route?.[0];
 const cmd=(action:string,label:string,note:string)=><button disabled={busy} onClick={()=>run(action,note)}>{label}</button>;
 return <section className="panel49"><header><strong>Fulfilment · {j?.state??(v?'Manual':'Checking…')}</strong><button onClick={()=>bump(x=>x+1)}>Refresh</button></header>
 {msg&&<p role="status">{msg}</p>}
 {route&&['IN_PROGRESS','ACCEPTED','PENDING_ADMIN_REVIEW'].includes(status)&&<><p>#{route.remote_id} · {route.remote_name} · {route.input_key} · ₹{route.max_rate} per {route.rate_unit}</p>
 {cmd('legacy','Send to provider','I verified no prior execution, the customer consented to external processing and this is the correct link and price. Submit once?')}</>}
 {j&&<><p>Service #{j.remote_id} · Provider order {j.remote_order||'unconfirmed'} · Remaining {j.remaining??'—'} · Charge {j.charge==null?'—':inr(j.charge)} {j.reason} {j.refill_state&&' · Refill '+j.refill_state}</p>
 {j.remote_order&&['ACCEPTED','RUNNING','VERIFY'].includes(j.state)&&cmd('check','Check status','Schedule an immediate status check?')}
 {j.state==='VERIFY'&&j.reason==='CHECK_MAPPING_PRICE_OR_BALANCE'&&cmd('retry','Retry preflight','Recheck cost, link and balance before submitting?')}
 {['QUEUED','VERIFY'].includes(j.state)&&cmd('manual','Resolve manually','I reconciled external execution and charges. Stop tracking and take responsibility for manual settlement?')}
 {v.cancel&&!j.cancel_requested&&['ACCEPTED','RUNNING'].includes(j.state)&&cmd('cancel','Request cancellation','Request cancellation? Funds stay reserved until confirmed.')}
 {j.cancel_requested? <span>Cancellation requested</span>:null}
 {v.refill&&!j.refill_state&&j.state==='COMPLETED'&&cmd('refill','Request refill','Confirm refill eligibility and submit once?')}
 <details><summary>Provider history</summary>{v.events.map((e,i)=><p key={i}>{e.occurred_at} UTC · {e.event_type}</p>)}</details></>}
 </section>
}
