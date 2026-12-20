import OrderAlerts from './OrderAlerts';
import {Theme44} from './Theme44';
import { useEffect, useState, type ReactNode, type Dispatch, type SetStateAction, type FormEvent } from 'react';
import {
  Activity, ArrowDownLeft, ArrowRight, ArrowUpRight,
  BadgeCheck, Bell, BookOpen, Boxes, Briefcase, CalendarDays, Check, CheckCircle2,
  ChevronDown, ChevronRight, CircleHelp, ClipboardList, Clock3, Cloud,
  CreditCard, Download, ExternalLink, FileCheck2, Filter, Fingerprint, BarChart3,
  Globe, History, LayoutDashboard, LifeBuoy, LockKeyhole, LogOut, Menu,
  MoreHorizontal, Package, Plus, Search, Settings, Shield, ShieldAlert, ShieldCheck,
  Sparkles, Tag, Users, Wallet, X, RefreshCw, AlertTriangle, CircleDollarSign,
  ShoppingBag, House, UserRound, ArrowLeft,
} from 'lucide-react';
import { apiPaths } from './api/config';
import { catalogApi } from './api/catalogApi';
import CatalogWorkspace from './catalog/CatalogWorkspace';
import { AdminDashboardLive, AdminOrdersLive, AdminFinanceLive, AdminReportsLive, AdminCustomersLive, AdminAuditLive } from './admin/LiveOperations';
import { apiRequest, setAccessToken, endAdminSession, unwrap } from './api/http';
import type { Category, Customer, Order, Platform, Service } from './data/types';
type PageKey = 'dashboard' | 'platforms' | 'categories' | 'services' | 'pricing' | 'inputs' | 'orders' | 'customers' | 'wallet' | 'policy' | 'reports' | 'audit' | 'settings';

// A real admin URL must select the matching workspace page after refresh or MFA login.
// Previously /admin/orders always mounted Overview because page state started at 'dashboard'.
const ADMIN_ROUTES: Record<PageKey, string> = {
  dashboard: '/admin', orders: '/admin/orders', wallet: '/admin/wallet', customers: '/admin/customers',
  platforms: '/admin/platforms', categories: '/admin/categories', services: '/admin/services',
  pricing: '/admin/pricing', inputs: '/admin/inputs', policy: '/admin/policy',
  reports: '/admin/reports', audit: '/admin/audit', settings: '/admin/settings',
};
function pageFromLocation(): PageKey {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return (Object.keys(ADMIN_ROUTES) as PageKey[]).find(k => ADMIN_ROUTES[k] === path) ?? 'dashboard';
}

type Notice = { kind: 'success' | 'error' | 'info'; text: string } | null;
type AdminLoginChallenge = { challengeToken: string; expiresInSeconds: number; message?: string };


const pageMeta: Record<PageKey, { title: string; description: string }> = {
  dashboard: { title: 'Dashboard', description: 'Track orders and verified wallet credits.' },
  platforms: { title: 'Platforms', description: 'Manage the social channels supported by your service catalog.' },
  categories: { title: 'Categories', description: 'Organise your catalog into clear, customer-friendly service groups.' },
  services: { title: 'Services', description: 'Create, review and publish compliant social media services.' },
  pricing: { title: 'Pricing & versions', description: 'Publish immutable price versions with clear INR units and effective dates.' },
  inputs: { title: 'Service inputs', description: 'Define the safe information customers must provide for each service.' },
  orders: { title: 'Order Management', description: 'Review customer orders, manage fulfilment and track wallet reservations.' },
  customers: { title: 'Customers', description: 'View customer accounts, activity and verification status.' },
  wallet: { title: 'Wallet & payments', description: 'Monitor verified payments and the double-entry wallet ledger.' },
  policy: { title: 'Policy review', description: 'Review service descriptions and ensure every offer follows platform rules.' },
  reports: { title: 'Reports', description: 'Track revenue, fulfilment, customer activity and catalog performance.' },
  audit: { title: 'Audit log', description: 'A traceable record of sensitive administrative activity.' },
  settings: { title: 'Settings & security', description: 'Manage admin security, API connectivity and platform preferences.' },
};

