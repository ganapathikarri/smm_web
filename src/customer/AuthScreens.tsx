import './Welcome.css';
import {Theme44} from '../Theme44';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Heart, Send, Eye, EyeOff, LayoutGrid, Receipt, ListChecks, AlertTriangle, ArrowRight, CheckCircle2, LockKeyhole, ShieldCheck, Sparkles } from 'lucide-react';
import { authApi, E164, toE164, type Session } from '../api/customerApi';

type Step = 'login' | 'register' | 'verify' | 'forgot' | 'reset';
const PENDING = 'smm-pending-verify'; // only a public id + phone; no secrets
const readPending = (): { publicId: string; phone: string } | null => { try { return JSON.parse(sessionStorage.getItem(PENDING) || 'null'); } catch { return null; } };
const googleClientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

export default function AuthScreens({ onSession, initialMessage }: { initialMessage?: string; onSession: (s: Session) => void }) {
  const [step, setStep] = useState<Step>('login');
  const [phone, setPhone] = useState('');
  const [sessionMessage, setSessionMessage] = useState(initialMessage);
  const [info, setInfo] = useState('');
  const [pending, setPending] = useState(readPending);

  const go = (s: Step, msg = '') => { setSessionMessage(undefined); setInfo(msg); setStep(s); };
  const titles: Record<Step, [string, string]> = {
    login: ['Welcome back', 'Sign in to order services and track your work.'],
    register: ['Create your account', 'Register with your mobile number. Verification is required before you can order.'],
    verify: ['Verify your phone', 'Enter the 6-digit code we sent to your mobile number.'],
    forgot: ['Reset your password', 'We will send a one-time code to your registered phone.'],
    reset: ['Choose a new password', 'Enter the code you received and set a new password (12+ characters).'],
  };

  function select(next:Step){
    go(next);
    window.scrollTo({top:0,behavior:'instant'});
  }
  return <main className="welcome46">
    <section className="sky46">
      <header>
        <button className="logo46" onClick={()=>select('login')} aria-label="SocialSuite home"><span><Sparkles size={22}/></span>social<b>suite</b></button>
        <nav aria-label="Customer access">
          <a href="#how">How it works</a>
          <button aria-current={step==='login'?'page':undefined} onClick={()=>select('login')}>Sign in</button>
          <button aria-current={step==='register'?'page':undefined} onClick={()=>select('register')}>Sign up</button>
          <Theme44/>
        </nav>
      </header>
      <div className="hero46">
        <div aria-hidden="true" className="heart46"><Heart fill="white" strokeWidth={0}/></div>
        <div aria-hidden="true" className="send46"><Send strokeWidth={2.1}/></div>
        <h1>Your next post <em>starts here.</em></h1>
        <p>Find creative services, see the full price and track your order in one place.</p>
      </div>
      <div className={'auth45 card46 '+(step==='login'?'wide46':'narrow46')}>
        <div className="login-form">
        {step!=='login'&&<><h2>{titles[step][0]}</h2><p className="login-subtitle">{titles[step][1]}</p></>}
    {sessionMessage && <div className="session-message" role="status">{sessionMessage}</div>}
    {info && <div className="notice notice-success cx-inline"><CheckCircle2 size={16} />{info}</div>}
    {step === 'login' && <LoginForm phone={phone} setPhone={setPhone} pending={pending} onSession={onSession} onVerify={() => go('verify')} onForgot={() => go('forgot')} onRegister={() => go('register')} />}
    {step === 'register' && <RegisterForm phone={phone} setPhone={setPhone} onSession={onSession} onDone={(p) => { sessionStorage.setItem(PENDING, JSON.stringify(p)); setPending(p); go('verify'); }} onLogin={() => go('login')} />}
    {step === 'verify' && <VerifyForm pending={pending} onDone={() => { sessionStorage.removeItem(PENDING); setPending(null); go('login', 'Phone verified. You can sign in now.'); }} onBack={() => go('login')} />}
    {step === 'forgot' && <ForgotForm phone={phone} setPhone={setPhone} onSent={() => go('reset', 'If an eligible account exists, a code has been sent.')} onBack={() => go('login')} />}
    {step === 'reset' && <ResetForm phone={phone} onDone={() => go('login', 'Password updated. Please sign in again.')} onBack={() => go('login')} />}
        </div>
      </div>
    </section>
    <section id="how" className="how46">
      <h2>How it works</h2>
      <div>
        <article><span><LayoutGrid/></span><div><h3>Choose a service</h3><p>Browse by platform and check what’s included.</p></div></article>
        <article><span><Receipt/></span><div><h3>Review your quote</h3><p>Share your brief and see the total before you confirm.</p></div></article>
        <article><span><ListChecks/></span><div><h3>Follow your order</h3><p>See progress and delivery updates in My orders.</p></div></article>
      </div>
      <footer><ShieldCheck size={17}/> Never share social media passwords or verification codes in your brief.</footer>
    </section>
  </main>;
}

