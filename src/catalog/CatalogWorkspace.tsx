import { safeLink } from '../safeLink';
import {ProviderPanel} from '../admin/Provider';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, BadgeCheck, CheckCircle2, ExternalLink, History, Pencil, Plus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { catalogApi, type PlatformDto, type CategoryDto, type ServiceDto, type InputDto, type PriceDto, type InputType, type RateUnit, type TaxMode, type InputWrite, type PriceWrite } from '../api/catalogApi';
import PlatformIcon from '../components/PlatformIcon';
import CatalogSetupGuide from './CatalogSetupGuide';
import './catalog.css';

export type CatalogSection = 'platforms' | 'categories' | 'services' | 'inputs' | 'pricing' | 'policy';
type Dialog = {type:'setup'} | { type: 'platform'; record?: PlatformDto } | { type: 'category'; record?: CategoryDto } | { type: 'service'; record?: ServiceDto } | { type: 'input'; record?: InputDto } | { type: 'price' } | { type: 'policy'; record: ServiceDto } | null;
const amount = (n: number | null | undefined) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(n ?? 0));
const date = (s: string | null | undefined) => s ? new Date(`${s.replace(' ', 'T')}${/Z$|[+-]\d{2}:\d{2}$/.test(s) ? '' : 'Z'}`).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '—';
const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed. Please try again.';
const choice = (value: string) => value.trim() === '' ? null : Number(value);
const slugify = (str: string) => str.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const codeify = (str: string) => str.toUpperCase().trim().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');

function Field({ label, children, help }: { label: string; children: ReactNode; help?: string }) { return <label className="catalog-field"><span>{label}</span>{children}{help && <small>{help}</small>}</label>; }
function Status({ value }: { value: string }) { return <span className={`catalog-status status-${value.toLowerCase().replaceAll('_', '-')}`}>{value.replaceAll('_', ' ')}</span>; }
function DialogFrame({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: ReactNode }) { return <div className="catalog-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className="catalog-dialog" role="dialog" aria-modal="true" aria-label={title}><div className="catalog-dialog-head"><div><h2>{title}</h2><p>{subtitle}</p></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></div>{children}</div></div>; }
function Actions({ busy, cancel, label }: { busy: boolean; cancel: () => void; label: string }) { return <div className="catalog-dialog-actions"><button type="button" className="btn btn-secondary" onClick={cancel}>Cancel</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : label}</button></div>; }

