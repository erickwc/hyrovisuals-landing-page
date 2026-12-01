import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchAllReviews, saveReviewOrder, toggleReviewHidden, webReviewOrder, type AllReviewRow } from "../../lib/admin-data";
import { SelectField } from "./SelectField";
import { formatDate } from "./periods";
import { ClientCell, Pager, TableSearch } from "./shared";
import { Button } from "../../components/Button";
import { ArrowDown01 } from "../../components/animate-ui/icons/hugeicons/arrow-down-01";
import { Star } from "../../components/animate-ui/icons/hugeicons/star";
import { MessageSquareText } from "../../components/animate-ui/icons/hugeicons/message-square-text";
import { EyeOff } from "../../components/animate-ui/icons/hugeicons/eye-off";
import { ThumbsDown } from "../../components/animate-ui/icons/hugeicons/thumbs-down";

type Status = "loading" | "ready" | "error";
type Visibility = "all" | "visible" | "hidden";
const PAGE_SIZE = 12;

export function Reviews() {
  const [rows, setRows] = useState<AllReviewRow[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("all");
  const [page, setPage] = useState(1);

  const load = useCallback(() => {
    setStatus("loading");
    fetchAllReviews()
      .then((data) => {
        setRows(data);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const avgByProduct = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>();
    for (const r of rows) {
      const entry = map.get(r.product_name) ?? { sum: 0, count: 0 };
      entry.sum += r.rating;
      entry.count += 1;
      map.set(r.product_name, entry);
    }
    return Array.from(map.entries()).map(([name, v]) => ({ name, avg: v.sum / v.count, count: v.count }));
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (visibility === "visible" && r.hidden) return false;
      if (visibility === "hidden" && !r.hidden) return false;
      if (needle && !`${r.profiles?.email ?? ""} ${r.comment} ${r.product_name}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [rows, search, visibility]);

  useEffect(() => {
    setPage(1);
  }, [search, visibility]);

  const onToggle = async (row: AllReviewRow) => {
    setBusyId(row.id);
    try {
      await toggleReviewHidden(row.id, !row.hidden);
      load();
    } finally {
      setBusyId(null);
    }
  };

  const average = rows.length ? rows.reduce((a, r) => a + r.rating, 0) / rows.length : 0;
  const hidden = rows.filter((r) => r.hidden).length;
  const lowRated = rows.filter((r) => r.rating <= 2).length;
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="admin__page">
      <div className="admin__head">
        <h1 className="admin__title">Reseñas</h1>
      </div>

      <div className="admin__content">
        <div className="board">
          <div className="board__kpis">
            <div className="kpi">
              <p className="kpi__label">
                <Star size={14} />
                Calificación promedio
              </p>
              <p className="kpi__value rating-cell">
                {rows.length ? average.toFixed(1) : "—"} <Star size={15} />
              </p>
              <p className="kpi__foot">
                {avgByProduct.length > 1 ? avgByProduct.map((p) => `${p.name} ${p.avg.toFixed(1)}`).join(" · ") : "Todas con compra verificada"}
              </p>
            </div>
            <div className="kpi">
              <p className="kpi__label">
                <MessageSquareText size={14} />
                Reseñas
              </p>
              <p className="kpi__value">{rows.length}</p>
              <p className="kpi__foot">
                {rows.length - hidden} visible{rows.length - hidden === 1 ? "" : "s"} en la web
              </p>
            </div>
            <div className="kpi">
              <p className="kpi__label">
                <EyeOff size={14} />
                Ocultas
              </p>
              <p className="kpi__value">{hidden}</p>
              <p className="kpi__foot">Retiradas por moderación</p>
            </div>
            <div className="kpi">
              <p className="kpi__label">
                <ThumbsDown size={14} />
                Calificación baja
              </p>
              <p className="kpi__value">{lowRated}</p>
              <p className="kpi__foot">De 1 o 2 estrellas, para revisar</p>
            </div>
          </div>
        </div>

        {status === "ready" && <ReviewOrderBoard rows={rows} onSaved={load} />}

        <div className="board">
          <div className="board__toolbar">
            <p className="board__title">
              Todas las reseñas <span className="board__count">{filtered.length}</span>
            </p>
          </div>
          <div className="board__filterbar">
            <TableSearch value={search} onChange={setSearch} placeholder="Buscar por cliente o comentario" />
            <SelectField
              value={visibility}
              onChange={(v) => setVisibility(v as Visibility)}
              options={[
                { value: "all", label: "Todas" },
                { value: "visible", label: "Visibles" },
                { value: "hidden", label: "Ocultas" },
              ]}
            />
            <Pager page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
          </div>

          {status === "loading" && <p className="board__empty">Cargando reseñas…</p>}
          {status === "error" && <p className="board__empty">No pudimos cargar las reseñas.</p>}
          {status === "ready" && filtered.length === 0 && <p className="board__empty">{rows.length === 0 ? "Todavía no hay reseñas." : "Sin resultados."}</p>}

          {status === "ready" && filtered.length > 0 && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Producto</th>
                    <th>Calificación</th>
                    <th>Comentario</th>
                    <th>Estado</th>
                    <th>Fecha</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {paged.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="review-who">
                          <ClientCell email={row.profiles?.email ?? row.user_id.slice(0, 8)} avatar={row.profiles?.avatar_url} name={row.profiles?.name} />
                          {row.instagram && (
                            <a className="table-link review-ig" href={`https://instagram.com/${row.instagram}`} target="_blank" rel="noopener noreferrer">
                              @{row.instagram}
                            </a>
                          )}
                        </span>
                      </td>
                      <td>{row.product_name}</td>
                      <td>
                        <span className="rating-cell">
                          {row.rating} <Star size={13} />
                        </span>
                      </td>
                      <td className={"cell-wrap" + (row.comment ? "" : " is-muted")}>{row.comment || "Sin comentario"}</td>
                      <td>
                        <span className="status-pill" data-status={row.hidden ? "pending" : "paid"}>
                          {row.hidden ? "Oculta" : "Visible"}
                        </span>
                      </td>
                      <td className="is-muted">{formatDate(row.created_at)}</td>
                      <td>
                        <button type="button" className="row-action" disabled={busyId === row.id} onClick={() => onToggle(row)}>
                          {row.hidden ? "Mostrar" : "Ocultar"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** El orden en que la web muestra las reseñas: se suben o bajan con las flechas y se guarda. */
function ReviewOrderBoard({ rows, onSaved }: { rows: AllReviewRow[]; onSaved: () => void }) {
  const initial = useMemo(() => webReviewOrder(rows), [rows]);
  const [order, setOrder] = useState<AllReviewRow[]>(initial);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setOrder(initial), [initial]);
  const dirty = order.some((r, i) => r.id !== initial[i]?.id);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = order.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    setMsg(null);
  };
  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      await saveReviewOrder(order.map((r) => r.id));
      setMsg("Orden guardado: así salen en la web.");
      onSaved();
    } catch {
      setMsg("No pudimos guardar el orden. Intenta otra vez.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="board">
      <div className="board__toolbar">
        <p className="board__title">
          Orden en la web <span className="board__count">{order.length}</span>
        </p>
        <div className="board__actions">
          {msg && <span className="is-muted">{msg}</span>}
          <Button size="sm" disabled={!dirty} loading={saving} onClick={save}>
            Guardar orden
          </Button>
        </div>
      </div>
      {order.length === 0 ? (
        <p className="board__empty">No hay reseñas visibles en la web.</p>
      ) : (
        <ol className="review-order">
          {order.map((r, i) => (
            <li key={r.id}>
              <span className="review-order__n">{i + 1}</span>
              <ClientCell email={r.instagram ? `@${r.instagram}` : r.profiles?.name || r.profiles?.email || "Cliente"} avatar={r.profiles?.avatar_url} name={r.profiles?.name} />
              <span className="rating-cell">
                {r.rating} <Star size={13} />
              </span>
              <span className="review-order__text">{r.comment || "Sin comentario"}</span>
              <span className="review-order__move">
                <button type="button" className="icon-action is-up" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowDown01 size={14} />
                </button>
                <button type="button" className="icon-action" aria-label="Bajar" disabled={i === order.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown01 size={14} />
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
