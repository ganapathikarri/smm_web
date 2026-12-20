import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { authApi, refreshSession, setSessionExpiredHandler, type Session } from '../api/customerApi';
import AuthScreens from './AuthScreens';
import Portal from './Portal';
import './customer.css';

/** Live customer application: real auth against /api/v1/auth/** and a portal wired to the customer APIs. */
export default function CustomerApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState(false);
  const booted = useRef(false); // refresh tokens rotate: bootstrap exactly once

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setMessage('Your session expired. Sign in again to continue.');
      setSession(null);
    });
    if (booted.current) return; booted.current = true;
    refreshSession().then(setSession).catch(() => setSession(null)).finally(() => setReady(true));
    return () => setSessionExpiredHandler(null);
  }, []);

  const logout = async () => {
    try { await authApi.logout(); setMessage('You’re signed out.'); }
    catch { setMessage('We couldn’t confirm sign-out with the server. Reconnect and sign out again before leaving this device.'); }
    setSession(null);
  };

  if (!ready) return <div className="splash"><div className="brand-mark"><Sparkles size={22} /></div><span>Connecting to SMM Platform…</span></div>;
  if (!session) return <AuthScreens initialMessage={message} onSession={setSession} />;
  if (!session.roles.includes('CUSTOMER')) return <AuthScreens initialMessage={message} onSession={setSession} />;
  return <Portal session={session} onLogout={logout} />;
}
