import { useCallback, useEffect, useMemo, useState } from "react";
import { createCoupon, deleteCoupon, fetchCoupons, fetchPlans, fetchProductOptions, setCouponActive, updateCoupon, type AdminPlan, type Coupon, type CouponInput, type ProductOption } from "../../lib/admin-data";
import { SelectField } from "./SelectField";
import { formatMoney } from "./periods";
import { Pager, TableSearch, formatDay } from "./shared";
import { Button } from "../../components/Button";
import { MiniModal } from "../../components/MiniModal";
import { PlusSign } from "../../components/animate-ui/icons/hugeicons/plus-sign";
import { Tag } from "../../components/animate-ui/icons/hugeicons/tag";
import { ShoppingCart } from "../../components/animate-ui/icons/hugeicons/shopping-cart";
import { Trophy } from "../../components/animate-ui/icons/hugeicons/trophy";
import { Hourglass } from "../../components/animate-ui/icons/hugeicons/hourglass";
import { AnimateIcon } from "../../components/animate-ui/icons/icon";
import { PencilEdit02 } from "../../components/animate-ui/icons/hugeicons/pencil-edit-02";
import { Delete02 } from "../../components/animate-ui/icons/hugeicons/delete-02";

type Status = "loading" | "ready" | "error";
const PAGE_SIZE = 12;

const EMPTY_FORM: CouponInput = { code: "", discountType: "percent", discountValue: 10, productId: null, planId: null, maxUses: null, expiresAt: null };

const planName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

// Un cupón activo puede seguir sin servir si ya venció o se acabaron sus usos.
function couponState(c: Coupon): { label: string; tone: string } {
  if (!c.active) return { label: "Inactivo", tone: "pending" };
  if (c.expires_at && new Date(c.expires_at) < new Date()) return { label: "Vencido", tone: "failed" };
  if (c.max_uses !== null && c.uses_count >= c.max_uses) return { label: "Agotado", tone: "failed" };
  return { label: "Activo", tone: "paid" };
}

