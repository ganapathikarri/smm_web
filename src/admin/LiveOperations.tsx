import { safeLink } from "../safeLink";
import { ProviderPanel, ProviderJob } from "./Provider";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ClipboardList,
  RefreshCw,
  ShieldCheck,
  Wallet,
  AlertTriangle,
  Search,
  Receipt,
  CheckCircle2,
  CircleHelp,
  CreditCard,
} from "lucide-react";
import { adminApi, type AdminOrderAction } from "../api/adminApi";
import type { OrderDto } from "../api/customerApi";
import { inr, when } from "../api/customerApi";
import { ApiError } from "../api/http";
import "./live-admin.css";

export function useRemote<T>(get: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    get()
      .then((v) => {
        if (active) setData(v);
      })
      .catch((e) => {
        if (active) {
          setData(null);
          setError(e);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [...deps, tick]);
  return { data, error, loading, reload: () => setTick((t) => t + 1) };
}
export function RequestState({
  error,
  onRetry,
  context,
}: {
  error: Error | null;
  onRetry: () => void;
  context: string;
}) {
  const code = error instanceof ApiError ? error.status : null;
  const heading =
    code === 404
      ? "This section is unavailable"
      : code === 401
        ? "Admin session expired"
        : code === 403
          ? "Permission required"
          : "Unable to load data";
  return (
    <div className="la-error" role="alert">
      <AlertTriangle size={18} />
      <div>
        <strong>{heading}</strong>
        <p>
          {context}. {error?.message ?? "Please try again."}
        </p>
      </div>
      <button onClick={onRetry}>
        <RefreshCw size={14} /> Retry
      </button>
    </div>
  );
}
function Metric({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: string;
  note: string;
  icon: ReactNode;
}) {
  return (
    <div className="la-metric">
      <div className="la-metric-head">
        <span>{label}</span>
        <i>{icon}</i>
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}
function TopupsSummary({ refreshKey }: { refreshKey: number }) {
  const report = useRemote(() => adminApi.topupSummary(), [refreshKey]);
  return (
    <section className="la-group">
      <div className="la-group-title">
        <div>
          <span className="la-kicker">
            FINANCIAL MONITORING · VERIFIED CREDITS
          </span>
          <h2>Wallet top-ups</h2>
          <p>
            Only successfully credited top-ups count towards the total. This is{" "}
            <b>not</b> bank settlement revenue.
          </p>
        </div>
        <button
          className="la-refresh"
          onClick={report.reload}
          disabled={report.loading}
        >
          <RefreshCw size={16} /> Refresh
        </button>
      </div>
      {report.error ? (
        <RequestState
          error={report.error}
          onRetry={report.reload}
          context="Could not read top-up totals"
        />
      ) : (
        <div className="la-metrics">
          <Metric
            label="Total credited top-ups"
            value={report.data ? inr(report.data.totalCreditedAmount) : "—"}
            note="All-time verified wallet credits"
            icon={<Wallet size={19} />}
          />
          <Metric
            label="Successful top-ups"
            value={report.data ? String(report.data.creditedCount) : "—"}
            note="CREDITED only"
            icon={<CheckCircle2 size={19} />}
          />
          <Metric
            label="Pending top-ups"
            value={report.data ? String(report.data.pendingCount) : "—"}
            note="Awaiting verification"
            icon={<Clock3 size={19} />}
          />
          <Metric
            label="Review required"
            value={report.data ? String(report.data.reviewCount) : "—"}
            note="Check exceptions"
            icon={<AlertTriangle size={19} />}
          />
        </div>
      )}
    </section>
  );
}

const options = [
  "",
  "PENDING_ADMIN_REVIEW",
  "ACCEPTED",
  "IN_PROGRESS",
  "PARTIALLY_COMPLETED",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
  "FAILED",
];
function Status({ value }: { value: string }) {
  const cls = /COMPLETED|CREDITED|ACCEPTED/.test(value)
    ? "good"
    : /FAILED|REJECTED|CANCELLED/.test(value)
      ? "bad"
      : "wait";
  return (
    <span className={`la-status la-${cls}`}>{value.replaceAll("_", " ")}</span>
  );
}
function OrderTable({
  orders,
  loading,
  onSelect,
}: {
  orders: OrderDto[];
  loading: boolean;
  onSelect: (n: string) => void;
}) {
  return (
    <div className="la-table-scroller">
      <table className="la-table orders44">
        <thead>
          <tr>
            <th>CUSTOMER</th>
            <th>SERVICE</th>
            <th>AMOUNT</th>
            <th>DATE</th>
            <th>STATUS</th>
            <th>DETAILS</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.orderNumber}>
              <td>
                <strong>{o.displayName || "Customer"}</strong>
              </td>
              <td>{o.serviceName}</td>
              <td className="la-num">{inr(o.total)}</td>
              <td>{when(o.submittedAt)}</td>
              <td>
                <Status value={o.status} />
              </td>
              <td>
                <button
                  className="la-small-action"
                  onClick={() => onSelect(o.orderNumber)}
                >
                  View <ArrowUpRight size={14} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {loading && <div className="la-empty">Loading orders…</div>}
      {!loading && !orders.length && (
        <div className="la-empty">No orders found.</div>
      )}
    </div>
  );
}
const allowedActions: Record<string, AdminOrderAction["action"][]> = {
  PENDING_ADMIN_REVIEW: ["COMPLETED", "ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["COMPLETED", "IN_PROGRESS", "REJECTED", "CANCELLED", "PROGRESS"],
  IN_PROGRESS: [
    "COMPLETED",
    "PROGRESS",
    "PARTIALLY_COMPLETED",
    "FAILED",
    "CANCELLED",
  ],
};
export function AdminOrderDetail({
  number,
  onClose,
  onChanged,
}: {
  number: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const details = useRemote(() => adminApi.order(number), [number]);
  const [action, setAction] = useState<AdminOrderAction["action"]>("COMPLETED");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [success, setSuccess] = useState("");
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [number, onClose]);
  const [managed, setManaged] = useState(true);
  const o = details.data?.order;
  const choices = allowedActions[o?.status ?? ""] ?? [];
  useEffect(() => {
    if (choices.length) setAction(choices[0]);
  }, [o?.status]);
  const [confirmed, setConfirmed] = useState(false);
  const needsReason = [
    "REJECTED",
    "FAILED",
    "CANCELLED",
    "PARTIALLY_COMPLETED",
  ].includes(action);
  const needsNote = needsReason || action === "PROGRESS";
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!o || busy || !choices.includes(action)) return;
    setMsg("");
    setSuccess("");
    if (needsReason && (!reason.trim() || !customerNote.trim())) {
      setMsg("Reason code and customer-visible note required.");
      return;
    }
    if (needsNote && !customerNote.trim()) {
      setMsg("A customer-visible update is required.");
      return;
    }
    const quantityCompleted =
      ["PARTIALLY_COMPLETED", "PROGRESS"].includes(action) && qty.trim()
        ? Number(qty)
        : undefined;
    if (
      quantityCompleted !== undefined &&
      (!Number.isSafeInteger(quantityCompleted) || quantityCompleted < 0)
    ) {
      setMsg("Enter a valid whole number of completed units.");
      return;
    }
    if (
      action === "PARTIALLY_COMPLETED" &&
      (quantityCompleted === undefined ||
        quantityCompleted < 1 ||
        quantityCompleted >= o.quantity)
    ) {
      setMsg(`Quantity must be between 1 and ${o.quantity - 1}.`);
      return;
    }
    if (!confirmed) {
      const form = e.currentTarget;
      setConfirmed(true);
      requestAnimationFrame(() =>
        form
          .querySelector(".la-modal-actions")
          ?.scrollIntoView({ block: "nearest" }),
      );
      return;
    }
    setConfirmed(false);
    setBusy(true);
    try {
      await adminApi.orderAction(number, {
        action,
        reasonCode: needsReason ? reason.trim() : undefined,
        quantityCompleted,
        customerNote: customerNote.trim() || undefined,
        internalNote: internalNote.trim() || undefined,
      });
      setSuccess("Order updated successfully.");
      requestAnimationFrame(() =>
        document
          .querySelector(".la-inline-good")
          ?.scrollIntoView({ block: "center" }),
      );
      setReason("");
      setCustomerNote("");
      setInternalNote("");
      setQty("");
      details.reload();
      onChanged();
      window.dispatchEvent(new Event("nh-order-changed"));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="la-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="la-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${number}`}
      >
        <div className="la-modal-head">
          <div>
            <span className="la-kicker">ORDER DETAILS</span>
            <h2>{o?.displayName || "Customer"}</h2>
            <small>{number}</small>
          </div>
          <button onClick={onClose} aria-label="Close order details">
            ✕
          </button>
        </div>
        {details.error ? (
          <RequestState
            error={details.error}
            context="Order detail"
            onRetry={details.reload}
          />
        ) : !o ? (
          <div className="la-empty">Loading order…</div>
        ) : (
          <div className="la-detail-content">
            <div className="la-order-summary">
              <div>
                <small>Service</small>
                <strong>{o.serviceName}</strong>
              </div>
              <div>
                <small>Total reserved</small>
                <strong>{inr(o.total)}</strong>
              </div>
              <div>
                <small>Quantity</small>
                <strong>{o.quantity}</strong>
              </div>
              <div>
                <small>Status</small>
                <Status value={o.status} />
              </div>
            </div>
            <ProviderJob
              number={number}
              status={o.status}
              changed={onChanged}
              managed={setManaged}
            />
            {success && (
              <div role="status" className="la-inline-good">
                <Check size={16} />
                {success}
              </div>
            )}
            <section className="la-detail-block inputs44">
              <h3>
                Customer details · {details.data?.inputs?.length ?? 0} submitted
                fields
              </h3>
              {details.data?.inputs?.map((i) => (
                <InputValue
                  key={i.key}
                  label={i.label}
                  value={i.value}
                  type={i.type}
                />
              ))}
              {!details.data?.inputs?.length && (
                <p>No service fields were submitted.</p>
              )}
              {o.customerNote && (
                <InputValue
                  label="Instructions"
                  type="TEXT"
                  value={o.customerNote}
                />
              )}
              <p>
                Subtotal {inr(o.subtotal)} · GST {inr(o.taxAmount)} · Total{" "}
                {inr(o.total)}
              </p>
            </section>
            <div className="la-detail-block">
              <h3>Order history</h3>
              {(details.data?.history ?? []).map((h, i) => (
                <div className="la-history" key={i}>
                  <Status value={h.toStatus} />
                  <span>{when(h.at)}</span>
                  <small>{h.note || h.reasonCode || "—"}</small>
                </div>
              ))}
            </div>
            {!managed && !!choices.length && (
              <form
                className="la-action-form"
                onChange={() => setConfirmed(false)}
                onSubmit={submit}
              >
                <h3>Manage fulfilment</h3>
                <label>
                  Action
                  <select
                    value={action}
                    onChange={(e) => {
                      setAction(e.target.value as AdminOrderAction["action"]);
                      setReason("");
                      setQty("");
                      setMsg("");
                    }}
                  >
                    {choices.map((c) => (
                      <option key={c} value={c}>
                        {c.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
                {(action === "PARTIALLY_COMPLETED" ||
                  action === "PROGRESS") && (
                  <label>
                    Completed quantity
                    <input
                      type="number"
                      min="0"
                      max={o.quantity}
                      step="1"
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      placeholder="Completed units"
                      required={action === "PARTIALLY_COMPLETED"}
                    />
                  </label>
                )}
                {needsReason && (
                  <label>
                    Reason code
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={40}
                      pattern="[A-Za-z0-9_-]+"
                      placeholder="e.g. CUSTOMER_REQUEST"
                      required
                    />
                  </label>
                )}
                <label>
                  Customer-visible note
                  <textarea
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    maxLength={1000}
                    rows={2}
                    required={needsNote}
                    placeholder="Brief update the customer can read"
                  />
                </label>
                <label>
                  Internal note (optional)
                  <textarea
                    value={internalNote}
                    onChange={(e) => setInternalNote(e.target.value)}
                    maxLength={1000}
                    rows={2}
                    placeholder="Only admin can see this"
                  />
                </label>
                {msg && (
                  <div role="alert" className="la-inline-error">
                    {msg}
                  </div>
                )}
                {confirmed && (
                  <p className="confirm45" role="status">
                    {action === "COMPLETED"
                      ? `Complete this order and capture ${inr(o.total)} from reserved funds?`
                      : `Confirm ${action.replaceAll("_", " ").toLowerCase()} for this order?`}
                  </p>
                )}
                <div className="la-modal-actions">
                  <button
                    className="la-secondary"
                    type="button"
                    onClick={onClose}
                  >
                    Close
                  </button>
                  <button className="la-primary" type="submit" disabled={busy}>
                    {busy
                      ? "Saving…"
                      : confirmed
                        ? "Confirm update"
                        : action === "COMPLETED"
                          ? "Mark completed"
                          : "Save order update"}
                  </button>
                </div>
              </form>
            )}
            {!choices.length && (
              <div className="la-info">
                This order has no available actions in its current status.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
export function AdminOrdersLive({
  refreshKey,
  target,
  clear,
  initialStatus = "",
}: {
  initialStatus?: string;
  refreshKey: number;
  target?: { number: string };
  clear: () => void;
}) {
  const [status, setStatus] = useState(
    options.includes(initialStatus) ? initialStatus : "",
  );
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    if (target) {
      setPicked(target.number);
      clear();
    }
  }, [target]);
  const list = useRemote(
    () => adminApi.orders({ status: status || undefined, page, size: 20 }),
    [status, page, refreshKey],
  );
  return (
    <div className="la-shell">
      <ProviderPanel openOrder={setPicked} />
      <section className="la-panel">
        <div className="la-panel-title">
          <div>
            <span className="la-kicker">FULFILMENT</span>
            <h2>Order management</h2>
            <p>
              Approve, progress, complete or reject customer requests with an
              audit trail.
            </p>
          </div>
          <button className="la-refresh" onClick={list.reload}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        <div className="la-filters">
          <label htmlFor="la-order-status">Status</label>
          <select
            id="la-order-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            {options.map((s) => (
              <option key={s} value={s}>
                {s ? s.replaceAll("_", " ") : "All statuses"}
              </option>
            ))}
          </select>
          <span>{list.data?.totalItems ?? "—"} orders</span>
        </div>
        {list.data?.totalItems === 0 && !list.loading && !list.error && (
          <div className="la-orders-empty-note">
            <CircleHelp size={18} />
            <div>
              <strong>
                {status
                  ? "No orders match this status"
                  : "No customer service orders have been placed yet"}
              </strong>
              <p>
                {status
                  ? "Choose All statuses to see the full order queue."
                  : "A successful wallet top-up does not create an order. Customers must select a service, get a quote, and confirm Place Order for it to appear here."}
              </p>
            </div>
          </div>
        )}
        {list.error ? (
          <RequestState
            error={list.error}
            context="Order list"
            onRetry={list.reload}
          />
        ) : (
          <>
            <OrderTable
              orders={list.data?.items ?? []}
              loading={list.loading}
              onSelect={setPicked}
            />
            <Pagination
              page={page}
              totalPages={list.data?.totalPages ?? 0}
              onPage={setPage}
            />
          </>
        )}
      </section>
      {picked && (
        <AdminOrderDetail
          number={picked}
          onClose={() => setPicked(null)}
          onChanged={list.reload}
        />
      )}
    </div>
  );
}
function Pagination({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (n: number) => void;
}) {
  return (
    <div className="la-pagination">
      <span>
        Page {totalPages ? page + 1 : 0} of {totalPages}
      </span>
      <div>
        <button
          disabled={page <= 0}
          onClick={() => onPage(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={18} />
        </button>
        <button
          disabled={page >= totalPages - 1}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
export function AdminFinanceLive({ refreshKey }: { refreshKey: number }) {
  const [page, setPage] = useState(0);
  const list = useRemote(() => adminApi.topups(page, 20), [refreshKey, page]);
  return (
    <div className="la-shell">
      <TopupsSummary refreshKey={refreshKey} />
      <section className="la-panel">
        <div className="la-panel-title">
          <div>
            <h3>Top-up transactions</h3>
            <p>Verified credits, outstanding requests and review items</p>
          </div>
          <button className="la-refresh" onClick={list.reload}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        {list.error ? (
          <RequestState
            error={list.error}
            context="Top-up list"
            onRetry={list.reload}
          />
        ) : (
          <div className="la-table-scroller">
            <table className="la-table">
              <thead>
                <tr>
                  <th>REFERENCE</th>
                  <th>CUSTOMER ID</th>
                  <th>AMOUNT</th>
                  <th>CREATED</th>
                  <th>CREDITED</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {(list.data?.items ?? []).map((t) => (
                  <tr key={t.topupNumber}>
                    <td>
                      <strong>{t.topupNumber}</strong>
                    </td>
                    <td>{t.customerId}</td>
                    <td className="la-num">{inr(t.requestedAmount)}</td>
                    <td>{when(t.createdAt)}</td>
                    <td>{when(t.creditedAt)}</td>
                    <td>
                      <Status value={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.loading && <div className="la-empty">Loading top-ups…</div>}
            {list.data && !list.data.items.length && (
              <div className="la-empty">No top-ups found.</div>
            )}
          </div>
        )}
        {list.data && (
          <Pagination
            page={page}
            totalPages={list.data.totalPages}
            onPage={setPage}
          />
        )}
        <div className="la-footnote">
          <ShieldCheck size={16} /> Bank settlement and Razorpay fees are
          separate from credited wallet totals. Check Razorpay settlements for
          money reaching your bank.
        </div>
      </section>
    </div>
  );
}
export function AdminReportsLive({ refreshKey }: { refreshKey: number }) {
  const r = useRemote(() => adminApi.orders({ size: 1 }), [refreshKey]);
  return (
    <div className="la-shell">
      <TopupsSummary refreshKey={refreshKey} />
      <section className="la-panel">
        <div className="la-panel-title">
          <div>
            <h3>Service order activity</h3>
            <p>Live order count, not revenue recognition</p>
          </div>
          <button className="la-refresh" onClick={r.reload}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
        {r.error ? (
          <RequestState error={r.error} context="Orders" onRetry={r.reload} />
        ) : (
          <div className="la-attention">
            <Receipt size={22} />
            <strong>{r.data?.totalItems ?? "—"}</strong>
            <span>total submitted orders</span>
          </div>
        )}
      </section>
    </div>
  );
}

export function AdminCustomersLive({ refreshKey }: { refreshKey: number }) {
  const [page, setPage] = useState(0);
  const list = useRemote(
    () => adminApi.customers(page, 20),
    [refreshKey, page],
  );
  return (
    <div className="la-shell">
      <section className="la-panel">
        <div className="la-panel-title">
          <div>
            <span className="la-kicker">SUPER ADMIN · CUSTOMER DIRECTORY</span>
            <h2>Customers</h2>
            <p>
              Account verification and registration. Contact details are masked
              for privacy.
            </p>
          </div>
          <button className="la-refresh" onClick={list.reload}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
        {list.error ? (
          <RequestState
            error={list.error}
            context="Customer directory"
            onRetry={list.reload}
          />
        ) : (
          <div className="la-table-scroller">
            <table className="la-table">
              <thead>
                <tr>
                  <th>CUSTOMER</th>
                  <th>PHONE</th>
                  <th>EMAIL</th>
                  <th>VERIFIED</th>
                  <th>STATUS</th>
                  <th>JOINED</th>
                </tr>
              </thead>
              <tbody>
                {(list.data?.items ?? []).map((u) => (
                  <tr key={u.userId}>
                    <td>
                      <strong>{u.displayName}</strong>
                      <br />
                      {u.customerNumber ?? `#${u.userId}`}
                    </td>
                    <td>{u.phoneMasked}</td>
                    <td>{u.emailMasked}</td>
                    <td>
                      <span className="la-status la-wait">
                        {u.phoneVerified ? "Phone ✓" : "Not verified"}
                      </span>
                    </td>
                    <td>
                      <Status value={u.status} />
                    </td>
                    <td>{when(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.loading && <div className="la-empty">Loading customers…</div>}
            {list.data && !list.data.items.length && (
              <div className="la-empty">No customers found.</div>
            )}
          </div>
        )}
        {list.data && (
          <Pagination
            page={page}
            totalPages={list.data.totalPages}
            onPage={setPage}
          />
        )}
      </section>
    </div>
  );
}
export function AdminAuditLive({ refreshKey }: { refreshKey: number }) {
  const [page, setPage] = useState(0);
  const list = useRemote(
    () => adminApi.auditLogs(page, 20),
    [refreshKey, page],
  );
  return (
    <div className="la-shell">
      <section className="la-panel">
        <div className="la-panel-title">
          <div>
            <span className="la-kicker">
              ADMINISTRATIVE ACTIVITY · READ ONLY
            </span>
            <h2>Security and action history</h2>
            <p>
              Tracked status changes and catalogue policy decisions. Audit data
              cannot be edited from this page.
            </p>
          </div>
          <button className="la-refresh" onClick={list.reload}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
        {list.error ? (
          <RequestState
            error={list.error}
            context="Audit events"
            onRetry={list.reload}
          />
        ) : (
          <div className="la-table-scroller">
            <table className="la-table">
              <thead>
                <tr>
                  <th>TIME</th>
                  <th>ACTOR</th>
                  <th>ACTION</th>
                  <th>TARGET</th>
                  <th>REASON</th>
                </tr>
              </thead>
              <tbody>
                {(list.data?.items ?? []).map((a) => (
                  <tr key={a.id}>
                    <td>{when(a.createdAt)}</td>
                    <td>Admin #{a.actorUserId}</td>
                    <td>
                      <strong>{a.actionCode.replaceAll("_", " ")}</strong>
                    </td>
                    <td>
                      {a.targetType} {a.targetId ?? "—"}
                    </td>
                    <td>{a.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.loading && <div className="la-empty">Loading activity…</div>}
            {list.data && !list.data.items.length && (
              <div className="la-empty">No audit entries found.</div>
            )}
          </div>
        )}
        {list.data && (
          <Pagination
            page={page}
            totalPages={list.data.totalPages}
            onPage={setPage}
          />
        )}
      </section>
    </div>
  );
}

function InputValue({
  label,
  value,
  type,
}: {
  label: string;
  value: string;
  type: string;
}) {
  const [status, setStatus] = useState("Copy");
  const link = type === "URL" && safeLink(value);
  return (
    <div>
      <strong>{label}</strong>
      <small>{type}</small>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setStatus("Copied");
          } catch {
            setStatus("Select text to copy");
          }
        }}
      >
        {status}
      </button>
      <div>
        {link ? (
          <a href={link} target="_blank" rel="noopener noreferrer">
            {value}
          </a>
        ) : (
          value
        )}
      </div>
    </div>
  );
}