function App() {
  const [page, setPage] = useState<PageKey>(() => pageFromLocation());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [adminName, setAdminName] = useState('Super Admin');
  const [notice, setNotice] = useState<Notice>(null);
  const [search, setSearch] = useState('');
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [alertOrder,setAlertOrder]=useState<{number:string}>();
  const [loginMessage,setLoginMessage] = useState('');
  const [adminRefreshTick, setAdminRefreshTick] = useState(0);

  useEffect(() => {
    const expired = () => { setLoginMessage('Your admin session expired. Sign in again to continue.'); setAlertOrder(undefined); setSidebarOpen(false); setAccessToken(null); setAuthenticated(false); setProfileOpen(false); setPlatforms([]); setCategories([]); setServices([]); setSearch(''); setNotice(null); setGlobalSearchOpen(false); };
    window.addEventListener('admin-session-expired', expired);
    return () => window.removeEventListener('admin-session-expired', expired);
  }, []);
  useEffect(() => {
    if (!authenticated) return;
    let alive = true;
    Promise.all([catalogApi.platforms(), catalogApi.categories(), catalogApi.services()]).then(([p, c, svc]) => {
      if (!alive) return;
      setPlatforms(p.map(item => ({...item, accent: '#7664d6', initials: item.name.slice(0,2).toUpperCase() })));
      setCategories(c.map(item => ({id: item.id, name: item.name, slug: item.slug,
        platform: p.find(platform => platform.id === item.platformId)?.name || 'All platforms',
        status: item.status, services: svc.filter(s => s.categoryId === item.id).length, updated: item.updatedAt })));
      setServices(svc.map(item => ({id: item.id, code: item.serviceCode, name: item.name,
        platform: p.find(platform => platform.id === item.platformId)?.name || 'All platforms',
        category: c.find(category => category.id === item.categoryId)?.name || 'Uncategorised',
        fulfilment: 'MANUAL' as const, policyStatus: item.policyStatus === 'REJECTED' ? 'SUSPENDED' : item.policyStatus,
        status: item.status === 'RETIRED' ? 'PAUSED' : item.status, price: 0, unit: 'See price versions', updated: item.updatedAt })));
    }).catch(err => { if (alive) setNotice({kind:'error', text: `Unable to load live catalogue: ${err instanceof Error ? err.message : 'Request failed'}`}); });
    return () => { alive = false; };
  }, [authenticated, catalogRevision]);

  useEffect(() => {
    apiRequest<any>(apiPaths.adminRefresh, { method: 'POST' })
      .then((response) => {
        const data = unwrap<any>(response);
        const token = data?.publicId && data?.roles?.length === 1 && data.roles[0] === 'SUPER_ADMIN' && typeof data.accessToken === 'string' ? data.accessToken : null;
        if (token) { setAccessToken(token, data.publicId); setLoginMessage(''); setAuthenticated(true); setAdminName(data?.displayName || 'Super Admin'); }
      })
      .catch(() => setAuthenticated(false))
      .finally(() => setAuthReady(true));
  }, []);

  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(null), 4200); return () => window.clearTimeout(timer); }, [notice]);
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setSearch(''); setGlobalSearchOpen(true);
      }
      if (event.key === 'Escape') setGlobalSearchOpen(false);
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  /** First factor: password only. The backend returns a short-lived MFA challenge, never an API token. */
  async function beginAdminLogin(phone: string, password: string): Promise<AdminLoginChallenge | null> {

    const digits = phone.replace(/\D/g, '');
    const phoneE164 = phone.trim().startsWith('+') ? `+${digits}` : `+91${digits}`;
    if (!/^\+[1-9][0-9]{7,14}$/.test(phoneE164)) {
      throw new Error('Enter a valid administrator phone number with country code.');
    }

    const response = await apiRequest<any>(apiPaths.adminLogin, {
      method: 'POST',
      body: JSON.stringify({ phoneE164, password }),
    });
    const data = unwrap<any>(response);
    if (!data?.challengeToken || data?.mfaRequired !== true) {
      throw new Error('Unable to start verification. Please sign in again.');
    }
    return {
      challengeToken: String(data.challengeToken),
      expiresInSeconds: Number(data.expiresInSeconds || 300),

    };
  }

  /** Second factor: only a verified MFA response can establish the Super Admin session. */
  async function verifyAdminMfa(challengeToken: string, code: string) {
    const response = await apiRequest<any>(apiPaths.adminMfaVerify, {
      method: 'POST',
      body: JSON.stringify({ challengeToken, code: code.trim() }),
    });
    const data = unwrap<any>(response);
    const token = data?.publicId && data?.roles?.length === 1 && data.roles[0] === 'SUPER_ADMIN' && typeof data.accessToken === 'string' ? data.accessToken : null;
    if (!token) throw new Error('Unable to confirm your admin session. Please sign in again.');
    setAccessToken(token, data.publicId); setLoginMessage('');
    setAdminName(data?.displayName || 'Super Admin');
    setAuthenticated(true);
    setPage(pageFromLocation());
  }

  async function logout() {
    try { await endAdminSession(); setLoginMessage('You’re signed out.'); }
    catch { setLoginMessage('Could not confirm sign-out. Reconnect and sign out again before leaving this device.'); }
    setAlertOrder(undefined); setGlobalSearchOpen(false); setSidebarOpen(false);
    setAccessToken(null); setAuthenticated(false); setProfileOpen(false); setPlatforms([]); setCategories([]); setServices([]); setSearch(''); setNotice(null);
  }

  const navigate = (next: PageKey) => {
    setPage(next); setSidebarOpen(false); setSearch('');
    const target = ADMIN_ROUTES[next];
    if (window.location.pathname !== target) window.history.pushState({}, '', target);
  };
  // Support browser back/forward and direct /admin/orders bookmarks.
  useEffect(() => {
    const onPopState = () => { setPage(pageFromLocation()); setSidebarOpen(false); };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (!authReady) return <div className="splash"><div className="brand-mark"><Sparkles size={22} /></div><span>Connecting to SMM Platform…</span></div>;
  if (!authenticated) return <LoginScreen initialMessage={loginMessage} onPasswordLogin={beginAdminLogin} onMfaVerify={verifyAdminMfa} />;

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><Sparkles size={21} strokeWidth={2.2} /></div>
          <div><div className="brand-name">social<span>suite</span></div><div className="brand-sub">ADMIN CONSOLE</div></div>
          <button className="sidebar-close icon-button" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="workspace-switch"><div className="workspace-avatar">S</div><div className="workspace-copy"><strong>SMM Platform</strong><span>Workspace · India</span></div><ChevronDown size={15} /></div>
        <nav className="main-nav">
          <div className="nav-label">WORKSPACE</div>
          <NavItem active={page === 'dashboard'} icon={<LayoutDashboard size={18} />} label="Overview" onClick={() => navigate('dashboard')} />
          <NavItem active={page === 'orders'} icon={<ClipboardList size={18} />} label="Order Management" onClick={() => navigate('orders')} count={orders.filter(o => o.status === 'PENDING').length || undefined} />
          <NavItem active={page === 'wallet'} icon={<Wallet size={18} />} label="Wallet & payments" onClick={() => navigate('wallet')} />
          <div className="nav-label nav-label-spaced">CATALOG</div>
          <NavItem active={page === 'platforms'} icon={<Globe size={18} />} label="Platforms" onClick={() => navigate('platforms')} />
          <NavItem active={page === 'categories'} icon={<Boxes size={18} />} label="Categories" onClick={() => navigate('categories')} />
          <NavItem active={page === 'services'} icon={<Package size={18} />} label="Services" onClick={() => navigate('services')} count={services.filter(s => s.policyStatus === 'REVIEW_REQUIRED').length || undefined} />
          <NavItem active={page === 'pricing'} icon={<CircleDollarSign size={18} />} label="Pricing & versions" onClick={() => navigate('pricing')} />
          <NavItem active={page === 'inputs'} icon={<ClipboardList size={18} />} label="Service inputs" onClick={() => navigate('inputs')} />
          <div className="nav-label nav-label-spaced">OPERATIONS</div>
          <NavItem active={page === 'customers'} icon={<Users size={18} />} label="Customers" onClick={() => navigate('customers')} />
          <NavItem active={page === 'policy'} icon={<ShieldCheck size={18} />} label="Policy review" onClick={() => navigate('policy')} count={services.filter(s => s.policyStatus === 'REVIEW_REQUIRED').length || undefined} />
          <div className="nav-label nav-label-spaced">INSIGHTS</div>
          <NavItem active={page === 'reports'} icon={<BarChart3 size={18} />} label="Reports" onClick={() => navigate('reports')} />
          <NavItem active={page === 'audit'} icon={<History size={18} />} label="Audit log" onClick={() => navigate('audit')} />
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><LifeBuoy size={17} /></div><strong>Need a hand?</strong><p>Explore the admin guide to get more from your workspace.</p><button disabled title="Help centre has not been published">Help centre coming soon <ArrowRight size={14} /></button></div>
          <NavItem active={page === 'settings'} icon={<Settings size={18} />} label="Settings & security" onClick={() => navigate('settings')} />
          <div className="sidebar-footer"><span className="online-dot" /> All systems operational <span className="version">v1.0.0</span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="mobile-menu icon-button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20} /></button><div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{pageMeta[page].title}</strong></div></div>
          <div className="topbar-right"><Theme44/>
            <button type="button" className={`admin-orders-shortcut ${page === 'orders' ? 'is-current' : ''}`} aria-current={page === 'orders' ? 'page' : undefined} onClick={() => navigate('orders')}><ClipboardList size={16} /><span>Order Management</span></button>
            <button className="search-trigger" onClick={() => { setSearch(''); setGlobalSearchOpen(true); }}><Search size={16} /><span>Search anything...</span><kbd>⌘ K</kbd></button>
            <OrderAlerts onChange={()=>setAdminRefreshTick(v=>v+1)} openOrder={number=>{setAlertOrder({number});navigate('orders')}}/>
            <div className="profile-wrap">
              <button className="profile-button" onClick={() => setProfileOpen(!profileOpen)}><div className="avatar">SA</div><div className="profile-copy"><strong>{adminName}</strong><span>Super Admin</span></div><ChevronDown size={15} /></button>
              {profileOpen && <div className="profile-menu"><div className="profile-menu-head"><div className="avatar">SA</div><div><strong>{adminName}</strong><span>Super Admin access</span></div></div><button onClick={() => { navigate('settings'); setProfileOpen(false); }}><Shield size={16} /> Security settings</button><button className="danger-menu" onClick={logout}><LogOut size={16} /> Sign out</button></div>}
            </div>
          </div>
        </header>

        <div className="page-wrap">
          <div className="page-heading"><div><div className="eyebrow">SMM PLATFORM <span>/</span> ADMIN</div><h1>{pageMeta[page].title}</h1><p>{pageMeta[page].description}</p></div><div className="heading-actions"><button className="btn btn-secondary" onClick={() => {setAdminRefreshTick(t=>t+1);setCatalogRevision(t=>t+1);}}><RefreshCw size={15} /> Refresh</button></div></div>
          {notice && <div className={`notice notice-${notice.kind}`}><span>{notice.kind === 'success' ? <CheckCircle2 size={17} /> : notice.kind === 'error' ? <AlertTriangle size={17} /> : <CircleHelp size={17} />}</span>{notice.text}<button onClick={() => setNotice(null)}><X size={16} /></button></div>}
          {page === 'dashboard' && <AdminDashboardLive refreshKey={adminRefreshTick} navigate={navigate} />}
          {page === 'platforms' && <CatalogWorkspace section="platforms" onNavigate={next => navigate(next)} onChanged={() => setCatalogRevision(n=>n+1)}/>}
          {page === 'categories' && <CatalogWorkspace section="categories" onNavigate={next => navigate(next)} onChanged={() => setCatalogRevision(n=>n+1)}/>}
          {page === 'services' && <CatalogWorkspace section="services" onNavigate={next => navigate(next)} onChanged={() => setCatalogRevision(n=>n+1)}/>}
          {page === 'pricing' && <CatalogWorkspace section="pricing" onNavigate={next => navigate(next)} onChanged={() => setCatalogRevision(n=>n+1)}/>}
          {page === 'inputs' && <CatalogWorkspace section="inputs" onNavigate={next => navigate(next)} onChanged={() => setCatalogRevision(n=>n+1)}/>}
          {page === 'orders' && <AdminOrdersLive refreshKey={adminRefreshTick} target={alertOrder} clear={()=>setAlertOrder(undefined)} />}
          {page === 'customers' && <AdminCustomersLive refreshKey={adminRefreshTick} />}
          {page === 'wallet' && <AdminFinanceLive refreshKey={adminRefreshTick} />}
          {page === 'policy' && <CatalogWorkspace section="policy" onNavigate={next => navigate(next)} onChanged={() => setCatalogRevision(n=>n+1)}/>}
          {page === 'reports' && <AdminReportsLive refreshKey={adminRefreshTick} />}
          {page === 'audit' && <AdminAuditLive refreshKey={adminRefreshTick} />}
          {page === 'settings' && <SettingsPage />}
          <footer className="page-footer"><span>© 2026 SMM Platform</span><span><span className="online-dot" /> Secure admin workspace</span><span>Built for compliant social growth</span></footer>
        </div>
        {globalSearchOpen && <GlobalSearchModal query={search} setQuery={setSearch} onClose={() => setGlobalSearchOpen(false)} onNavigate={(target) => { navigate(target); setGlobalSearchOpen(false); }} platforms={platforms} categories={categories} services={services} orders={orders} customers={customers} />}
      </main>
    </div>
  );
}

