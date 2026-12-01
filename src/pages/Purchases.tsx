import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useOutletContext } from "react-router-dom";
import { useReducedMotion } from "motion/react";
import { usePrefs } from "../lib/prefs";
import { fetchPurchases, orderNumber, type Purchase } from "../lib/account-data";
import type { AccountContext } from "../lib/useSession";
import type { PlanId } from "../data/content";
import { Button } from "../components/Button";
import { downloadInvoicePdf } from "../lib/invoice-pdf";

type Status = "loading" | "ready" | "empty" | "error";

function moveReceipt(ticket: HTMLElement, layout: DOMRect, from: DOMRect, to: DOMRect, fill: FillMode = "none") {
  const frame = (rect: DOMRect) => ({
    transformOrigin: "top left",
    transform: `translate(${rect.left - layout.left}px, ${rect.top - layout.top}px) scale(${rect.width / layout.width}, ${rect.height / layout.height})`,
  });
  return ticket.animate([frame(from), frame(to)], {
    duration: 420,
    easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
    fill,
  });
}

function ReceiptBarcode({ number }: { number: string }) {
  const [bits, setBits] = useState("");
  useEffect(() => {
    let active = true;
    import("jsbarcode").then(({ default: encode }) => {
      const output: { encodings?: { data: string }[] } = {};
      encode(output, number, { format: "CODE128" });
      if (active) setBits(output.encodings?.map(({ data }) => data).join("") ?? "");
    }).catch(() => {});
    return () => { active = false; };
  }, [number]);

  if (!bits) return null;
  const bars = Array.from(bits, (bit, index) => bit === "1" ? "M" + index + " 0h1v24h-1z" : "").join("");
  return (
    <svg className="receipt__barcode" aria-hidden="true" viewBox={"0 0 " + bits.length + " 24"} preserveAspectRatio="none">
      <path fill="currentColor" d={bars} />
    </svg>
  );
}

