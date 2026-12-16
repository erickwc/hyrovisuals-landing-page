import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchClientAdminStatus, fetchClientDetail, promoteClientToAdmin, type AdminLicense, type ClientDetail as ClientDetailData } from "../../lib/admin-data";
import { formatMoney, formatDate, formatTime } from "./periods";
import { FormModal, PlanCell, STATUS_LABEL } from "./shared";
import { Button } from "../../components/Button";
import { ArrowLeft02 } from "../../components/animate-ui/icons/hugeicons/arrow-left-02";
import { Star } from "../../components/animate-ui/icons/hugeicons/star";
import { Calendar } from "../../components/animate-ui/icons/hugeicons/calendar";
import { ShoppingBag } from "../../components/animate-ui/icons/hugeicons/shopping-bag";
import { Wallet } from "../../components/animate-ui/icons/hugeicons/wallet";
import { Key01 } from "../../components/animate-ui/icons/hugeicons/key-01";
import { LicensesBoard } from "./LicensesBoard";

type Status = "loading" | "ready" | "error";

function ClientAdminAccess({ userId, email }: { userId: string; email: string }) {
  const [role, setRole] = useState<"loading" | "error" | "client" | "admin">("loading");
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchClientAdminStatus(userId)
      .then((isAdmin) => { if (active) setRole(isAdmin ? "admin" : "client"); })
      .catch(() => { if (active) setRole("error"); });
    return () => { active = false; };
  }, [userId, attempt]);

  const promote = async () => {
    if (saving || role !== "client") return;
    setSaving(true);
    setError(null);
    try {
      await promoteClientToAdmin(userId);
      setRole("admin");
      setConfirming(false);
    } catch {
      setError("No pudimos conceder acceso de administrador. Intenta de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="board">
      <div className="board__toolbar">
        <p className="board__title">Acceso al panel</p>
        <div className="board__tools">
          {role === "loading" && <span className="is-muted" role="status">Consultando acceso…</span>}
          {role === "admin" && <span className="status-pill" data-status="completed" role="status">Administrador</span>}
          {role === "client" && (
            <Button size="sm" onClick={() => { setError(null); setConfirming(true); }}>Hacer administrador</Button>
          )}
          {role === "error" && (
            <Button size="sm" variant="ghost" onClick={() => { setRole("loading"); setAttempt((value) => value + 1); }}>Reintentar</Button>
          )}
        </div>
      </div>
      {role === "error" && <p className="board__empty" role="alert">No pudimos consultar el acceso de este cliente.</p>}
      {confirming && (
        <FormModal
          title="¿Conceder acceso de administrador?"
          onClose={() => { if (!saving) setConfirming(false); }}
          error={error}
          actions={
            <>
              <Button size="sm" variant="ghost" data-modal-autofocus disabled={saving} onClick={() => setConfirming(false)}>Cancelar</Button>
              <Button size="sm" loading={saving} onClick={promote}>{saving ? "Concediendo…" : "Confirmar acceso"}</Button>
            </>
          }
        >
          <p><strong>{email}</strong> tendrá acceso completo al panel de administración y podrá conceder acceso a otros usuarios.</p>
        </FormModal>
      )}
    </div>
  );
}

export function ClientDetail() {
  const { id = "" } = useParams();
  const [data, setData] = useState<ClientDetailData | null>(null);
  const [status, setStatus] = useState<Status>("loading");

  const load = useCallback(() => {
    fetchClientDetail(id)
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [id]);
  useEffect(load, [load]);

  const paid = data?.purchases.filter((p) => p.status === "paid") ?? [];
  const spent = Math.round(paid.reduce((a, p) => a + Number(p.amount), 0) * 100) / 100;
  const licensesByPurchase = new Map<string, AdminLicense[]>();
  for (const license of data?.licenses ?? []) {
    if (!license.purchase_id) continue;
    const group = licensesByPurchase.get(license.purchase_id);
    if (group) group.push(license);
    else licensesByPurchase.set(license.purchase_id, [license]);
  }

  return (
    <div className="admin__page">
      <div className="admin__head">
        <div className="admin__crumbs">
          <Link to="/admin/clientes">
            <ArrowLeft02 size={14} /> Clientes
          </Link>
          <span className="is-muted">/</span>
          <h1 className="admin__title">{data?.profile.email ?? "Cliente"}</h1>
        </div>
      </div>

      <div className="admin__content">
        {status === "loading" && <div className="admin-empty">Cargando cliente…</div>}
        {(status === "error" || (status === "ready" && !data)) && <div className="admin-empty">No pudimos cargar este cliente.</div>}

        {status === "ready" && data && data.profile.id === id && (
          <>
            <ClientAdminAccess key={id} userId={data.profile.id} email={data.profile.email} />
            <div className="board">
              <div className="board__kpis">
                <div className="kpi">
                  <p className="kpi__label">
                    <Calendar size={14} />
                    Cliente desde
                  </p>
                  <p className="kpi__value">{formatDate(data.profile.createdAt)}</p>
                  <p className="kpi__foot">Fecha de registro</p>
                </div>
                <div className="kpi">
                  <p className="kpi__label">
                    <ShoppingBag size={14} />
                    Compras pagadas
                  </p>
                  <p className="kpi__value">{paid.length}</p>
                  <p className="kpi__foot">De {data.purchases.length} intentos de compra</p>
                </div>
                <div className="kpi">
                  <p className="kpi__label">
                    <Wallet size={14} />
                    Total gastado
                  </p>
                  <p className="kpi__value">{formatMoney(spent)}</p>
                  <p className="kpi__foot">Solo compras pagadas</p>
                </div>
                <div className="kpi">
                  <p className="kpi__label">
                    <Key01 size={14} />
                    Licencias
                  </p>
                  <p className="kpi__value">{data.licensesUnavailable ? "—" : data.licenses.filter((l) => l.status === "active").length}</p>
                  <p className="kpi__foot">
                    {data.licensesUnavailable ? "No disponibles" : `${data.licenses.filter((l) => l.activation).length} activadas en un equipo`}
                  </p>
                </div>
              </div>
            </div>

            <div className="board">
              <div className="board__toolbar">
                <p className="board__title">
                  Compras <span className="board__count">{data.purchases.length}</span>
                </p>
              </div>
              {data.purchases.length === 0 ? (
                <p className="board__empty">Sin compras.</p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Plan</th>
                        <th>Claves de activación</th>
                        <th className="is-num">Importe</th>
                        <th>Descuento</th>
                        <th>Estado</th>
                        <th>Fecha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.purchases.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <PlanCell planId={p.plan_id} />
                          </td>
                          <td>
                            <PurchaseLicenseKeys licenses={licensesByPurchase.get(p.id)} unavailable={data.licensesUnavailable} />
                          </td>
                          <td className="is-num">{formatMoney(Number(p.amount))}</td>
                          <td>
                            {(p.coupon_code_snapshot ?? p.coupons?.code) ? (
                              <span className="coupon-cell">
                                <b>{p.coupon_code_snapshot ?? p.coupons?.code}</b>
                                {p.discount_amount ? <span>−{formatMoney(Number(p.discount_amount))}</span> : null}
                              </span>
                            ) : (
                              <span className="is-muted">Sin cupón</span>
                            )}
                          </td>
                          <td>
                            <span className="status-pill" data-status={p.status}>
                              {STATUS_LABEL[p.status] ?? p.status}
                            </span>
                          </td>
                          <td className="is-muted">
                            {formatDate(p.created_at)}, {formatTime(p.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {data.licensesUnavailable ? (
              <div className="board">
                <p className="board__empty" role="alert">No se pudieron cargar las licencias del cliente.</p>
              </div>
            ) : (
              <LicensesBoard userId={id} licenses={data.licenses} onChanged={load} />
            )}

            <div className="board">
              <div className="board__main">
                <section className="board__cell">
                  <p className="board__title">
                    Reseñas <span className="board__count">{data.reviews.length}</span>
                  </p>
                  {data.reviews.length === 0 ? (
                    <p className="board__empty">Sin reseñas.</p>
                  ) : (
                    <div className="inner-table">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Calificación</th>
                            <th>Comentario</th>
                            <th>Fecha</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.reviews.map((r) => (
                            <tr key={r.id}>
                              <td>
                                <span className="rating-cell">
                                  {r.rating} <Star size={13} />
                                </span>
                              </td>
                              <td className={"cell-wrap" + (r.comment ? "" : " is-muted")}>{r.comment || "Sin comentario"}</td>
                              <td className="is-muted">{formatDate(r.created_at)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PurchaseLicenseKeys({ licenses, unavailable }: { licenses?: AdminLicense[]; unavailable: boolean }) {
  if (unavailable) return <span className="is-muted">No disponibles</span>;
  if (!licenses?.length) return <span className="is-muted">Sin claves asociadas</span>;

  return (
    <ul className="purchase-license-keys">
      {licenses.map((license) => (
        <li key={license.id}>
          <code className="mono">{license.license_key}</code>
          {license.status === "revoked" && <span className="status-pill" data-status="refunded">Revocada</span>}
        </li>
      ))}
    </ul>
  );
}