function useSubmit() {
  const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  const run = async (fn: () => Promise<void>) => { setError(''); setLoading(true); try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setLoading(false); } };
  return { loading, error, run, setError };
}
const Err = ({ text }: { text: string }) => text ? <div className="form-error" role="alert"><AlertTriangle size={15} />{text}</div> : null;
const Phone = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <><label htmlFor="auth-phone">Mobile number</label><div className="input-wrap"><span className="input-prefix">+91</span><input id="auth-phone" value={value} onChange={e => onChange(e.target.value)} placeholder="10-digit mobile number" autoComplete="username" inputMode="tel" required /></div></>;
const Submit = ({ loading, children }: { loading: boolean; children: ReactNode }) => <button type="submit" className="btn btn-primary login-submit" disabled={loading}>{loading ? 'Please wait…' : children} <ArrowRight size={17} /></button>;
const Link = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => <button type="button" className="text-button cx-link" onClick={onClick}>{children}</button>;

function LoginForm({ phone, setPhone, pending, onSession, onVerify, onForgot, onRegister }: { phone: string; setPhone: (v: string) => void; pending: { publicId: string } | null; onSession: (s: Session) => void; onVerify: () => void; onForgot: () => void; onRegister: () => void }) {
  const [password, setPassword] = useState(''); const { loading, error, run, setError } = useSubmit();
  const submit = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const p = toE164(phone); if (!E164.test(p)) throw new Error('Enter a valid mobile number.');
    try { onSession(await authApi.login({ phoneE164: p, password })); }
    catch (err) { throw new Error(err instanceof Error && err.message !== 'Invalid phone number or password' ? err.message : 'Invalid phone number or password, or your phone is not verified yet.'); }
  }); };
  const [shown,show]=useState(false);
  return <form onSubmit={submit} className="signin46">
    <h2>Sign in to SocialSuite</h2>
    <Err text={error}/>
    <GoogleButton onSession={onSession} onError={setError} text="signin_with"/>
    <div className="pair46">
      <div><Phone value={phone} onChange={setPhone}/></div>
      <div>
        <div className="passhead46"><label htmlFor="auth-pass">Password</label><Link onClick={onForgot}>Forgot password?</Link></div>
        <div className="pass46">
          <input id="auth-pass" type={shown?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" maxLength={72} required/>
          <button type="button" aria-label={shown?'Hide password':'Show password'} onClick={()=>show(!shown)}>{shown?<EyeOff size={18}/>:<Eye size={18}/>}</button>
        </div>
      </div>
    </div>
    {pending&&<Link onClick={onVerify}>Verify my phone</Link>}
    <Submit loading={loading}>Sign in</Submit>
    <div className="cx-foot">New here? <Link onClick={onRegister}>Create an account</Link></div>
  </form>;
}

