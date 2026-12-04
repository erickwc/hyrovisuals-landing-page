import { useCallback, useEffect, useRef, useState } from "react";
import {
  LANDING_SECTIONS,
  createAnnouncement,
  deleteAnnouncement,
  fetchAnnouncementsAdmin,
  fetchHiddenSections,
  saveHiddenSections,
  updateAnnouncement,
  type Announcement,
  type AnnouncementInput,
} from "../../lib/admin-data";
import { SelectField } from "./SelectField";
import { formatDay } from "./shared";
import { Button } from "../../components/Button";
import { MiniModal } from "../../components/MiniModal";
import { AnimateIcon } from "../../components/animate-ui/icons/icon";
import { PlusSign } from "../../components/animate-ui/icons/hugeicons/plus-sign";
import { Delete02 } from "../../components/animate-ui/icons/hugeicons/delete-02";
import { TextBoldIcon } from "../../components/HugeIcons";
import { RichText, hasBold } from "../../components/RichText";
import { toggleBold } from "../../lib/rich-text";
import { Megaphone } from "../../components/animate-ui/icons/hugeicons/megaphone";
import { PencilEdit02 } from "../../components/animate-ui/icons/hugeicons/pencil-edit-02";
import { CheckCheck } from "../../components/animate-ui/icons/hugeicons/check-check";

type Status = "loading" | "ready" | "error";

const EMPTY_FORM: AnnouncementInput = { title: "", body: "", audience: "general", placement: "landing_banner", startsAt: null, endsAt: null, badge: "", tone: "red", countdown: false, sticky: true };

const STATUS_LABEL: Record<Announcement["status"], string> = {
  draft: "Borrador",
  scheduled: "Programado",
  published: "Publicado",
  finished: "Finalizado",
};

// Publicado en blanco; programado, borrador y finalizado en gris.
const STATUS_TONE: Record<Announcement["status"], string> = {
  draft: "pending",
  scheduled: "pending",
  published: "paid",
  finished: "finished",
};

const AUDIENCE = [
  { value: "general", label: "General" },
  { value: "buyers", label: "Solo compradores" },
];
const PLACEMENT = [
  { value: "landing_banner", label: "Banner de landing" },
  { value: "library", label: "Biblioteca del cliente" },
];

const TONE = [
  { value: "red", label: "Roja" },
  { value: "dark", label: "Negra" },
  { value: "light", label: "Blanca" },
  { value: "auto", label: "Según el tema" },
];

/** ISO → valor de <input type="datetime-local"> en la hora local */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function vigencia(row: Announcement): string {
  if (!row.starts_at && !row.ends_at) return "Sin fechas";
  const from = row.starts_at ? formatDay(row.starts_at) : "Sin inicio";
  const to = row.ends_at ? formatDay(row.ends_at) : "sin fin";
  return `${from} – ${to}`;
}

/** Lo que de verdad pasa en la web: un anuncio publicado cuya fecha de fin ya pasó ya no se ve (Finalizado), y uno
    que empieza más adelante todavía no (Programado). Así la tabla y los totales dicen qué está a la vista. */
function shownStatus(row: Announcement, now = Date.now()): Announcement["status"] {
  if (row.status !== "published") return row.status;
  if (row.ends_at && Date.parse(row.ends_at) < now) return "finished";
  if (row.starts_at && Date.parse(row.starts_at) > now) return "scheduled";
  return "published";
}