export default function CatalogWorkspace({ section, onChanged, onNavigate }: { section: CatalogSection; onChanged?: () => void; onNavigate: (section: CatalogSection) => void }) {
  const [platforms, setPlatforms] = useState<PlatformDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [search, setSearch] = useState('');
  const [selectedService, setSelectedService] = useState<number | null>(null);
  const [inputs, setInputs] = useState<InputDto[]>([]);
  const [prices, setPrices] = useState<PriceDto[]>([]);
  const [childLoading, setChildLoading] = useState(false);
  const [childError, setChildError] = useState('');
  const [reloadNumber, setReloadNumber] = useState(0);

  const reload = useCallback(() => setReloadNumber(n => n + 1), []);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    Promise.all([catalogApi.platforms(), catalogApi.categories(), catalogApi.services()])
      .then(([p, c, s]) => {
        if (!active) return;
        setPlatforms(p); setCategories(c); setServices(s.filter(item=>item.status!=='RETIRED'));
        setSelectedService(previous => previous && s.some(item => item.id === previous && item.status!=='RETIRED') ? previous : s.find(item=>item.status!=='RETIRED')?.id ?? null);
      })
      .catch(e => { if (active) setError(message(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadNumber]);

  useEffect(() => {
    if (!selectedService || !['inputs', 'pricing'].includes(section)) return;
    let active = true;
    setChildLoading(true); setChildError('');
    const request = section === 'inputs' ? catalogApi.inputs(selectedService) : catalogApi.prices(selectedService);
    request.then(data => {
      if (!active) return;
      if (section === 'inputs') setInputs(data as InputDto[]); else setPrices(data as PriceDto[]);
    }).catch(e => { if (active) setChildError(message(e)); }).finally(() => { if (active) setChildLoading(false); });
    return () => { active = false; };
  }, [selectedService, section, reloadNumber]);

  const platformName = (id: number | null) => id == null ? 'All platforms' : platforms.find(p => p.id === id)?.name ?? `Platform #${id}`;
  const categoryName = (id: number) => categories.find(c => c.id === id)?.name ?? `Category #${id}`;
  const selected = services.find(s => s.id === selectedService);
  const q = search.trim().toLowerCase();
  const matching = (str: string) => str.toLowerCase().includes(q);

  async function act(fn: () => Promise<unknown>, success: string) {
    setBusy(true); setError('');
    try {
      const result=await fn(); setDialog(null);
      setNotice(dialog?.type==='service' && dialog.record && result && typeof result==='object' && 'status' in result
        ? 'Service saved · '+result.status+(result.status==='PAUSED'?' — Review and activate to publish.':'') : success); reload(); onChanged?.();
    } catch(e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  const promptStatus = (label: string, fn: (reason: string) => Promise<unknown>) => {
    const reason = window.prompt(`Enter a reason to ${label.toLowerCase()}:`);
    if (reason?.trim()) void act(() => fn(reason.trim()), `${label} successful`);
  };
  const close = () => { if (!busy) { setDialog(null); setError(''); } };

  if (loading) return <div className="catalog-loading"><RefreshCw size={20} className="catalog-spin"/> Loading live catalogue…</div>;
  if (error && !dialog) return <div className="catalog-error"><AlertTriangle size={20}/><strong>Unable to load catalogue</strong><p>{error}</p><button className="btn btn-secondary" onClick={reload}>Try again</button></div>;

  const selector = <div className="catalog-selector"><label htmlFor="catalog-service-choice">Select service</label><select id="catalog-service-choice" value={selectedService ?? ''} onChange={e => setSelectedService(choice(e.target.value))}>{services.map(s => <option key={s.id} value={s.id}>{s.name} · {s.serviceCode}</option>)}</select></div>;
  return <div className="catalog-workspace">
    {notice && <div className="notice notice-success"><CheckCircle2 size={17}/>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}
    <CatalogSetupGuide section={section} platformsCount={platforms.length} categoriesCount={categories.length} servicesCount={services.length} onNavigate={onNavigate}/>
    <div className="catalog-info"><BadgeCheck size={18}/><div><strong>Connected to the Spring Boot Phase 2 catalogue</strong><span>Every change is sent to MySQL through the Super Admin API. Approval and activation are separate steps. Platform icons are rendered locally using the platform code.</span></div><button className="btn btn-secondary btn-small" onClick={reload}><RefreshCw size={14}/> Refresh</button></div>

    {section === 'platforms' && <>
      <div className="catalog-toolbar"><div className="catalog-search"><Search size={17}/><input aria-label="Search platforms" placeholder="Search platforms" value={search} onChange={e => setSearch(e.target.value)}/></div><span>{platforms.length} platforms</span><button className="btn btn-primary" onClick={() => setDialog({ type: 'platform' })}><Plus size={16}/> Add platform</button></div>
      <div className="catalog-platform-grid">{platforms.filter(p => matching(`${p.code} ${p.name}`)).map(p => <article className="catalog-platform-card" key={p.id}><div className="catalog-platform-top"><PlatformIcon code={p.code} name={p.name} size={58}/><Status value={p.status}/></div><h3>{p.name}</h3><small>{p.code}</small>{safeLink(p.officialPolicyUrl) && <a href={safeLink(p.officialPolicyUrl)} target="_blank" rel="noreferrer" className="catalog-external">Platform policy <ExternalLink size={12}/></a>}<div className="catalog-card-actions"><button onClick={() => setDialog({ type:'platform', record:p })}><Pencil size={14}/> Edit</button><button onClick={() => promptStatus(`${p.status === 'ACTIVE' ? 'Disable' : 'Enable'} ${p.name}`, reason => catalogApi.platformStatus(p.id,p.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE',reason))}>{p.status === 'ACTIVE' ? 'Disable' : 'Enable'}</button></div></article>)}</div>
      {!platforms.length && <Empty label="No platforms configured. Add Instagram, YouTube, Facebook or any supported channel."/>}
    </>}

    {section === 'categories' && <>
      <div className="catalog-toolbar"><div className="catalog-search"><Search size={17}/><input aria-label="Search categories" placeholder="Search categories" value={search} onChange={e => setSearch(e.target.value)}/></div><span>{categories.length} categories</span><button className="btn btn-primary" onClick={() => setDialog({ type:'category' })}><Plus size={16}/> Add category</button></div>
      <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Category</th><th>Platform</th><th>Parent</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead><tbody>{categories.filter(c => matching(`${c.name} ${c.slug} ${platformName(c.platformId)}`)).map(c => <tr key={c.id}><td><strong>{c.name}</strong><small>{c.slug}</small></td><td>{c.platformId ? <span className="catalog-icon-label"><PlatformIcon code={platforms.find(p => p.id === c.platformId)?.code ?? ''} size={26}/>{platformName(c.platformId)}</span> : 'All platforms'}</td><td>{c.parentId == null ? 'Top level' : categoryName(c.parentId)}</td><td>{c.sortOrder}</td><td><Status value={c.status}/></td><td><div className="catalog-actions"><button onClick={() => setDialog({ type:'category', record:c })}>Edit</button><button onClick={() => promptStatus(`${c.status === 'ACTIVE' ? 'Disable' : 'Enable'} ${c.name}`, reason => catalogApi.categoryStatus(c.id,c.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE',reason))}>{c.status === 'ACTIVE' ? 'Disable' : 'Enable'}</button></div></td></tr>)}</tbody></table>{!categories.length && <Empty label="Create the first category to organise your services."/>}</div>
    </>}

    {section === 'services' && <>
    <ProviderPanel services={services}/>
      <div className="catalog-toolbar"><div className="catalog-search"><Search size={17}/><input aria-label="Search services" placeholder="Search name or code" value={search} onChange={e => setSearch(e.target.value)}/></div><span>{services.length} services</span><button className="btn btn-secondary" disabled={!categories.length} onClick={() => setDialog({type:'service'})}>Draft only</button><button className="btn btn-primary" disabled={!categories.length} onClick={() => setDialog({type:'setup'})}><Plus size={16}/> New service</button></div>
      <div className="catalog-table-wrap"><table className="catalog-table service-list"><thead><tr><th>Service</th><th>Category / platform</th><th>Service status</th><th>Policy review</th><th>Actions</th></tr></thead><tbody>{services.filter(s => matching(`${s.name} ${s.serviceCode} ${categoryName(s.categoryId)}`)).map(s => <tr key={s.id}><td><strong>{s.name}</strong><small>{s.serviceCode}</small><p className="catalog-ellipsis">{s.description}</p></td><td><strong className="catalog-mini">{categoryName(s.categoryId)}</strong><small>{platformName(s.platformId)}</small></td><td><Status value={s.status}/></td><td><Status value={s.policyStatus}/></td><td><div className="catalog-actions"><button onClick={() => setDialog({type:'service',record:s})}><Pencil size={13}/> Edit</button><button onClick={() => setDialog({type:'policy',record:s})}>Review</button>{s.status !== 'RETIRED' && <button onClick={() => promptStatus(s.status === 'ACTIVE' ? `Pause ${s.name}` : `Activate ${s.name}`, reason => catalogApi.serviceStatus(s.id,s.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE',reason))}>{s.status === 'ACTIVE' ? 'Pause' : 'Activate'}</button>}{s.status !== 'RETIRED' && <button className="catalog-danger" disabled={busy} onClick={() => {
          if(window.confirm('Delete “'+s.name+'” ('+s.serviceCode+')? It will disappear from the catalogue and cannot be reactivated. Existing orders and billing history will remain. The code stays reserved.'))
            void act(()=>catalogApi.serviceStatus(s.id,'RETIRED','Deleted by administrator from service catalogue'),'Service deleted. Existing orders are unchanged.');
        }}>Delete</button>}</div></td></tr>)}</tbody></table>{!services.length && <Empty label="Create a category, then add a service in DRAFT status."/>}</div>
      <p className="catalog-footnote"><ShieldCheck size={14}/> To activate: set an approved policy, ensure platform/category are active and create an approved tax-configured price version.</p>
    </>}

    {section === 'inputs' && <>
      {!services.length ? <Empty label="Create a service first, then configure customer inputs."/> : <>{selector}<div className="catalog-toolbar"><span>Input definitions for <strong>{selected?.name}</strong></span><button className="btn btn-primary" onClick={() => setDialog({type:'input'})}><Plus size={16}/> Add input field</button></div>{childError && <div className="catalog-inline-error">{childError}</div>}{childLoading ? <div className="catalog-loading">Loading input definitions…</div> : <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Input</th><th>Key / type</th><th>Validation</th><th>Status</th><th>Actions</th></tr></thead><tbody>{inputs.map(i => <tr key={i.id}><td><strong>{i.label}</strong><small>{i.helpText || 'No help text'}</small></td><td><code>{i.inputKey}</code><small>{i.inputType}</small></td><td>{i.required ? 'Required' : 'Optional'}{i.maxLength && <small>Max {i.maxLength} characters</small>}{i.allowedValues?.length ? <small>{i.allowedValues.join(' • ')}</small> : null}</td><td><Status value={i.active ? 'ACTIVE' : 'DISABLED'}/></td><td><div className="catalog-actions"><button onClick={() => setDialog({type:'input',record:i})}>Edit</button><button onClick={() => promptStatus(`${i.active ? 'Disable' : 'Enable'} ${i.label}`, reason => catalogApi.inputStatus(selectedService!,i.id,!i.active,reason))}>{i.active ? 'Disable' : 'Enable'}</button></div></td></tr>)}</tbody></table>{!inputs.length && <Empty label="No fields defined. Add safe URL, text, number or dropdown inputs."/>}</div>}</>}
      <p className="catalog-footnote"><AlertTriangle size={14}/> Changing an input resets policy approval and pauses an active service. Never request passwords, OTPs, session cookies or social-login secrets.</p>
    </>}

    {section === 'pricing' && <>
      {!services.length ? <Empty label="Create a service first, then add its first price version."/> : <>{selector}<div className="catalog-toolbar"><span>Immutable pricing history for <strong>{selected?.name}</strong></span>{!childLoading&&selectedService&&prices.some(p=>p.serviceId===selectedService&&!p.effectiveTo&&(p.taxMode!=='EXCLUSIVE'||Number(p.taxRatePercent)!==5))&&<button className="btn btn-secondary" disabled={busy} onClick={()=>{
 const current=prices.find(p=>p.serviceId===selectedService&&!p.effectiveTo);
 if(!current||!window.confirm('Create a new price version for '+selected?.name+' with 5% GST added to the current base rate? Check the applicable rate first. Existing orders will keep their original total.'))return;
 const {rateAmount,rateUnit,fixedPackageQuantity,minimumQuantity,maximumQuantity,minimumCharge}=current;
 void act(()=>catalogApi.addPrice(current.serviceId,{rateAmount,rateUnit,fixedPackageQuantity,minimumQuantity,maximumQuantity,minimumCharge,taxMode:'EXCLUSIVE',taxRatePercent:5,changeReason:'Admin applied 5% exclusive GST'}),'New GST price version saved')
}}>Apply 5% GST</button>}<button className="btn btn-primary" onClick={() => setDialog({type:'price'})}><Plus size={16}/> New price version</button></div>{childError && <div className="catalog-inline-error">{childError}</div>}{childLoading ? <div className="catalog-loading">Loading price history…</div> : <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Version</th><th>Rate</th><th>Quantity</th><th>Tax</th><th>Effective</th></tr></thead><tbody>{prices.map(p => <tr key={p.id}><td><strong>Version {p.versionNo}</strong><small>{p.effectiveTo === null ? 'Current' : 'Historical'}</small></td><td><strong>{amount(p.rateAmount)}</strong><small>{p.rateUnit.replaceAll('_',' ')}</small></td><td>{p.minimumQuantity} – {p.maximumQuantity}<small>Min charge {amount(p.minimumCharge)}</small></td><td><Status value={p.taxMode}/><small>{p.taxRatePercent ?? 0}%</small></td><td><small>From {date(p.effectiveFrom)}</small><small>To {date(p.effectiveTo)}</small></td></tr>)}</tbody></table>{!prices.length && <Empty label="No price version yet. Create one before publishing this service."/>}</div>}</>}
      <p className="catalog-footnote"><History size={14}/> New versions supersede the previous version; existing rate amounts are never edited. Confirm tax treatment with your CA before selecting a live tax mode.</p>
    </>}

    {section === 'policy' && <>
      <div className="catalog-info catalog-policy-note"><ShieldCheck size={18}/><div><strong>Compliance approval controls publishing</strong><span>Only policy-compliant content, consulting and management services may be approved. Review is recorded with the authenticated Super Admin, notes and timestamp.</span></div></div>
      <div className="catalog-toolbar"><div className="catalog-search"><Search size={17}/><input aria-label="Search policy reviews" placeholder="Search services for review" value={search} onChange={e => setSearch(e.target.value)}/></div><span>{services.filter(s=>s.policyStatus==='REVIEW_REQUIRED').length} awaiting review</span></div>
      <div className="catalog-table-wrap"><table className="catalog-table"><thead><tr><th>Service</th><th>Platform / category</th><th>Policy status</th><th>Availability</th><th>Action</th></tr></thead><tbody>{services.filter(s => matching(`${s.name} ${s.serviceCode}`)).map(s => <tr key={s.id}><td><strong>{s.name}</strong><small>{s.serviceCode}</small></td><td>{platformName(s.platformId)}<small>{categoryName(s.categoryId)}</small></td><td><Status value={s.policyStatus}/></td><td><Status value={s.status}/></td><td><button className="btn btn-secondary btn-small" disabled={s.status==='RETIRED'} onClick={() => setDialog({type:'policy',record:s})}><ShieldCheck size={13}/> Review policy</button></td></tr>)}</tbody></table>{!services.length && <Empty label="Services will appear here after creation."/>}</div>
    </>}

    {dialog?.type === 'platform' && <PlatformForm record={dialog.record} busy={busy} error={error} close={close} save={data => act(() => dialog.record ? catalogApi.updatePlatform(dialog.record.id,{name:data.name,officialPolicyUrl:data.officialPolicyUrl}) : catalogApi.createPlatform(data), dialog.record ? 'Platform updated' : 'Platform created')}/>}
    {dialog?.type === 'category' && <CategoryForm record={dialog.record} platforms={platforms} categories={categories} busy={busy} error={error} close={close} save={data => act(() => dialog.record ? catalogApi.updateCategory(dialog.record.id,data) : catalogApi.createCategory(data), dialog.record ? 'Category updated' : 'Category created')}/>}
    {dialog?.type === 'setup' && <Setup44 categories={categories} platforms={platforms} busy={busy} error={error} close={close} save={data=>act(async()=>{const created=await catalogApi.setupService(data);setSelectedService(created.id)},'Service published')}/>}
    {dialog?.type === 'service' && <ServiceForm record={dialog.record} platforms={platforms} categories={categories} busy={busy} error={error} close={close} save={data => act(() => dialog.record ? catalogApi.updateService(dialog.record.id,data) : catalogApi.createService({...data,serviceCode:codeify(data.serviceCode??"")}), dialog.record ? 'Service saved' : 'Service draft created')}/>}
    {dialog?.type === 'input' && selectedService && <InputForm record={dialog.record} busy={busy} error={error} close={close} save={data => act(() => dialog.record ? catalogApi.updateInput(selectedService,dialog.record.id,data) : catalogApi.createInput(selectedService,{...data,inputKey:codeify(data.inputKey).toLowerCase()}), dialog.record ? 'Input updated; approval reset' : 'Input created; approval reset')}/>}
    {dialog?.type === 'price' && selectedService && <PriceForm busy={busy} error={error} close={close} save={data => act(() => catalogApi.addPrice(selectedService,data), 'New immutable price version created')}/>}
    {dialog?.type === 'policy' && <PolicyForm record={dialog.record} busy={busy} error={error} close={close} save={data => act(() => catalogApi.reviewService(dialog.record.id,data), 'Policy decision saved')}/>}
  </div>;
}
function Empty({ label }: { label: string }) { return <div className="catalog-empty">{label}</div>; }

function PlatformForm({record,busy,error,close,save}: {record?:PlatformDto;busy:boolean;error:string;close:()=>void;save:(d:{code:string;name:string;officialPolicyUrl:string|null})=>void}) {
 const [name,setName]=useState(record?.name??''); const [code,setCode]=useState(record?.code??''); const [url,setUrl]=useState(record?.officialPolicyUrl??'');
 const submit=(e:FormEvent)=>{e.preventDefault();save({code:codeify(code),name:name.trim(),officialPolicyUrl:url.trim()||null});};
 return <DialogFrame title={record?'Edit platform':'Add platform'} subtitle="STEP 1 — Add the social channel first. The platform code controls its icon; no image upload is needed." onClose={close}><form className="catalog-form" onSubmit={submit}><div className="catalog-platform-preview"><PlatformIcon code={code} name={name} size={64}/><div><strong>{name||'Platform preview'}</strong><small>{code||'PLATFORM_CODE'}</small></div></div><Field label="Name"><input required maxLength={80} value={name} onChange={e=>{setName(e.target.value); if(!record) setCode(codeify(e.target.value));}} placeholder="Instagram"/></Field><Field label="Unique platform code" help="Stable after creation: INSTAGRAM, YOUTUBE, FACEBOOK, LINKEDIN, X, etc."><input required pattern="[A-Za-z][A-Za-z0-9_]{0,31}" disabled={!!record} maxLength={32} value={code} onChange={e=>setCode(codeify(e.target.value))}/></Field><Field label="Official policy URL (optional)"><input type="url" maxLength={500} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://..."/></Field>{error&&<div className="catalog-inline-error">{error}</div>}<Actions busy={busy} cancel={close} label={record?'Save platform':'Create platform'}/></form></DialogFrame>;
}
function CategoryForm({record,platforms,categories,busy,error,close,save}: {record?:CategoryDto;platforms:PlatformDto[];categories:CategoryDto[];busy:boolean;error:string;close:()=>void;save:(d:{platformId:number|null;parentId:number|null;name:string;slug:string;sortOrder:number})=>void}) {
 const [name,setName]=useState(record?.name??'');const [slug,setSlug]=useState(record?.slug??'');const [platform,setPlatform]=useState(String(record?.platformId??''));const [parent,setParent]=useState(String(record?.parentId??''));const [order,setOrder]=useState(String(record?.sortOrder??0));
 const parents=categories.filter(c=>c.id!==record?.id && (c.platformId===choice(platform)));
 const submit=(e:FormEvent)=>{e.preventDefault();save({name:name.trim(),slug:slugify(slug),platformId:choice(platform),parentId:choice(parent),sortOrder:Number(order)});};
 return <DialogFrame title={record?'Edit category':'New category'} subtitle="STEP 2 — Group the services customers will browse. Choose an active platform or all platforms." onClose={close}><form className="catalog-form" onSubmit={submit}><Field label="Category name"><input required maxLength={100} value={name} onChange={e=>{setName(e.target.value);if(!record)setSlug(slugify(e.target.value));}} placeholder="Content Planning"/></Field><Field label="Slug"><input required maxLength={120} value={slug} onChange={e=>setSlug(slugify(e.target.value))} placeholder="content-planning"/></Field><div className="catalog-form-row"><Field label="Platform"><select value={platform} onChange={e=>{setPlatform(e.target.value);setParent('');}}><option value="">All platforms</option>{platforms.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Parent category"><select value={parent} onChange={e=>setParent(e.target.value)}><option value="">Top-level</option>{parents.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div><Field label="Sort order"><input type="number" min="0" step="1" required value={order} onChange={e=>setOrder(e.target.value)}/></Field>{error&&<div className="catalog-inline-error">{error}</div>}<Actions busy={busy} cancel={close} label="Save category"/></form></DialogFrame>;
}
function ServiceForm({record,platforms,categories,busy,error,close,save}: {record?:ServiceDto;platforms:PlatformDto[];categories:CategoryDto[];busy:boolean;error:string;close:()=>void;save:(d:{confirmAndPublish?:boolean;expectedUpdatedAt?:string;serviceCode?:string;platformId:number|null;categoryId:number;name:string;description:string})=>void}) {
 const [name,setName]=useState(record?.name??'');const [code,setCode]=useState(record?.serviceCode??'');const [platform,setPlatform]=useState(String(record?.platformId??''));const [category,setCategory]=useState(String(record?.categoryId??''));const [description,setDescription]=useState(record?.description??'');
 const [confirmed,setConfirmed]=useState(false);
 const canPublish=record && ['ACTIVE','PAUSED'].includes(record.status) && !['REJECTED','SUSPENDED'].includes(record.policyStatus);
 const changed=record && (record.name!==name.trim() || record.description!==description.trim() || record.platformId!==choice(platform) || record.categoryId!==Number(category));
 const compatible=categories.filter(c=>c.platformId===null || c.platformId===choice(platform));
 const submit=(e:FormEvent)=>{e.preventDefault();if(!category)return;save({...(record?{confirmAndPublish:!!canPublish&&confirmed,expectedUpdatedAt:record.updatedAt}:{serviceCode:codeify(code)}),name:name.trim(),platformId:choice(platform),categoryId:Number(category),description:description.trim()});};
 return <DialogFrame title={record?'Edit service':'Create draft service'} subtitle={record?"Review your changes before publishing.":"Create a draft, then add inputs, pricing and review."} onClose={close}><form className="catalog-form" onSubmit={submit} onChangeCapture={e=>{if((e.target as HTMLInputElement).name!=="publish48")setConfirmed(false)}}><Field label="Service name"><input required maxLength={160} value={name} onChange={e=>{setName(e.target.value);if(!record)setCode(codeify(e.target.value));}} placeholder="Instagram Profile Audit"/></Field><Field label="Unique code"><input required disabled={!!record} pattern="[A-Za-z][A-Za-z0-9_]{0,39}" maxLength={40} value={code} onChange={e=>setCode(codeify(e.target.value))}/></Field><div className="catalog-form-row"><Field label="Platform"><select value={platform} onChange={e=>{setPlatform(e.target.value);setCategory('');}}><option value="">All platforms</option>{platforms.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Category"><select value={category} required onChange={e=>setCategory(e.target.value)}><option value="">Choose category</option>{compatible.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field></div><div className="catalog-guide-field-help"><strong>Description tip:</strong> Customers see this before paying. Explain the outcome, deliverables, turnaround and what is NOT included. Avoid vague promises or guaranteed follower/engagement claims.</div><Field label="Detailed service description" help="This text appears on the customer-facing service detail and is reviewed during policy approval."><textarea required rows={6} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Who is this service for? What will the customer receive? How long will it take? What is excluded?"/></Field><div className="catalog-description-example"><strong>Example description — edit to match your real service</strong><p>We review your public business profile and deliver a written audit with actionable recommendations within 3 working days. Includes profile positioning, bio and content suggestions. Does not include posting access, paid ad spend or guaranteed follower growth.</p>{!record && <button type="button" onClick={() => setDescription('We review your public business profile and deliver a written audit with actionable recommendations within 3 working days. Includes profile positioning, bio and content suggestions. Does not include posting access, paid ad spend or guaranteed follower growth.')}>Use example as a starting point</button>}</div>{canPublish && <label style={{display:'flex',alignItems:'flex-start',gap:10,fontSize:14,lineHeight:1.5}}>
 <input name="publish48" type="checkbox" style={{width:20,height:20,flexShrink:0}} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
 I reviewed the service and its customer inputs for policy compliance. Approve and publish now.
 </label>}
 {changed&&!confirmed&&<p role="status">Saving changes resets approval. {record.status==='ACTIVE'?'This will pause the service.':'Review and activate it to publish.'}</p>}
 {error&&<div className="catalog-inline-error">{error}</div>}<Actions busy={busy} cancel={close} label={!record?'Create draft':confirmed?'Save & publish':changed&&record.status==='ACTIVE'?'Save & pause':'Save changes'}/></form></DialogFrame>;
}
function InputForm({record,busy,error,close,save}: {record?:InputDto;busy:boolean;error:string;close:()=>void;save:(d:InputWrite & {inputKey:string})=>void}) {
 const [key,setKey]=useState(record?.inputKey??'');const [label,setLabel]=useState(record?.label??'');const [type,setType]=useState<InputType>(record?.inputType??'URL');const [required,setRequired]=useState(record?.required??true);const [help,setHelp]=useState(record?.helpText??'');const [maxLength,setMaxLength]=useState(String(record?.maxLength??500));const [min,setMin]=useState(String(record?.minNumber??''));const [max,setMax]=useState(String(record?.maxNumber??''));const [options,setOptions]=useState(record?.allowedValues?.join('\n')??'');const [order,setOrder]=useState(String(record?.sortOrder??0));
 const submit=(e:FormEvent)=>{e.preventDefault();save({inputKey:key,label:label.trim(),inputType:type,required,helpText:help.trim()||null,maxLength:type==='URL'||type==='TEXT'?Number(maxLength)||null:null,minNumber:type==='NUMBER'&&min!==''?Number(min):null,maxNumber:type==='NUMBER'&&max!==''?Number(max):null,allowedValues:type==='SELECT'?options.split(/[,\n]+/).map(x=>x.trim()).filter(Boolean):null,sortOrder:Number(order)});};
 return <DialogFrame title={record?'Edit input':'Add customer input'} subtitle="Define only the public URLs, briefs and other safe inputs required for this service." onClose={close}><form className="catalog-form" onSubmit={submit}><div className="catalog-guide-field-help"><strong>What is an input?</strong> It is information a customer supplies when ordering. Example: a required public Instagram profile URL with help text “Paste your public profile link”. Never ask for credentials or OTPs.</div><div className="catalog-form-row"><Field label="Input key"><input required disabled={!!record} pattern="[a-z][a-z0-9_]{0,47}" maxLength={48} value={key} onChange={e=>setKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,'_'))} placeholder="profile_url"/></Field><Field label="Input type"><select value={type} onChange={e=>setType(e.target.value as InputType)}>{(['URL','TEXT','NUMBER','SELECT'] as const).map(t=><option key={t}>{t}</option>)}</select></Field></div><Field label="Display label"><input required maxLength={120} value={label} onChange={e=>setLabel(e.target.value)} placeholder="Public profile URL"/></Field><Field label="Help text"><input maxLength={500} value={help} onChange={e=>setHelp(e.target.value)} placeholder="Share a public link, not your login"/></Field>{(type==='URL'||type==='TEXT')&&<Field label="Maximum characters"><input type="number" min="1" max={type==='URL'?2048:65535} value={maxLength} onChange={e=>setMaxLength(e.target.value)}/></Field>}{type==='NUMBER'&&<div className="catalog-form-row"><Field label="Minimum number (optional)"><input type="number" step="any" value={min} onChange={e=>setMin(e.target.value)}/></Field><Field label="Maximum number (optional)"><input type="number" step="any" value={max} onChange={e=>setMax(e.target.value)}/></Field></div>}{type==='SELECT'&&<Field label="Dropdown options" help="One option per line; 1–100 distinct choices."><textarea required rows={4} value={options} onChange={e=>setOptions(e.target.value)} placeholder="Content\nBranding\nStrategy"/></Field>}<div className="catalog-form-row"><Field label="Sort order"><input type="number" min="0" max="65535" required value={order} onChange={e=>setOrder(e.target.value)}/></Field><label className="catalog-checkbox"><input type="checkbox" checked={required} onChange={e=>setRequired(e.target.checked)}/> Required field</label></div>{error&&<div className="catalog-inline-error">{error}</div>}<Actions busy={busy} cancel={close} label="Save input"/></form></DialogFrame>;
}
function PriceForm({busy,error,close,save}: {busy:boolean;error:string;close:()=>void;save:(d:PriceWrite)=>void}) {
 const [rate,setRate]=useState('');const [unit,setUnit]=useState<RateUnit>('PER_UNIT');const [min,setMin]=useState('1');const [max,setMax]=useState('100');const [packageQuantity,setPackageQuantity]=useState('1');const [minimumCharge,setMinimumCharge]=useState('0');const [taxMode,setTaxMode]=useState<TaxMode>('EXCLUSIVE');const [taxRate,setTaxRate]=useState('5');const [reason,setReason]=useState('');
 const submit=(e:FormEvent)=>{e.preventDefault();const fixed=unit==='FIXED';const n=fixed?Number(packageQuantity):Number(min);const x=fixed?Number(packageQuantity):Number(max);if(!Number.isInteger(n)||!Number.isInteger(x)||n<1||x<n)return;save({rateAmount:Number(rate),rateUnit:unit,fixedPackageQuantity:fixed?Number(packageQuantity):null,minimumQuantity:n,maximumQuantity:x,minimumCharge:Number(minimumCharge),taxMode,taxRatePercent:taxMode==='EXCLUSIVE'||taxMode==='INCLUSIVE'?Number(taxRate):null,changeReason:reason.trim()});};
 return <DialogFrame title="Create price version" subtitle="The backend assigns the version number, closes the previous price and records the change." onClose={close}><form className="catalog-form" onSubmit={submit}><div className="catalog-guide-field-help"><strong>Choose the right unit:</strong> Per unit = price for one deliverable; Per 1,000 = price for a group of 1,000 allowed deliverables; Fixed = one package. Tax treatment must follow your CA-approved configuration.</div><div className="catalog-form-row"><Field label="Rate amount (INR)"><input type="number" min="0.000001" max="999999999999" step="0.000001" required value={rate} onChange={e=>setRate(e.target.value)}/></Field><Field label="Rate unit"><select value={unit} onChange={e=>setUnit(e.target.value as RateUnit)}><option value="PER_UNIT">Per unit</option><option value="PER_1000">Per 1,000</option><option value="FIXED">Fixed package</option></select></Field></div>{unit==='FIXED'?<Field label="Exact fixed package quantity"><input type="number" min="1" step="1" required value={packageQuantity} onChange={e=>setPackageQuantity(e.target.value)}/></Field>:<div className="catalog-form-row"><Field label="Minimum quantity"><input type="number" min="1" step="1" required value={min} onChange={e=>setMin(e.target.value)}/></Field><Field label="Maximum quantity"><input type="number" min="1" step="1" required value={max} onChange={e=>setMax(e.target.value)}/></Field></div>}<Field label="Minimum charge (INR)"><input type="number" min="0" step="0.01" required value={minimumCharge} onChange={e=>setMinimumCharge(e.target.value)}/></Field><div className="catalog-form-row"><Field label="Tax treatment" help="Requires professional approval before offering real-money services."><select value={taxMode} onChange={e=>setTaxMode(e.target.value as TaxMode)}><option value="NOT_CONFIGURED">Not configured (not publishable)</option><option value="NONE">None (only if approved)</option><option value="EXCLUSIVE">Exclusive</option><option value="INCLUSIVE">Inclusive</option></select></Field>{(taxMode==='EXCLUSIVE'||taxMode==='INCLUSIVE')&&<Field label="GST percentage · verify before saving"><input type="number" min="0" max="100" step="0.0001" required value={taxRate} onChange={e=>setTaxRate(e.target.value)}/></Field>}</div><Field label="Why is the price changing?"><textarea required maxLength={1000} rows={3} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Initial price / reason for this revision"/></Field>{error&&<div className="catalog-inline-error">{error}</div>}<Actions busy={busy} cancel={close} label="Create immutable version"/></form></DialogFrame>;
}
function PolicyForm({record,busy,error,close,save}: {record:ServiceDto;busy:boolean;error:string;close:()=>void;save:(d:{policyStatus:'APPROVED'|'SUSPENDED'|'REJECTED';policyReferenceUrl:string|null;reviewNotes:string;confirmedCompliant:boolean})=>void}) {
 const [status,setStatus]=useState<'APPROVED'|'SUSPENDED'|'REJECTED'>('APPROVED');const [url,setUrl]=useState(record.policyReferenceUrl??'');const [notes,setNotes]=useState(record.policyReviewNotes??'');const [confirmed,setConfirmed]=useState(false);
 const submit=(e:FormEvent)=>{e.preventDefault();save({policyStatus:status,policyReferenceUrl:url.trim()||null,reviewNotes:notes.trim(),confirmedCompliant:status==='APPROVED'&&confirmed});};
 return <DialogFrame title={`Review: ${record.name}`} subtitle="Policy approval is separate from activation, and is logged with your Super Admin identity." onClose={close}><form className="catalog-form" onSubmit={submit}><div className="catalog-guide-field-help"><strong>Before approval:</strong> Review the actual service description, inputs, deliverables and platform policy. Approval does not publish a service by itself; after approval return to Services and activate it.</div><div className="catalog-review-desc">{record.description}</div><Field label="Decision"><select value={status} onChange={e=>{setStatus(e.target.value as typeof status);setConfirmed(false);}}><option value="APPROVED">Approve</option><option value="SUSPENDED">Suspend</option><option value="REJECTED">Reject</option></select></Field><Field label="Official policy reference URL (optional)"><input type="url" maxLength={500} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://..."/></Field><Field label="Review notes / justification"><textarea required maxLength={1000} rows={4} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Evidence of compliance and specific terms"/></Field>{status==='APPROVED'&&<label className="catalog-checkbox catalog-confirm"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I have reviewed this service and confirm it complies with the platform rules. No artificial engagement or collection of social account credentials.</label>}{error&&<div className="catalog-inline-error">{error}</div>}<Actions busy={busy} cancel={close} label="Record decision"/></form></DialogFrame>;
}

type Field44={label:string;kind:InputType;required:boolean;help:string;options:string};
function Setup44({categories,platforms,busy,error,close,save}:{
 categories:CategoryDto[];platforms:PlatformDto[];busy:boolean;error:string;close:()=>void;save:(body:unknown)=>void
}){
 const [category,setCategory]=useState('');
 const [platform,setPlatform]=useState('');
 const [name,setName]=useState('');
 const [unit,setUnit]=useState<RateUnit>('PER_UNIT');
 const [gst,setGst]=useState('5');
 const [rate,setRate]=useState('');
 const [fields,setFields]=useState<Field44[]>([]);
 const [approved,setApproval]=useState(false);
 const [issue,setIssue]=useState('');
 const cat=categories.find(c=>c.id===Number(category));
 const channel=platforms.find(p=>p.id===(cat?.platformId??Number(platform)));
 const fixed=unit==='FIXED';
 const update=(index:number,change:Partial<Field44>)=>setFields(old=>old.map((f,i)=>i===index?{...f,...change}:f));
 function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();
   if(!approved||busy||!cat)return;
   const form=new FormData(e.currentTarget);
   const read=(key:string)=>String(form.get(key)??'').trim();
   const min=Number(read('min')),max=fixed?min:Number(read('max'));
   if(max<min)return setIssue('Maximum quantity must be at least the minimum.');
   const labels=fields.map(f=>f.label.trim().toLowerCase());
   if(labels.includes('')||new Set(labels).size!==labels.length)return setIssue('Give each input a different label.');
   const inputs=fields.map((f,i)=>({
     inputKey:'field_'+(i+1),label:f.label.trim(),inputType:f.kind,required:f.required,
     helpText:f.help.trim()||null,sortOrder:i+1,maxLength:f.kind==='NUMBER'?null:2000,
     allowedValues:f.kind==='SELECT'?f.options.split(',').map(x=>x.trim()).filter(Boolean):null
   }));
   setIssue('');
   save({service:{serviceCode:read('code')||('SVC_'+codeify(name)).slice(0,40),name:name.trim(),
     description:read('description'),categoryId:cat.id,platformId:cat.platformId??choice(platform)},
     inputs,price:{rateAmount:Number(rate),rateUnit:unit,minimumQuantity:min,maximumQuantity:max,
     minimumCharge:0,fixedPackageQuantity:fixed?min:null,taxMode:'EXCLUSIVE',taxRatePercent:Number(gst),
     changeReason:'Initial price at publication'},reviewNotes:read('notes'),policyReferenceUrl:read('policy')||null,approved});
 }
 return <DialogFrame title="New service" subtitle="Set up the customer form, pricing and review in one place." onClose={close}>
 <form className="catalog-form setup44" onSubmit={submit} onChange={e=>{if((e.target as HTMLInputElement).name!=='approval')setApproval(false)}}>
 <fieldset disabled={busy}>
 <legend>01 · Service details</legend>
 <Field label="Service name"><input required maxLength={160} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Product photo editing"/></Field>
 <Field label="Service code · auto-filled if blank"><input name="code" pattern="[A-Za-z][A-Za-z0-9_]{0,39}" maxLength={40} placeholder={('SVC_'+codeify(name)).slice(0,40)}/></Field>
 <Field label="Category"><select required value={category} onChange={e=>{setCategory(e.target.value);setPlatform('')}}><option value="">Choose category</option>
 {categories.filter(c=>c.status==='ACTIVE').map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></Field>
 <Field label="Platform"><select disabled={cat?.platformId!=null} value={cat?.platformId??platform} onChange={e=>setPlatform(e.target.value)}><option value="">All platforms</option>
 {platforms.filter(p=>p.status==='ACTIVE').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
 <Field label="What the customer receives"><textarea name="description" required rows={3} maxLength={4000} placeholder="Deliverables, turnaround and exclusions"/></Field>
 </fieldset>
 <fieldset disabled={busy}><legend>02 · Customer inputs ({fields.length})</legend>
 <p>Add only the information needed for delivery. Leave empty if none is required.</p>
 {fields.map((f,i)=><div className="field44" key={i}>
 <Field label={'Field '+(i+1)}><input required maxLength={120} placeholder="e.g. Public product link" value={f.label} onChange={e=>update(i,{label:e.target.value})}/></Field>
 <Field label="Format"><select value={f.kind} onChange={e=>update(i,{kind:e.target.value as InputType})}><option value="TEXT">Text</option><option value="URL">Public link</option><option value="NUMBER">Number</option><option value="SELECT">Dropdown</option></select></Field>
 {f.kind==='SELECT'&&<Field label="Choices separated by commas"><input required value={f.options} onChange={e=>update(i,{options:e.target.value})}/></Field>}
 <Field label="Hint (optional)"><input maxLength={500} value={f.help} onChange={e=>update(i,{help:e.target.value})}/></Field>
 <label><input type="checkbox" checked={f.required} onChange={e=>update(i,{required:e.target.checked})}/> Required</label>
 <button type="button" className="btn btn-secondary" onClick={()=>setFields(fields.filter((_,k)=>k!==i))}>Remove</button></div>)}
 <button className="btn btn-secondary" disabled={fields.length>=30} type="button" onClick={()=>setFields([...fields,{label:'',required:true,kind:'TEXT',help:'',options:''}])}>+ Add customer input</button></fieldset>
 <fieldset disabled={busy}><legend>03 · Pricing</legend>
 <Field label="Rate (₹)"><input type="number" required min="0.000001" step="0.000001" value={rate} onChange={e=>setRate(e.target.value)}/></Field>
 <Field label="Unit"><select value={unit} onChange={e=>setUnit(e.target.value as RateUnit)}><option value="PER_UNIT">Per unit</option><option value="PER_1000">Per 1,000</option><option value="FIXED">Fixed package</option></select></Field>
 <Field label={fixed?'Package quantity':'Minimum quantity'}><input name="min" required type="number" min={1} defaultValue={1}/></Field>
 {!fixed&&<Field label="Maximum quantity"><input name="max" required type="number" min={1} defaultValue={100}/></Field>}
 <Field label="GST added to base rate (%)"><input type="number" min={0} max={100} step="0.0001" required value={gst} onChange={e=>setGst(e.target.value)}/></Field>
 <p>Example for ₹100 before GST · {amount(100+Number(gst))} including GST</p>
 </fieldset>
 <fieldset disabled={busy}><legend>04 · Privacy and policy review</legend>
 {channel?.officialPolicyUrl&&/^https?:\/\//i.test(channel.officialPolicyUrl)&&<a href={safeLink(channel.officialPolicyUrl)} target="_blank" rel="noreferrer">Read {channel.name} policy</a>}
 <Field label="Policy reference URL (optional)"><input type="url" name="policy" maxLength={500} placeholder="https://…"/></Field>
 <Field label="Review notes"><textarea required name="notes" maxLength={1000} placeholder="What did you check?"/></Field>
 <label className="accept44"><input required type="checkbox" name="approval" checked={approved} onChange={e=>setApproval(e.target.checked)}/>I reviewed this service, all input fields, privacy requirements, platform rules and GST rate. No passwords, OTPs or access secrets are required. I approve publication.</label>
 </fieldset>
 {(issue||error)&&<div className="catalog-inline-error" role="alert">{issue||error}</div>}
 <Actions busy={busy||!approved} cancel={close} label="Approve & publish"/>
 </form></DialogFrame>;
}