function GoogleButton({ onSession, onError, text = 'continue_with' }: { onSession: (s: Session) => void; onError: (m: string) => void; text?: 'signin_with' | 'signup_with' | 'continue_with' }) {
  const ref = useRef<HTMLDivElement>(null);
  const onSessionRef = useRef(onSession);
  const onErrorRef = useRef(onError);
  const [state,setState]=useState<'loading'|'ready'|'failed'|'checking'>('loading');
  const [attempt,retry]=useState(0);
  useEffect(()=>{onSessionRef.current=onSession;onErrorRef.current=onError},[onSession,onError]);
  useEffect(()=>{
    const host=ref.current;
    if(!host)return;
    if(!googleClientId){setState('failed');return;}
    let closed=false,checking=false,width=0;
    const getGoogle=()=> (window as any).google?.accounts?.id;
    const id='google-identity-services';
    let script=document.getElementById(id) as HTMLScriptElement|null;
    const fail=()=>{if(!closed&&!checking){width=0;host.replaceChildren();setState('failed')}};
    let timer=window.setTimeout(fail,12000);
    const rendered=()=>{
      if(closed || !host.childElementCount)return;
      window.clearTimeout(timer);
      if(!checking)setState('ready');
    };
    const inserted = new MutationObserver(rendered);
    inserted.observe(host,{childList:true});
    const render=()=>{
      if(closed)return;
      const api=getGoogle();
      const w=Math.max(0,Math.min(380,Math.floor(host.clientWidth)-4));
      if(!api||!w||w===width)return;
      try{
        if(!width)api.initialize({client_id:googleClientId,auto_select:false,
          callback:async (result:{credential?:string})=>{
            if(closed||checking)return;
            if(!result.credential){onErrorRef.current('Please choose a Google account to sign in.');return;}
            checking=true;setState('checking');onErrorRef.current('');
            try{
              const session=await authApi.google(result.credential);
              if(!closed)onSessionRef.current(session);
            }catch{
              if(!closed){setState('ready');onErrorRef.current('Google sign-in failed. Try again or use your mobile number.');}
            }finally{checking=false}
          }
        });
        host.replaceChildren();
        api.renderButton(host,{theme:'outline',size:'large',width:w,text,shape:'rectangular',logo_alignment:'left'});
        width=w;
        window.clearTimeout(timer);
        timer=window.setTimeout(fail,12000);
        rendered();
      }catch{fail()}
    };
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(render):null;
    observer?.observe(host);
    if(getGoogle())render();
    else {
      if(attempt&&script){script.remove();script=null}
      if(!script){
        script=document.createElement('script');script.id=id;
        script.src='https://accounts.google.com/gsi/client';script.async=true;
      }
      script.addEventListener('load',render);script.addEventListener('error',fail);
      if(!script.isConnected)document.head.appendChild(script);
    }
    return ()=>{closed=true;inserted.disconnect();observer?.disconnect();window.clearTimeout(timer);host.replaceChildren();
      script?.removeEventListener('load',render);script?.removeEventListener('error',fail)};
  },[text,attempt]);
  
  const label=text==='signup_with'?'Sign up with Google':'Sign in with Google';
  return <div className="provider46">
    <div ref={ref} className="google46" role="group" aria-label={label}/>
    {state==='loading'&&<span role="status">Loading Google sign-in…</span>}
    {state==='checking'&&<span role="status">Signing in…</span>}
    {state==='failed'&&<div role="alert">Google sign-in couldn’t load. Check your connection or use your mobile number. <button type="button" onClick={()=>{setState('loading');retry(n=>n+1)}}>Retry</button></div>}
    <div className="divide46">or use your mobile number</div>
  </div>;
}

function RegisterForm({ phone, setPhone, onSession, onDone, onLogin }: { phone: string; setPhone: (v: string) => void; onSession: (s: Session) => void; onDone: (p: { publicId: string; phone: string }) => void; onLogin: () => void }) {
  const [name, setName] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [ok, setOk] = useState(false); const { loading, error, run, setError } = useSubmit();
  const submit = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const p = toE164(phone); if (!E164.test(p)) throw new Error('Enter a valid mobile number.');
    if (new TextEncoder().encode(pw).length > 72) throw new Error('Password must fit in 72 UTF-8 bytes.'); if (pw.length < 12) throw new Error('Password must contain at least 12 characters.'); if (pw !== pw2) throw new Error('Passwords do not match.');
    if (!ok) throw new Error('Please accept the Terms and Privacy Notice to continue.');
    if (!name.trim() || name.trim().length > 120 || /[<>\u0000-\u001f\u007f]/.test(name)) throw new Error('Enter a valid display name.');
    const r = await authApi.register({ displayName: name.trim(), phoneE164: p, password: pw }); onDone({ publicId: r.publicId, phone: r.phoneE164 });
  }); };
  return <form onSubmit={submit}><Err text={error} />
    <GoogleButton onSession={onSession} onError={setError} text="signup_with" />
    <label>Full name</label><input className="form-input" value={name} onChange={e => setName(e.target.value)} maxLength={120} placeholder="Your name" autoComplete="name" required />
    <Phone value={phone} onChange={setPhone} />
    <label htmlFor="auth-pass">Password</label><input className="form-input" id="auth-pass" type="password" value={pw} onChange={e => setPw(e.target.value)} minLength={12} maxLength={72} placeholder="At least 12 characters" autoComplete="new-password" required />
    <label>Confirm password</label><input className="form-input" type="password" value={pw2} onChange={e => setPw2(e.target.value)} maxLength={72} autoComplete="new-password" required />
    <label className="checkbox-row"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /> I accept the Terms of Service and Privacy Notice</label>
    <Submit loading={loading}>Create account</Submit>
    <div className="cx-foot">Already registered? <Link onClick={onLogin}>Sign in</Link></div></form>;
}

