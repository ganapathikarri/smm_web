import {useState,useRef} from 'react';
import {ArrowRight,ChevronRight,ShoppingBag,CalendarPlus,Clock3,CheckCircle2,Workflow,Wallet,Inbox,ArrowUpRight,X} from 'lucide-react';
import {adminApi} from '../api/adminApi';
import {inr,when} from '../api/customerApi';
import {catalogApi} from '../api/catalogApi';
import {AdminOrderDetail,RequestState,useRemote} from './LiveOperations';
import {getProviderSummary,isStale,MappingWorkspace} from './Provider';

type Props={
 refreshKey:number;
 navigate:(page:'orders'|'wallet'|'mapping'|'policy',query?:string)=>void;
 onInputs:(id:number)=>void;
};
const count=(n?:number)=>n?.toLocaleString('en-IN')??'—';
const labels:Record<string,string>={PENDING_ADMIN_REVIEW:'Review',IN_PROGRESS:'In progress',ACCEPTED:'Accepted',COMPLETED:'Completed',PARTIALLY_COMPLETED:'Partial',FAILED:'Failed',CANCELLED:'Cancelled',REJECTED:'Rejected'};
function problem(state:{error:Error|null;reload:()=>void},section:string){
 return <RequestState error={state.error} context={section} onRetry={state.reload}/>;
}
export function AdminDashboardLive({navigate,refreshKey,onInputs}:Props){
 const [version,bump]=useState(0);
 const [picked,pick]=useState<string|null>(null);
 const [editor,edit]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null);
 const panel=useRef<HTMLDivElement>(null);
 const deps=[refreshKey,version];
 const orders=useRemote(adminApi.orderSummary,deps);
 const recent=useRemote(()=>adminApi.orders({page:0,size:5}),deps);
 const credits=useRemote(adminApi.topupSummary,deps);
 const provider=useRemote(()=>getProviderSummary(),deps);
 const services=useRemote(()=>catalogApi.services(),deps);
 const p=provider.data;
 const wallet=credits.data;
 const stats=orders.data;
 const routes=new Map(p?.routes.map(r=>[Number(r.service_id),r]));
 const catalog=services.data?.filter(s=>s.status!=='RETIRED')??[];
 const groups=[0,0,0,0];
 for(const s of catalog){
  const r=routes.get(s.id);
  groups[s.fulfilmentMode==='WHATSAPP'?3:!r?1:isStale(r)?2:0]++;
 }
 const colors=['#2563ec','#a7c8ff','#f4aa31','#19b49c'];
 let start=0;
 const ring=catalog.length?'conic-gradient('+groups.map((n,i)=>{
  const end=start+360*n/catalog.length;
  const part=colors[i]+' '+start+'deg '+end+'deg';start=end;return part;
 }).join(',')+')':'#e6edf6';
 const update=()=>bump(n=>n+1);
 function toggle(open:boolean){
  edit(open);
  requestAnimationFrame(()=>{
   const target=open?panel.current:trigger.current;
   target?.focus({preventScroll:true});target?.scrollIntoView({block:open?'start':'center'});
  });
 }
 const metrics=[
  {name:'Total orders',value:stats?.total,Icon:ShoppingBag,context:'All time'},
  {name:'New orders',value:stats?.today,Icon:CalendarPlus,context:'Today · IST'},
  {name:'In progress',value:stats?.inProgress,Icon:Clock3,context:'Active orders'},
  {name:'Completed',value:stats?.completed,Icon:CheckCircle2,context:'All time'}
 ];
 return <div className="nh-board">
  {orders.error?problem(orders,'Orders'):<section className="nh-kpis" aria-label="Order totals">
   {metrics.map(({name,value,Icon,context})=><div className="nh-tile" key={name}>
    <span><Icon size={18}/></span><h2>{name}</h2>
    <strong>{count(value)}</strong><small>{context}</small>
   </div>)}
  </section>}
  <div className="nh-split">
   <section className="nh-box nh-orders">
    <header><h2>Latest orders</h2><button onClick={()=>navigate('orders')}>View all <ArrowRight size={15}/></button></header>
    {recent.error?problem(recent,'Latest orders'):!recent.data?<p>Loading orders…</p>:!recent.data.items.length?<p>No orders yet.</p>:<>
    <div className="nh-row nh-caption"><span>Customer</span><span>Service</span><span>Amount</span><span>Status</span></div>
    {recent.data.items.map((o,i)=>{
     const name=o.displayName||'Customer';
     return <button key={o.orderNumber} className="nh-row" onClick={()=>pick(o.orderNumber)}>
      <span className="nh-person"><i className={'tone'+i}>{name.split(/\s+/).slice(0,2).map(t=>t[0]).join('').toUpperCase()}</i>
      <span><b>{name}</b><small>{when(o.submittedAt)}</small></span></span>
      <span className="nh-item">{o.serviceName}</span><strong>{inr(o.total)}</strong>
      <span className={'nh-state s'+o.status}>{labels[o.status]??o.status.replaceAll('_',' ')}</span><ChevronRight size={15}/>
     </button>
    })}
    </>}
   </section>
   <section className="nh-box nh-map">
    <header><h2>Service mapping</h2><button onClick={()=>navigate('mapping')} aria-label="Open mapping page"><ArrowUpRight size={19}/></button></header>
    {provider.error?problem(provider,'Provider'):services.error?problem(services,'Service list'):!p||!services.data?<p>Loading mappings…</p>:<>
     <div className="nh-distribution">
      <div className="nh-ring" style={{background:ring}}><div><strong>{count(catalog.length)}</strong><small>Services</small></div></div>
      <div className="nh-key">{['Mapped','Manual','Review','Enquiry only'].map((v,i)=><div key={v}><i style={{background:colors[i]}}/>{v}<b>{groups[i]}</b></div>)}</div>
     </div>
     <div className="nh-provider">
      <div><b>TopFollower</b><span className={p.configured&&p.enabled?'nh-on':''}>{!p.configured?'Not configured':p.enabled?'Dispatch on':'Dispatch off'}</span></div>
      <div>Provider balance <strong>{p.balance==null?'Unavailable':inr(p.balance)}</strong></div>
      {p.observed&&<small>Balance as of {when(p.observed)} IST</small>}
     </div>
    </>}
    <button ref={trigger} className="nh-cta" aria-expanded={editor} onClick={()=>toggle(!editor)}><Workflow size={17}/>{editor?'Close mapping':'Manage mappings'}<ArrowRight size={16}/></button>
   </section>
  </div>
  {editor&&<div ref={panel} tabIndex={-1} className="nh-editor">
    <button onClick={()=>toggle(false)}><X size={16}/> Close editor</button>
    <MappingWorkspace refreshKey={refreshKey} onSaved={provider.reload} onInputs={onInputs}/>
  </div>}
  <div className="nh-split">
   <section className="nh-box nh-wallet">
    <header><h2><Wallet size={19}/>Wallet top-ups</h2><button onClick={()=>navigate('wallet')}>View wallet <ArrowRight size={15}/></button></header>
    {credits.error?problem(credits,'Wallet credits'):<div className="nh-credit">
     <div>Credited · all time<b>{wallet?inr(wallet.totalCreditedAmount):'—'}</b></div>
     <div>Successful<b>{count(wallet?.creditedCount)}</b></div><div>Pending<b>{count(wallet?.pendingCount)}</b></div><div>Review<b>{count(wallet?.reviewCount)}</b></div>
    </div>}
   </section>
   <section className="nh-box nh-queue">
    <header><h2><Inbox size={19}/>Needs attention</h2></header>
    <button onClick={()=>navigate('orders','?status=PENDING_ADMIN_REVIEW')}>Orders awaiting review<b>{count(stats?.pendingReview)}</b><ChevronRight size={15}/></button>
    <button onClick={()=>navigate('orders')}>Provider issues<b>{count(p?.issues.length)}{p?.issues.length===50?'+':''}</b><ChevronRight size={15}/></button>
    <button onClick={()=>navigate('policy')}>Policy reviews<b>{services.data?catalog.filter(s=>s.policyStatus==='REVIEW_REQUIRED').length:'—'}</b><ChevronRight size={15}/></button>
   </section>
  </div>
  {picked&&<AdminOrderDetail number={picked} onClose={()=>pick(null)} onChanged={update}/>}
 </div>;
}