export function Coupons() {
  const [rows, setRows] = useState<Coupon[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  // licencias activas del producto elegido en el formulario
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [showForm, setShowForm] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [formAnchor, setFormAnchor] = useState<HTMLElement | null>(null);
  const [form, setForm] = useState<CouponInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ coupon: Coupon; anchor: HTMLElement } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(() => {
    setStatus("loading");
    fetchCoupons()
      .then((data) => {
        setRows(data);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  useEffect(() => {
    load();
    fetchProductOptions().then(setProducts);
  }, [load]);

  useEffect(() => {
    setPlans([]);
    if (!form.productId) return;
    let active = true;
    fetchPlans(form.productId)
      .then((list) => active && setPlans(list.filter((p) => p.active)))
      .catch(() => active && setFormError("No se pudieron cargar las licencias de este producto."));
    return () => {
      active = false;
    };
  }, [form.productId]);

  const productName = (id: string | null) => (id ? (products.find((p) => p.id === id)?.name ?? "—") : "Todos");

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return needle ? rows.filter((c) => c.code.toLowerCase().includes(needle)) : rows;
  }, [rows, search]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const onCreate = async () => {
    if (!form.code.trim() || form.discountValue <= 0) return;
    setSaving(true);
    setFormError(null);
    try {
      if (editingCoupon) await updateCoupon(editingCoupon.id, form);
      else await createCoupon(form);
      closeForm();
      setForm(EMPTY_FORM);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar el cupón");
    } finally {
      setSaving(false);
    }
  };

  const onToggle = async (c: Coupon) => {
    await setCouponActive(c.id, !c.active);
    load();
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingCoupon(null);
    setFormAnchor(null);
    setFormError(null);
  };

  const openEdit = (coupon: Coupon, anchor: HTMLElement) => {
    setDeleting(null);
    setFormAnchor(anchor);
    setEditingCoupon(coupon);
    setForm({
      code: coupon.code,
      discountType: coupon.discount_type,
      discountValue: Number(coupon.discount_value),
      productId: coupon.product_id,
      planId: coupon.plan_id,
      maxUses: coupon.max_uses,
      expiresAt: coupon.expires_at ? coupon.expires_at.slice(0, 10) : null,
    });
    setFormError(null);
    setShowForm(true);
  };

  const askDelete = (coupon: Coupon, anchor: HTMLElement) => {
    closeForm();
    setDeleteError(null);
    setDeleting({ coupon, anchor });
  };

  const onDelete = async () => {
    if (!deleting || removing) return;
    setRemoving(true);
    setDeleteError(null);
    try {
      await deleteCoupon(deleting.coupon.id);
      setDeleting(null);
      load();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "No se pudo eliminar el cupón. Intenta otra vez.");
    } finally {
      setRemoving(false);
    }
  };

  const usable = rows.filter((c) => couponState(c).label === "Activo").length;
  const totalUses = rows.reduce((a, c) => a + c.uses_count, 0);
  const weekAhead = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const expiringSoon = rows.filter((c) => couponState(c).label === "Activo" && c.expires_at && new Date(c.expires_at).getTime() < weekAhead).length;
  const topCoupon = rows.reduce<Coupon | null>((top, c) => (!top || c.uses_count > top.uses_count ? c : top), null);
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="admin__page">
      <div className="admin__head">
        <h1 className="admin__title">Cupones</h1>
      </div>

      <div className="admin__content">
        <div className="board">
          <div className="board__kpis">
            <div className="kpi">
              <p className="kpi__label">
                <Tag size={14} />
                Cupones activos
              </p>
              <p className="kpi__value">{usable}</p>
              <p className="kpi__foot">De {rows.length} creados</p>
            </div>
            <div className="kpi">
              <p className="kpi__label">
                <ShoppingCart size={14} />
                Usos totales
              </p>
              <p className="kpi__value">{totalUses}</p>
              <p className="kpi__foot">Ventas con algún cupón</p>
            </div>
            <div className="kpi">
              <p className="kpi__label">
                <Trophy size={14} />
                Más usado
              </p>
              <p className="kpi__value">{topCoupon && topCoupon.uses_count > 0 ? topCoupon.code : "—"}</p>
              <p className="kpi__foot">
                {topCoupon && topCoupon.uses_count > 0 ? `${topCoupon.uses_count} uso${topCoupon.uses_count === 1 ? "" : "s"}` : "Sin usos todavía"}
              </p>
            </div>
            <div className="kpi">
              <p className="kpi__label">
                <Hourglass size={14} />
                Vencen esta semana
              </p>
              <p className="kpi__value">{expiringSoon}</p>
              <p className="kpi__foot">Activos que vencen en 7 días</p>
            </div>
          </div>
        </div>

        <div className="board">
          <div className="board__toolbar">
            <p className="board__title">
              Todos los cupones <span className="board__count">{filtered.length}</span>
            </p>
            <div className="board__tools">
              <div className="mini-anchor">
                <Button
                  size="sm"
                  data-mini-trigger
                  aria-expanded={showForm}
                  onClick={() => {
                    if (saving) return;
                    if (!showForm) {
                      setEditingCoupon(null);
                      setFormAnchor(null);
                      setForm(EMPTY_FORM);
                      setFormError(null);
                    }
                    setShowForm(!showForm);
                  }}
                >
                  <PlusSign size={14} />
                  Nuevo cupón
                </Button>
                <MiniModal
                  open={showForm}
                  anchor={editingCoupon ? formAnchor : undefined}
                  wide
                  title={editingCoupon ? `Editar cupón · ${editingCoupon.code}` : "Nuevo cupón"}
                  onClose={closeForm}
                  locked={saving}
                  footer={
                    <>
                      <Button variant="ghost" size="sm" onClick={closeForm} disabled={saving}>
                        Cancelar
                      </Button>
                      <Button size="sm" loading={saving} disabled={!form.code.trim() || form.discountValue <= 0} onClick={onCreate}>
                        {saving ? "Guardando…" : editingCoupon ? "Guardar cambios" : "Crear cupón"}
                      </Button>
                    </>
                  }
                >
                  <div className="sp-field">
                    <label htmlFor="cp-code">Código</label>
                    <div className="sp-field__control admin-field">
                      <input id="cp-code" placeholder="PRODUCTOR20" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
                    </div>
                  </div>
                  <div className="sp-field">
                    <label>Tipo</label>
                    <div className="sp-field__control admin-field">
                      <SelectField
                        value={form.discountType}
                        onChange={(v) => setForm({ ...form, discountType: v as CouponInput["discountType"] })}
                        options={[
                          { value: "percent", label: "Porcentaje" },
                          { value: "fixed", label: "Monto fijo (USD)" },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="sp-field">
                    <label htmlFor="cp-value">Valor</label>
                    <div className="sp-field__control admin-field">
                      <input id="cp-value" className="no-spin" type="number" min={0} value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })} />
                    </div>
                  </div>
                  <div className="sp-field">
                    <label>Producto</label>
                    <div className="sp-field__control admin-field">
                      <SelectField
                        value={form.productId ?? ""}
                        onChange={(v) => setForm({ ...form, productId: v || null, planId: null })}
                        options={[{ value: "", label: "Todos" }, ...products.map((p) => ({ value: p.id, label: p.name }))]}
                      />
                    </div>
                  </div>
                  <div className="sp-field">
                    <label>Licencia</label>
                    <div className="sp-field__control admin-field">
                      <SelectField
                        value={form.planId ?? ""}
                        onChange={(v) => setForm({ ...form, planId: v || null })}
                        options={[
                          { value: "", label: "Todas" },
                          ...plans.map((p) => ({ value: p.id, label: `${planName(p.id)} · ${p.license_count} clave${p.license_count === 1 ? "" : "s"}` })),
                        ]}
                      />
                    </div>
                  </div>
                  <div className="sp-field">
                    <label htmlFor="cp-max">Usos máximos</label>
                    <div className="sp-field__control admin-field">
                      <input
                        id="cp-max"
                        className="no-spin"
                        type="number"
                        min={1}
                        placeholder="Ilimitado"
                        value={form.maxUses ?? ""}
                        onChange={(e) => setForm({ ...form, maxUses: e.target.value ? Number(e.target.value) : null })}
                      />
                    </div>
                  </div>
                  <div className="sp-field">
                    <label htmlFor="cp-exp">Vence</label>
                    <div className="sp-field__control admin-field">
                      <input id="cp-exp" type="date" value={form.expiresAt ?? ""} onChange={(e) => setForm({ ...form, expiresAt: e.target.value || null })} />
                    </div>
                  </div>
                  {formError && (
                    <p className="mini-modal__error" role="alert">
                      {formError}
                    </p>
                  )}
                </MiniModal>
              </div>
            </div>
          </div>
          <div className="board__filterbar">
            <TableSearch value={search} onChange={setSearch} placeholder="Buscar por código" />
            <Pager page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
          </div>

          {status === "loading" && <p className="board__empty">Cargando cupones…</p>}
          {status === "error" && <p className="board__empty">No pudimos cargar los cupones.</p>}
          {status === "ready" && filtered.length === 0 && <p className="board__empty">{rows.length === 0 ? "Todavía no hay cupones." : "Sin resultados."}</p>}

          {status === "ready" && filtered.length > 0 && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Descuento</th>
                    <th>Producto</th>
                    <th>Licencia</th>
                    <th className="is-num">Usos</th>
                    <th>Vence</th>
                    <th>Estado</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {paged.map((c) => {
                    const state = couponState(c);
                    return (
                      <tr key={c.id}>
                        <td>
                          <span className="coupon-cell">
                            <b>{c.code}</b>
                          </span>
                        </td>
                        <td>{c.discount_type === "percent" ? `${c.discount_value}%` : formatMoney(Number(c.discount_value))}</td>
                        <td>{productName(c.product_id)}</td>
                        <td className={c.plan_id ? undefined : "is-muted"}>{c.plan_id ? planName(c.plan_id) : "Todas"}</td>
                        <td className="is-num">
                          {c.uses_count}
                          {c.max_uses ? <span className="is-muted"> / {c.max_uses}</span> : null}
                        </td>
                        <td className={c.expires_at ? undefined : "is-muted"}>{c.expires_at ? formatDay(c.expires_at) : "Sin vencimiento"}</td>
                        <td>
                          <span className="status-pill" data-status={state.tone}>
                            {state.label}
                          </span>
                        </td>
                        <td>
                          <div className="row-actions row-actions--end">
                            <AnimateIcon animateOnHover asChild>
                              <button type="button" className="icon-btn" data-mini-trigger aria-label={`Editar cupón ${c.code}`} title="Editar"
                                onClick={(event) => openEdit(c, event.currentTarget)}>
                                <PencilEdit02 size={14} />
                              </button>
                            </AnimateIcon>
                            <AnimateIcon animateOnHover asChild>
                              <button type="button" className="icon-btn" data-mini-trigger aria-label={`Eliminar cupón ${c.code}`}
                                aria-expanded={deleting?.coupon.id === c.id} title="Eliminar"
                                onClick={(event) => askDelete(c, event.currentTarget)}>
                                <Delete02 size={14} />
                              </button>
                            </AnimateIcon>
                            <button type="button" className="row-action" onClick={() => onToggle(c)}>
                              {c.active ? "Desactivar" : "Activar"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <MiniModal
        open={!!deleting}
        anchor={deleting?.anchor}
        onClose={() => setDeleting(null)}
        locked={removing}
        title="Eliminar cupón"
        className="mini-modal--sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDeleting(null)} disabled={removing}>Cancelar</Button>
            <Button size="sm" loading={removing} onClick={() => void onDelete()}>
              {removing ? "Eliminando…" : "Eliminar"}
            </Button>
          </>
        }
      >
        <p>Se eliminará «{deleting?.coupon.code}». El código y el descuento de compras anteriores se conservarán en su historial.</p>
        {deleteError && <p className="mini-modal__error" role="alert">{deleteError}</p>}
      </MiniModal>
    </div>
  );
}