export function Purchases() {
  const { c, lang } = usePrefs();
  const t = c.dashboard.purchases;
  const account = useOutletContext<AccountContext>();
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);
  const [generating, setGenerating] = useState(false);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const ticketRef = useRef<HTMLDivElement>(null);
  const originRef = useRef<DOMRect | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closingRef = useRef(false);
  const reduceMotion = useReducedMotion();

  const load = useCallback(() => {
    setStatus("loading");
    fetchPurchases()
      .then((list) => {
        setPurchases(list);
        setStatus(list.length > 0 ? "ready" : "empty");
      })
      .catch(() => setStatus("error"));
  }, []);

  useEffect(() => { load(); }, [load]);

  const formatDate = (iso: string) => new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(iso));
  const formatTime = (iso: string) => new Intl.DateTimeFormat(lang, { timeStyle: "short" }).format(new Date(iso));
  const formatAmount = (amount: number, currency: string) => new Intl.NumberFormat(lang, { style: "currency", currency }).format(amount);
  const planName = (planId: string) => c.buy.plans[planId as PlanId]?.name ?? planId;
  const methodName = (purchase: Purchase) => {
    const provider = purchase.provider;
    if (provider === "paypal") return "PayPal";
    if (provider === "paypal_sandbox") return lang === "en" ? "PayPal (test)" : "PayPal (prueba)";
    if (provider) return provider.charAt(0).toUpperCase() + provider.slice(1);
    return purchase.amount === 0 ? t.methodCoupon : t.methodNone;
  };

  const openReceipt = (event: MouseEvent<HTMLButtonElement>, purchase: Purchase) => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    openerRef.current = event.currentTarget;
    originRef.current = event.currentTarget.getBoundingClientRect();
    setSelectedPurchase(purchase);
    dialog.showModal();
    dialog.scrollTop = 0;
  };

  const onDialogClose = () => {
    closingRef.current = false;
    originRef.current = null;
    setSelectedPurchase(null);
    openerRef.current?.focus({ preventScroll: true });
    openerRef.current = null;
  };

  const closeReceipt = () => {
    const dialog = dialogRef.current;
    const ticket = ticketRef.current;
    const thumbnail = openerRef.current;
    if (!dialog?.open || closingRef.current) return;
    if (reduceMotion || !ticket || !thumbnail?.isConnected) {
      dialog.close();
      return;
    }

    const from = ticket.getBoundingClientRect();
    ticket.getAnimations().forEach((animation) => animation.cancel());
    const layout = ticket.getBoundingClientRect();
    const to = thumbnail.getBoundingClientRect();
    if (!layout.width || !layout.height || !to.width || !to.height) {
      dialog.close();
      return;
    }

    closingRef.current = true;
    const finish = () => { if (dialog.isConnected && dialog.open) dialog.close(); };
    void moveReceipt(ticket, layout, from, to, "forwards").finished.then(finish, finish);
  };

  useLayoutEffect(() => {
    const ticket = ticketRef.current;
    const origin = originRef.current;
    if (!selectedPurchase || !ticket || !origin || reduceMotion) return;

    const destination = ticket.getBoundingClientRect();
    if (!destination.width || !destination.height) return;
    const animation = moveReceipt(ticket, destination, origin, destination);
    return () => animation.cancel();
  }, [selectedPurchase, reduceMotion]);

  const onInvoice = (purchase: Purchase) => {
    if (purchase.invoiceUrl) {
      window.open(purchase.invoiceUrl, "_blank", "noopener");
      return;
    }
    setInvoiceError(null);
    setGenerating(true);
    downloadInvoicePdf({ purchase, customer: { name: account.name, email: account.email }, planName: planName(purchase.planId), methodName: methodName(purchase), t, lang })
      .catch(() => setInvoiceError(purchase.id))
      .finally(() => setGenerating(false));
  };

  const field = (label: string, value: string, className = "") => (
    <div className={className}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );

  const receipt = (purchase: Purchase, expanded: boolean, action?: ReactNode) => {
    const number = orderNumber(purchase);
    const plan = t.planLabel(planName(purchase.planId));
    const date = formatDate(purchase.date);
    const total = formatAmount(purchase.amount, purchase.currency);
    const coveredByCoupon = purchase.status === "paid" && purchase.amount === 0 && (purchase.discount > 0 || !!purchase.couponCode);
    return (
      <article className="receipt" aria-hidden={expanded ? undefined : true}>
        <div className="receipt__pad">
          <div className="receipt__eyebrow"><span>{t.invoiceTitle}</span><strong>HV-{number}</strong></div>
          <div className="receipt__heading">
            <h2 className="receipt__product">{purchase.productName || "Hyro Visuals"}</h2>
            {coveredByCoupon && <span className="receipt__stamp">{t.statusFree} · {t.methodCoupon}</span>}
          </div>
          <p className="receipt__plan">{plan}</p>
        </div>
        <div className="receipt__tear" aria-hidden="true" />
        <div className="receipt__pad">
          <dl className="receipt__facts">
            {field(t.dateLabel, date)}
            {field(t.timeLabel, formatTime(purchase.date))}
            {field(t.methodLabel, methodName(purchase))}
            {expanded && purchase.reference && field(t.referenceLabel, purchase.reference, "receipt__reference")}
          </dl>
          <dl className="receipt__items">
            {field(plan, formatAmount(purchase.amount + purchase.discount, purchase.currency))}
            {purchase.discount > 0 && field(
              purchase.couponCode ? t.couponLabel(purchase.couponCode) : t.discountLabel,
              "−" + formatAmount(purchase.discount, purchase.currency),
              "receipt__discount",
            )}
            {field(purchase.status === "paid" ? t.totalLabel : t.invoiceAmount, total, "receipt__total")}
          </dl>
          {action}
          <footer className="receipt__footer">
            <div>
              <ReceiptBarcode number={number} />
              <span className="receipt__number">HV-{number}</span>
            </div>
            {expanded && (
              <p><span>{t.customer}</span><strong>{account.name || account.email}</strong>{account.name && account.email}</p>
            )}
          </footer>
        </div>
      </article>
    );
  };

  return (
    <div className="dash__section">
      <div className="dash__head">
        <h1 className="dash__title">{t.title}</h1>
        <p className="sub dash__sub">{t.subtitle}</p>
      </div>

      {status === "loading" && (
        <div className="receipt-shelf" role="status" aria-label={t.loading}>
          {[0, 1, 2].map((i) => <div key={i} className="receipt receipt--skeleton skel-block" aria-hidden="true" />)}
        </div>
      )}
      {status === "error" && (
        <div className="dash-state">
          <p>{t.error}</p>
          <Button variant="ghost" size="sm" onClick={load}>{t.retry}</Button>
        </div>
      )}
      {status === "empty" && <div className="dash-state"><p className="dash-state__title">{t.empty}</p></div>}
      {status === "ready" && (
        <div className="receipt-shelf">
          {purchases.map((purchase) => (
            <div key={purchase.id} className="receipt-thumb" data-selected={selectedPurchase?.id === purchase.id || undefined}>
              {receipt(purchase, false)}
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={[t.viewInvoice, purchase.productName || "Hyro Visuals", formatDate(purchase.date), "#" + orderNumber(purchase)].join(" · ")}
                onClick={(event) => openReceipt(event, purchase)}
              />
            </div>
          ))}
        </div>
      )}

      <dialog
        ref={dialogRef}
        className="receipt-viewer"
        aria-label={t.invoiceTitle}
        onClose={onDialogClose}
        onCancel={(event) => { event.preventDefault(); closeReceipt(); }}
        onClick={(event) => { if (event.target === event.currentTarget) closeReceipt(); }}
      >
        {selectedPurchase && (
          <div
            key={selectedPurchase.id}
            ref={ticketRef}
            className="receipt-viewer__ticket"
          >
            {receipt(selectedPurchase, true, (
              <>
                <Button className="receipt__download" loading={generating} onClick={() => onInvoice(selectedPurchase)}>
                  {generating ? t.preparing : t.downloadInvoice}
                </Button>
                {invoiceError === selectedPurchase.id && <p className="receipt__error" role="alert">{t.invoiceError}</p>}
              </>
            ))}
          </div>
        )}
      </dialog>
    </div>
  );
}
