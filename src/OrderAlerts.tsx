import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Bell,CheckCircle2,AlertCircle,X} from 'lucide-react';
import {apiRequest,unwrap} from './api/http';
import {customerApi} from './api/customerApi';
import './orderAlerts.css';

const titles={
 COMPLETED:'Order completed',PARTIALLY_COMPLETED:'Order partially completed',
 REJECTED:'Order rejected',CANCELLED:'Order cancelled',FAILED:'Order failed'
};
type Notice={id:string;number:string;service:string;status:keyof typeof titles;at:string};
export type OrderFeed={owner:string;now:string;items:Notice[]};
type Seen={shown:string[];read:string[]};
const empty=():Seen=>({shown:[],read:[]});
function load(key:string,fallback:Seen){
 try{
  const s=JSON.parse(localStorage.getItem(key)||'null');
  if(Array.isArray(s?.shown)&&Array.isArray(s?.read))return s as Seen;
 }catch{/* Private browsing may block storage. */}
 return fallback;
}
function save(key:string,s:Seen){
 try{localStorage.setItem(key,JSON.stringify(s))}catch{/* In-memory fallback. */}
}
const stamp=(n:Notice)=>n.id+'-'+n.status;
type Props={customer?:string;onChange:()=>void;openOrder:(number:string)=>void};
export default function OrderAlerts({customer,onChange,openOrder}:Props){
 const [items,setItems]=useState<Notice[]>([]),[seen,setSeen]=useState<Seen>(empty);
 const [popup,show]=useState<Notice[]>([]),[error,setError]=useState(false),[ready,setReady]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const key=useRef(''),memory=useRef<Seen>(empty()),changed=useRef(onChange);
 changed.current=onChange;
 const retry=useRef(()=>{});
 useEffect(()=>{
  let alive=true,busy=false,failures=0,last=0;
  let pollTimer=0,hideTimer=0;
  const controller=new AbortController();
  const poll=async(force=false)=>{
   if(!alive||busy||document.hidden)return;
   if(!force&&Date.now()-last<1500)return;
   window.clearTimeout(pollTimer);
   busy=true;
   try{
    const feed=customer?await customerApi.orderNotifications(controller.signal):
     unwrap<OrderFeed>(await apiRequest('/api/v1/admin/order-notifications',{signal:controller.signal}));
    if(!alive||document.hidden)return;
    if(!feed?.owner||!Array.isArray(feed.items)||(customer&&feed.owner!==customer))throw Error('Invalid feed');
    const storage='nh.orderNotices.v1.'+(customer?'customer.':'admin.')+feed.owner;
    if(key.current&&key.current!==storage)throw Error('Session changed');
    key.current=storage;
    const current=load(storage,memory.current);
    const initial=current.shown.length===0;
    const now=Date.parse(feed.now);
    // Do not replay historical outcomes on a device's first visit.
    const fresh=feed.items.filter(n=>!current.shown.includes(stamp(n))&&(!initial||now-Date.parse(n.at)<120000));
    const ids=feed.items.map(stamp);
    const read=initial?feed.items.filter(n=>!fresh.includes(n)).map(stamp):current.read.filter(id=>ids.includes(id));
    memory.current={shown:[...ids,'initialized'],read};
    save(storage,memory.current);setSeen(memory.current);setItems(feed.items);
    if(fresh.length){
      show(fresh);window.clearTimeout(hideTimer);hideTimer=window.setTimeout(()=>show([]),7000);
      changed.current();
    }
    setError(false);setReady(true);failures=0;
   }catch{
    if(alive){setError(true);failures++}
   }finally{
    last=Date.now();busy=false;
    if(alive&&!document.hidden)pollTimer=window.setTimeout(()=>poll(true),Math.min(120000,15000*2**failures));
   }
  };
  const wake=()=>{if(!document.hidden)void poll(true)};
  const focus=()=>void poll();
  const sync=(e:StorageEvent)=>{if(e.key===key.current){memory.current=load(key.current,memory.current);setSeen(memory.current)}};
  retry.current=wake;
  void poll(true);
  document.addEventListener('visibilitychange',wake);window.addEventListener('focus',focus);
  window.addEventListener('online',wake);window.addEventListener('storage',sync);
  window.addEventListener('nh-order-changed',wake);
  return ()=>{
    alive=false;controller.abort();window.clearTimeout(pollTimer);window.clearTimeout(hideTimer);
    document.removeEventListener('visibilitychange',wake);window.removeEventListener('focus',focus);
    window.removeEventListener('online',wake);window.removeEventListener('storage',sync);
    window.removeEventListener('nh-order-changed',wake);
  };
 },[customer]);
 const unread=items.filter(n=>!seen.read.includes(stamp(n))).length;
 function mark(rows:Notice[]){
   if(!key.current)return;
   const prev=load(key.current,memory.current);
   memory.current={...prev,read:Array.from(new Set([...prev.read,...rows.map(stamp)]))};
   save(key.current,memory.current);setSeen(memory.current);
 }
 function open(n:Notice){
   mark([n]);dialog.current?.close();show([]);openOrder(n.number);
 }
 function inbox(){show([]);dialog.current?.showModal();retry.current()}
 const first=popup[0];
 return <>
  <button type="button" className="nh-bell" aria-label={'Order notifications, '+unread+' unread'} onClick={inbox}>
   <Bell size={19}/>{unread>0&&<b>{unread>9?'9+':unread}</b>}
  </button>
  {createPortal(<>
   <div aria-live="polite" aria-atomic="true" className="nh-live">
    {first&&<div className="nh-pop">
     {first.status==='COMPLETED'?<CheckCircle2 color="#05795b"/>:<AlertCircle color="#ad5204"/>}
     <button type="button" onClick={()=>popup.length>1?inbox():open(first)}>
       <strong>{popup.length>1?popup.length+' order updates':titles[first.status]}</strong>
       <span>{first.service} · {first.number}</span>
       <small>{popup.length>1?'View notifications':'View order'} →</small>
     </button>
     <button type="button" aria-label="Dismiss update" onClick={()=>show([])}><X size={18}/></button>
    </div>}
   </div>
   <dialog ref={dialog} className="nh-inbox" aria-label="Order notifications" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <section>
     <header><strong>Order notifications</strong><button type="button" aria-label="Close notifications" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
     <div className="nh-tools"><span>Latest 50 updates</span>{!!unread&&<button onClick={()=>mark(items)}>Mark all as read</button>}</div>
     {error?<p role="alert">Unable to refresh. <button onClick={()=>retry.current()}>Retry</button></p>:!ready?<p>Checking for updates…</p>:!items.length?<p>No order updates yet.</p>:null}
     {items.map(n=><button key={stamp(n)} className="nh-entry" data-new={!seen.read.includes(stamp(n))} onClick={()=>open(n)}>
      <strong>{titles[n.status]}</strong><span>{n.service} · {n.number}</span>
      <small>{new Date(n.at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</small>
     </button>)}
    </section>
   </dialog>
  </>,document.body)}
 </>;
}