function NavItem({ active, icon, label, onClick, count }: { active: boolean; icon: ReactNode; label: string; onClick: () => void; count?: number }) {
  return <button className={`nav-item ${active ? 'nav-active' : ''}`} onClick={onClick}>{icon}<span>{label}</span>{count ? <em>{count}</em> : null}</button>;
}

function LoginScreen({
  initialMessage,
  onPasswordLogin,
  onMfaVerify,
}: {
  initialMessage: string;
  onPasswordLogin: (phone: string, password: string) => Promise<AdminLoginChallenge | null>;
  onMfaVerify: (challengeToken: string, code: string) => Promise<void>;
}) {
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [challenge, setChallenge] = useState<AdminLoginChallenge | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(initialMessage);

  async function submitCredentials(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    setError('');
    setLoading(true);
    try {
      const result = await onPasswordLogin(phone, password);
      if (result) {
        setChallenge(result);
        setPassword('');
        setCode('');
        setRecovery(false);
        setStep('mfa');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Super Admin sign-in.');
    } finally {
      setLoading(false);
    }
  }

  async function submitMfa(e: FormEvent) {
    e.preventDefault();
    setError('');
    const enteredCode = code.trim();
    if (!challenge?.challengeToken) {
      setError('Your sign-in challenge is missing. Return to sign-in and try again.');
      return;
    }
    if (recovery ? enteredCode.length < 6 || enteredCode.length > 64 : !/^[0-9]{6}$/.test(enteredCode)) {
      setError(recovery ? 'Enter a valid unused recovery code.' : 'Enter the 6-digit code from your authenticator app.');
      return;
    }
    setLoading(true);
    try {
      await onMfaVerify(challenge.challengeToken, enteredCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MFA verification failed.');
    } finally {
      setLoading(false);
    }
  }

  function backToCredentials() {
    setChallenge(null);
    setCode('');
    setRecovery(false);
    setError('');
    setStep('credentials');
  }

  return <div className="login-shell auth45">
    <div className="login-right">
      <form className="login-form" onSubmit={step === 'credentials' ? submitCredentials : submitMfa}>
        <div className="login-form-top"><div className="mark45"><span><Sparkles size={20}/></span><strong>social<b>suite</b></strong></div><Theme44/></div>
       <div className="access45"><LockKeyhole size={13}/> Admin access</div>
        {step === 'credentials' ? <>
          <h2>Welcome back</h2>
          <p className="login-subtitle">Sign in to your Super Admin workspace.</p>
          {error && <div className="form-error" role="alert"><AlertTriangle size={15} />{error}</div>}
          {message && <div className="session-message" role="status">{message}</div>}
          <label htmlFor="auth-phone">Phone number</label>
          <div className="input-wrap"><span className="input-prefix">+91</span><input id="auth-phone" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Enter registered phone number" autoComplete="username" inputMode="tel" required /></div>
          <label htmlFor="auth-pass">Password</label>
          <input className="form-input" id="auth-pass" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" required />
          <button type="submit" className="btn btn-primary login-submit" disabled={loading}>{loading ? 'Checking credentials…' : 'Continue securely'} <ArrowRight size={17} /></button>
          <div className="login-security"><ShieldCheck size={16} /><span>Your password is verified first. An authenticator challenge is required before an admin session is issued.</span></div>
        </> : <>
          <button type="button" className="text-button" onClick={backToCredentials} disabled={loading}><ArrowLeft size={14} /> Back to sign in</button>
          <h2>Verify it’s you</h2>
          <p className="login-subtitle">Your password was accepted. Complete the second verification step to access the Super Admin workspace.</p>
          <div className="demo-login-note"><ShieldCheck size={15} /><span>{challenge?.message || `Your verification challenge is valid for about ${Math.max(1, Math.ceil((challenge?.expiresInSeconds || 300) / 60))} minutes.`}</span></div>
          {error && <div className="form-error" role="alert"><AlertTriangle size={15} />{error}</div>}
          <div className="label-row"><label>{recovery ? 'Recovery code' : 'Authenticator code'}</label><button type="button" className="text-button" onClick={() => { setRecovery(!recovery); setCode(''); setError(''); }}>{recovery ? 'Use authenticator app' : 'Use a recovery code'}</button></div>
          <input className="form-input code-input" type="text" value={code} onChange={e => setCode(e.target.value)} placeholder={recovery ? 'Enter one unused recovery code' : '6-digit code from your app'} inputMode={recovery ? 'text' : 'numeric'} autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} required />
          <button type="submit" className="btn btn-primary login-submit" disabled={loading}>{loading ? 'Verifying…' : 'Verify & enter workspace'} <ArrowRight size={17} /></button>
          <div className="login-security"><ShieldCheck size={16} /><span>{recovery ? 'Recovery codes are single-use. A code is consumed only after successful verification.' : 'Authenticator codes are time-based and expire frequently. Check your device clock if a code is rejected.'}</span></div>
        </>}
      </form>
      <div className="login-right-foot">Having trouble accessing your account? Contact your platform owner.</div>
    </div>
  </div>;
}

function SettingsPage() {
  return <section className="panel">
    <SettingRow icon={<ShieldCheck/>} title="Administrator sign-in" desc="Your password and an authenticator or recovery code are required." status="MFA" />
    <SettingRow icon={<Clock3/>} title="Session duration" desc="Sign in again after eight hours. Sign out before leaving a shared computer." status="8 hours" />
    <SettingRow icon={<LockKeyhole/>} title="API credentials" desc="Manage provider secrets in the server environment." status="Server only" />
  </section>;
}
function SettingRow({ icon, title, desc, status }: { icon: ReactNode; title: string; desc: string; status: string }) { return <div className="setting-row"><div className="setting-row-icon">{icon}</div><div className="setting-row-copy"><strong>{title}</strong><span>{desc}</span></div><em>{status}</em></div>; }


function GlobalSearchModal({ query, setQuery, onClose, onNavigate, platforms, categories, services, orders, customers }: { query: string; setQuery: (v: string) => void; onClose: () => void; onNavigate: (p: PageKey) => void; platforms: Platform[]; categories: Category[]; services: Service[]; orders: Order[]; customers: Customer[] }) {
  const items: { title: string; subtitle: string; page: PageKey }[] = [
    ...platforms.map(v => ({ title: v.name, subtitle: `Platform · ${v.code}`, page: 'platforms' as PageKey })),
    ...categories.map(v => ({ title: v.name, subtitle: `Category · ${v.slug}`, page: 'categories' as PageKey })),
    ...services.map(v => ({ title: v.name, subtitle: `Service · ${v.code}`, page: 'services' as PageKey })),
    ...orders.map(v => ({ title: v.id, subtitle: `Order · ${v.customer} · ${v.service}`, page: 'orders' as PageKey })),
    ...customers.map(v => ({ title: v.name, subtitle: `Customer · ${v.email}`, page: 'customers' as PageKey })),
    ...Object.entries(pageMeta).map(([key, value]) => ({ title: value.title, subtitle: `Workspace section · ${value.description}`, page: key as PageKey })),
  ];
  const results = items.filter(item => `${item.title} ${item.subtitle}`.toLowerCase().includes(query.toLowerCase())).slice(0, 12);
  return <Modal title="Search workspace" subtitle="Find a customer, order, service or workspace section." onClose={onClose}><div className="global-search-field"><Search size={17} /><input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Start typing to search…" /></div><div className="global-search-results">{results.length ? results.map((item, i) => <button key={`${item.page}-${item.title}-${i}`} onClick={() => onNavigate(item.page)}><span className="global-result-icon"><ArrowRight size={15} /></span><span><strong>{item.title}</strong><small>{item.subtitle}</small></span><ChevronRight size={15} /></button>) : <EmptyState title="No matching results" message="Try a different search term." />}</div><div className="global-search-foot">Press <kbd>Esc</kbd> to close <span>·</span> Results are limited to data currently loaded in this workspace.</div></Modal>;
}

function Modal({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: ReactNode }) { return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className="modal"><div className="modal-head"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button></div>{children}</div></div>; }

export default App;
function EmptyState({ title, message }: { title: string; message: string }) { return <div className="empty-state"><div><Package size={22} /></div><strong>{title}</strong><span>{message}</span></div>; }