export function Announcements() {
  const [rows, setRows] = useState<Announcement[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AnnouncementInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  // al editar, la mini ventana se abre junto al lápiz de la fila; al crear, debajo de «Nuevo anuncio»
  const [editAnchor, setEditAnchor] = useState<HTMLElement | null>(null);

  const load = useCallback(() => {
    setStatus("loading");
    fetchAnnouncementsAdmin()
      .then((data) => {
        setRows(data);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startNew = () => {
    if (showForm && !editingId) return setShowForm(false);
    setEditingId(null);
    setEditAnchor(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const startEdit = (row: Announcement, anchor: HTMLElement) => {
    if (showForm && editingId === row.id) return setShowForm(false);
    setDeleting(null);
    setEditingId(row.id);
    setEditAnchor(anchor);
    setForm({
      title: row.title,
      body: row.body,
      audience: row.audience,
      placement: row.placement,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      badge: row.badge ?? "",
      tone: row.tone ?? "red",
      countdown: !!row.countdown,
      sticky: row.sticky ?? true,
    });
    setShowForm(true);
  };

  const onSave = async () => {
    if (!form.title.trim() || !form.body.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await updateAnnouncement(editingId, form);
      } else {
        await createAnnouncement(form);
      }
      setShowForm(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  // eliminar: el basurero de la fila abre una mini ventana de confirmación junto a él
  const [deleting, setDeleting] = useState<{ row: Announcement; anchor: HTMLElement } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const askDelete = (row: Announcement, anchor: HTMLElement) => {
    if (deleting?.row.id === row.id) return setDeleting(null);
    setShowForm(false);
    setDeleteError(null);
    setDeleting({ row, anchor });
  };

  const onDelete = async () => {
    if (!deleting) return;
    setRemoving(true);
    setDeleteError(null);
    try {
      await deleteAnnouncement(deleting.row.id);
      setDeleting(null);
      load();
    } catch {
      setDeleteError("No pudimos eliminarlo. Intenta otra vez.");
    } finally {
      setRemoving(false);
    }
  };

  const count = (s: Announcement["status"]) => rows.filter((r) => shownStatus(r) === s).length;

  // negrita en «Contenido»: pone (o quita) **asteriscos** alrededor de lo seleccionado; la web los muestra en negrita
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const onBold = () => {
    const el = bodyRef.current;
    if (!el) return;
    const next = toggleBold(el.value, el.selectionStart, el.selectionEnd);
    setForm((f) => ({ ...f, body: next.value }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.start, next.end);
    });
  };

  const formWindow = (
    <MiniModal
      open={showForm}
      anchor={editingId ? editAnchor : undefined}
      onClose={() => setShowForm(false)}
      locked={saving}
      title={editingId ? "Editar anuncio" : "Nuevo anuncio"}
      wide
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => setShowForm(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button size="sm" loading={saving} disabled={!form.title.trim() || !form.body.trim()} onClick={onSave}>
            {saving ? "Publicando…" : "Publicar"}
          </Button>
        </>
      }
    >
      <div className="sp-field">
        <label htmlFor="an-title">Título</label>
        <div className="sp-field__control admin-field">
          <input id="an-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
      </div>
      <div className="sp-field">
        <label htmlFor="an-body">Contenido</label>
        <div className="sp-field__control admin-field">
          <div className="rich-field">
            <div className="rich-field__tools">
              <button
                type="button"
                className="icon-btn"
                aria-label="Negrita (Ctrl+B)"
                title="Negrita (Ctrl+B)"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onBold}
              >
                <TextBoldIcon width={14} height={14} />
              </button>
              <span className="rich-field__tip">Selecciona una parte del texto y toca el botón</span>
            </div>
            <textarea
              ref={bodyRef}
              id="an-body"
              rows={3}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
                  e.preventDefault();
                  onBold();
                }
              }}
            />
          </div>
          {hasBold(form.body) && (
            <p className="rich-preview">
              <span className="admin-field__hint">Así se verá:</span> <RichText text={form.body} />
            </p>
          )}
        </div>
      </div>
      <div className="sp-field">
        <label>Público</label>
        <div className="sp-field__control">
          <SelectField value={form.audience} onChange={(v) => setForm({ ...form, audience: v as AnnouncementInput["audience"] })} options={AUDIENCE} />
        </div>
      </div>
      <div className="sp-field">
        <label>Ubicación</label>
        <div className="sp-field__control">
          <SelectField value={form.placement} onChange={(v) => setForm({ ...form, placement: v as AnnouncementInput["placement"] })} options={PLACEMENT} />
        </div>
      </div>
      <div className="sp-field">
        <label htmlFor="an-until">Hasta</label>
        <div className="sp-field__control admin-field">
          <input
            id="an-until"
            type="datetime-local"
            value={toLocalInput(form.endsAt)}
            onChange={(e) => setForm({ ...form, endsAt: e.target.value ? new Date(e.target.value).toISOString() : null, countdown: e.target.value ? form.countdown : false })}
          />
          <span className="admin-field__hint">Opcional. Sin fecha, queda publicado hasta que lo elimines.</span>
        </div>
      </div>
      {form.placement === "landing_banner" && (
        <>
          <div className="sp-field">
            <label htmlFor="an-badge">Etiqueta</label>
            <div className="sp-field__control admin-field">
              <input id="an-badge" maxLength={16} placeholder="-40%" value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} />
              <span className="admin-field__hint">Opcional. En móvil aparece debajo del texto, junto a la cuenta atrás.</span>
            </div>
          </div>
          <div className="sp-field">
            <label>Color de la franja</label>
            <div className="sp-field__control sp-field__control--stack">
              <SelectField value={form.tone} onChange={(v) => setForm({ ...form, tone: v as AnnouncementInput["tone"] })} options={TONE} />
              {form.tone === "auto" && (
                <span className="admin-field__hint">Blanca cuando la página está en modo oscuro y negra en modo claro.</span>
              )}
            </div>
          </div>
          <div className="sp-field">
            <label htmlFor="an-sticky">Anuncio fijo</label>
            <div className="sp-field__control admin-field">
              <button
                id="an-sticky"
                type="button"
                className={"switch" + (form.sticky ? " is-on" : "")}
                role="switch"
                aria-checked={form.sticky}
                aria-describedby="an-sticky-hint"
                onClick={() => setForm({ ...form, sticky: !form.sticky })}
              />
              <span className="admin-field__hint" id="an-sticky-hint">Mantiene el anuncio visible al desplazarse por la página.</span>
            </div>
          </div>
          <div className="sp-field">
            <label>Cuenta atrás</label>
            <div className="sp-field__control admin-field">
              <button
                type="button"
                className={"switch" + (form.countdown ? " is-on" : "")}
                role="switch"
                aria-checked={form.countdown}
                aria-label="Mostrar cuenta atrás"
                disabled={!form.endsAt}
                onClick={() => setForm({ ...form, countdown: !form.countdown })}
              >
                <i />
              </button>
              <span className="admin-field__hint">{form.endsAt ? "Muestra «Termina en 1 D 11 H» hasta la fecha de fin." : "Pon una fecha en «Hasta» para usarla."}</span>
            </div>
          </div>
        </>
      )}
    </MiniModal>
  );

  return (
    <div className="admin__page">
      <div className="admin__head">
        <h1 className="admin__title">Contenido y anuncios</h1>
      </div>

      <div className="admin__content">
        <div className="board">
          <div className="board__kpis">
            <div className="kpi">
              <p className="kpi__label">
                <Megaphone size={14} />
                Publicados
              </p>
              <p className="kpi__value">{count("published")}</p>
              <p className="kpi__foot">Visibles ahora en la web</p>
            </div>
            <div className="kpi">
              <p className="kpi__label">
                <PencilEdit02 size={14} />
                Borradores
              </p>
              <p className="kpi__value">{count("draft")}</p>
              <p className="kpi__foot">Sin publicar todavía</p>
            </div>
            <div className="kpi">
              <p className="kpi__label">
                <CheckCheck size={14} />
                Finalizados
              </p>
              <p className="kpi__value">{count("finished")}</p>
              <p className="kpi__foot">Retirados o vencidos</p>
            </div>
          </div>
        </div>


        <div className="board">
          <div className="board__toolbar">
            <p className="board__title">
              Anuncios <span className="board__count">{rows.length}</span>
            </p>
            <div className="board__tools">
              <div className="mini-anchor">
                <Button size="sm" data-mini-trigger aria-expanded={showForm && !editingId} onClick={startNew}>
                  <PlusSign size={14} />
                  Nuevo anuncio
                </Button>
                {!editingId && formWindow}
              </div>
            </div>
          </div>

          {status === "loading" && <p className="board__empty">Cargando anuncios…</p>}
          {status === "error" && <p className="board__empty">No pudimos cargar los anuncios.</p>}
          {status === "ready" && rows.length === 0 && <p className="board__empty">Todavía no hay anuncios.</p>}

          {status === "ready" && rows.length > 0 && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Título</th>
                    <th>Público</th>
                    <th>Ubicación</th>
                    <th>Vigencia</th>
                    <th>Estado</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.title}</td>
                      <td>{row.audience === "general" ? "General" : "Compradores"}</td>
                      <td>{row.placement === "landing_banner" ? "Landing" : "Biblioteca"}</td>
                      <td className="is-muted">{vigencia(row)}</td>
                      <td>
                        <span className="status-pill" data-status={STATUS_TONE[shownStatus(row)]}>
                          {STATUS_LABEL[shownStatus(row)]}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions row-actions--end">
                          <AnimateIcon animateOnHover asChild>
                            <button
                              type="button"
                              className="icon-btn"
                              data-mini-trigger
                              aria-label={`Editar «${row.title}»`}
                              title="Editar"
                              onClick={(e) => startEdit(row, e.currentTarget)}
                            >
                              <PencilEdit02 size={14} />
                            </button>
                          </AnimateIcon>
                          <AnimateIcon animateOnHover asChild>
                            <button
                              type="button"
                              className="icon-btn"
                              data-mini-trigger
                              aria-label={`Eliminar «${row.title}»`}
                              aria-expanded={deleting?.row.id === row.id}
                              title="Eliminar"
                              onClick={(e) => askDelete(row, e.currentTarget)}
                            >
                              <Delete02 size={14} />
                            </button>
                          </AnimateIcon>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <SectionsBoard />
      </div>
      {editingId && formWindow}
      <MiniModal
        open={!!deleting}
        anchor={deleting?.anchor}
        onClose={() => setDeleting(null)}
        locked={removing}
        title="Eliminar anuncio"
        className="mini-modal--sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDeleting(null)} disabled={removing}>
              Cancelar
            </Button>
            <Button size="sm" loading={removing} onClick={onDelete}>
              {removing ? "Eliminando…" : "Eliminar"}
            </Button>
          </>
        }
      >
        <p>
          «{deleting?.row.title}» se borra para siempre: deja de verse en la {deleting?.row.placement === "library" ? "biblioteca" : "web"} y no se
          puede recuperar.
        </p>
        {deleteError && (
          <p className="mini-modal__error" role="alert">
            {deleteError}
          </p>
        )}
      </MiniModal>
    </div>
  );
}

/** Qué secciones de la web se ven: se apagan aquí y la página las quita (sin volver a publicar). */
function SectionsBoard() {
  const [hidden, setHidden] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetchHiddenSections().then(setHidden).catch(() => setError(true));
  }, []);
  const toggle = async (id: string) => {
    if (!hidden) return;
    const next = hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id];
    setBusy(id);
    setError(false);
    try {
      await saveHiddenSections(next);
      setHidden(next);
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="board">
      <div className="board__toolbar">
        <p className="board__title">Secciones de la web</p>
        <div className="board__actions">{error && <span className="is-muted">No pudimos guardar el cambio. Intenta otra vez.</span>}</div>
      </div>
      {!hidden ? (
        <p className="board__empty">{error ? "No pudimos cargar las secciones." : "Cargando…"}</p>
      ) : (
        <ul className="section-toggles">
          {LANDING_SECTIONS.map(([id, label]) => {
            const on = !hidden.includes(id);
            return (
              <li key={id}>
                <span>{label}</span>
                <span className="status-pill" data-status={on ? "completed" : "pending"}>
                  {on ? "Visible" : "Oculta"}
                </span>
                <button
                  type="button"
                  className={"switch" + (on ? " is-on" : "")}
                  role="switch"
                  aria-checked={on}
                  aria-label={`${on ? "Ocultar" : "Mostrar"} ${label}`}
                  disabled={busy === id}
                  onClick={() => toggle(id)}
                >
                  <i />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