function VerifyForm({ pending, onDone, onBack }: { pending: { publicId: string; phone: string } | null; onDone: () => void; onBack: () => void }) {
  const [otp, setOtp] = useState(''); const [masked, setMasked] = useState(''); const [wait, setWait] = useState(0); const { loading, error, run, setError } = useSubmit();
  const sent = useRef(false);
  const send = () => { if (!pending) return; setError(''); authApi.sendOtp(pending.publicId).then(r => { setMasked(r.destinationMasked); setWait(Math.max(0, Math.ceil((new Date(r.resendAvailableAt.endsWith('Z') ? r.resendAvailableAt : `${r.resendAvailableAt}Z`).getTime() - Date.now()) / 1000))); }).catch(e => setError(e instanceof Error ? e.message : 'Could not send the code.')); };
  useEffect(() => { if (!sent.current) { sent.current = true; send(); } }, []);
  useEffect(() => { if (wait <= 0) return; const t = window.setTimeout(() => setWait(w => w - 1), 1000); return () => window.clearTimeout(t); }, [wait]);
  if (!pending) return <><div className="form-error" role="alert"><AlertTriangle size={15} />No registration in progress on this device. Please register first, or sign in if your phone is already verified.</div><Link onClick={onBack}>Back to sign in</Link></>;
  const submit = (e: FormEvent) => { e.preventDefault(); run(async () => { if (!/^[0-9]{6}$/.test(otp)) throw new Error('Enter the 6-digit code.'); await authApi.verifyOtp(pending.publicId, otp); onDone(); }); };
  return <form onSubmit={submit}><Err text={error} />
    {masked && <p className="field-hint">Code sent to {masked}.</p>}
    <label>Verification code</label><input className="form-input code-input" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" required />
    <Submit loading={loading}>Verify phone</Submit>
    <div className="cx-row"><Link onClick={onBack}>Back to sign in</Link><button type="button" className="text-button cx-link" disabled={wait > 0} onClick={send}>{wait > 0 ? `Resend in ${wait}s` : 'Resend code'}</button></div></form>;
}

function ForgotForm({ phone, setPhone, onSent, onBack }: { phone: string; setPhone: (v: string) => void; onSent: () => void; onBack: () => void }) {
  const { loading, error, run } = useSubmit();
  const submit = (e: FormEvent) => { e.preventDefault(); run(async () => { const p = toE164(phone); if (!E164.test(p)) throw new Error('Enter a valid mobile number.'); await authApi.resetRequest(p); onSent(); }); };
  return <form onSubmit={submit}><Err text={error} /><Phone value={phone} onChange={setPhone} /><Submit loading={loading}>Send reset code</Submit><div className="cx-foot"><Link onClick={onBack}>Back to sign in</Link></div></form>;
}

function ResetForm({ phone, onDone, onBack }: { phone: string; onDone: () => void; onBack: () => void }) {
  const [otp, setOtp] = useState(''); const [pw, setPw] = useState(''); const { loading, error, run } = useSubmit();
  const submit = (e: FormEvent) => { e.preventDefault(); run(async () => { if (!/^[0-9]{6}$/.test(otp)) throw new Error('Enter the 6-digit code.'); if (new TextEncoder().encode(pw).length > 72) throw new Error('Password must fit in 72 UTF-8 bytes.'); if (pw.length < 12) throw new Error('Password must contain at least 12 characters.'); await authApi.resetConfirm({ phoneE164: toE164(phone), otp, newPassword: pw }); onDone(); }); };
  return <form onSubmit={submit}><Err text={error} />
    <label>Reset code</label><input className="form-input code-input" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="6-digit code" required />
    <label>New password</label><input className="form-input" id="auth-pass" type="password" value={pw} onChange={e => setPw(e.target.value)} minLength={12} maxLength={72} autoComplete="new-password" placeholder="At least 12 characters" required />
    <Submit loading={loading}>Update password</Submit><div className="cx-foot"><Link onClick={onBack}>Back to sign in</Link></div></form>;
}
