import { useState } from "react";
import { Button } from "../../components/Button";
import { MiniModal } from "../../components/MiniModal";
import { deleteVersion, publishVersion, type InstallerPlatform, type ProductVersion, type ReleaseEmailStatus, type VersionInstaller } from "../../lib/admin-data";
import { InstallerUploader } from "./InstallerUploader";
import { formatDateTime } from "./periods";

type Status = "loading" | "ready" | "error";

const VERSION_LABEL: Record<ProductVersion["status"], string> = {
  draft: "Borrador",
  ready: "Lista",
  published: "Publicada",
  previous: "Anterior",
  failed: "Fallida",
};

// Publicada en blanco, fallida en rojo; borrador, lista y anterior en gris.
const VERSION_TONE: Record<ProductVersion["status"], string> = {
  draft: "pending",
  ready: "pending",
  published: "paid",
  previous: "previous",
  failed: "failed",
};

function formatBytes(n: number | null): string {
  if (!n) return "—";
  const mb = n / (1024 * 1024);
  if (mb < 0.1) return "<0.1 MB";
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}

function InstallerCell({ installer, onUpload }: { installer?: VersionInstaller; onUpload: (anchor: HTMLElement) => void }) {
  if (installer?.status !== "uploaded") return (
    <button type="button" className="row-action" data-mini-trigger onClick={(event) => onUpload(event.currentTarget)}>
      {installer ? "Reintentar subida" : "Sin instalador"}
    </button>
  );
  return (
    <span className="coupon-cell">
      <span className="status-pill" data-status="paid">Subido</span>
      <span>{formatBytes(installer.size_bytes)}</span>
      <button type="button" className="row-action" data-mini-trigger aria-label="Reemplazar instalador"
        onClick={(event) => onUpload(event.currentTarget)}>Reemplazar</button>
    </span>
  );
}

// Versiones e instaladores de un producto, dentro de su página (debajo de los planes).
// Se suben con "Actualizar instaladores", en la barra de arriba de la página.
export function VersionsBoard({ versions, status, productName, productId, productSlug, onChange }: {
  versions: ProductVersion[]; status: Status; productName: string; productId: string; productSlug: string; onChange: () => void;
}) {
  const [uploadTarget, setUploadTarget] = useState<{ version: ProductVersion; platform?: InstallerPlatform; anchor: HTMLElement }>();
  const [selected, select] = useState<ProductVersion | null>(null);
  const [deleting, setDeleting] = useState<ProductVersion | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [notify, setNotify] = useState(true);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const openPublish = (version: ProductVersion, element: HTMLElement) => {
    setNotify(version.status !== "previous");
    setSubject(`${productName} ${version.version} ya está disponible`.slice(0, 150));
    setMessage((version.changelog.trim() || "Ya puedes descargar el nuevo instalador desde tu biblioteca.").slice(0, 5000));
    setError("");
    setAnchor(element);
    select(version);
  };

  const onPublish = async () => {
    if (!selected || busy || (notify && (!subject.trim() || !message.trim()))) return;
    setBusy(true);
    setError("");
    try {
      await publishVersion(selected.id, notify ? { subject: subject.trim(), message: message.trim() } : undefined);
      select(null);
      onChange();
    } catch (err) {
      setError((err as { message?: string } | null)?.message ?? "No se pudo publicar la versión.");
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!deleting || busy) return;
    setBusy(true);
    setError("");
    try {
      await deleteVersion(deleting);
      setDeleting(null);
      onChange();
    } catch (err) {
      setError((err as { message?: string } | null)?.message ?? "No se pudo eliminar la versión.");
    } finally {
      setBusy(false);
    }
  };

  const hasPending = versions.some(({ release_email_notices: mail }) => mail && pendingEmails(mail) > 0);

  return (
    <>
      <div className="board">
        <div className="board__toolbar">
          <p className="board__title">
            Versiones <span className="board__count">{versions.length}</span>
          </p>
          {hasPending && <Button variant="ghost" size="sm" onClick={onChange}>Actualizar estado del correo</Button>}
        </div>

        {status === "loading" && <p className="board__empty">Cargando versiones…</p>}
        {status === "error" && <p className="board__empty">No pudimos cargar las versiones.</p>}
        {status === "ready" && (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Versión</th>
                  <th>Estado</th>
                  <th>Windows</th>
                  <th>macOS · Chip M</th>
                  <th>macOS · Intel</th>
                  <th>Novedades</th>
                  <th>Creada</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {versions.length === 0 && (
                  <tr className="row-empty">
                    <td colSpan={8}>Todavía no hay versiones. Sube la primera con Actualizar instaladores.</td>
                  </tr>
                )}
                {versions.map((v) => {
                  const hasUpload = v.installers.some((i) => i.status === "uploaded");
                  const canPublish = (v.status === "draft" || v.status === "ready") && hasUpload;
                  return (
                    <tr key={v.id}>
                      <td>
                        <b>{v.version}</b>
                      </td>
                      <td>
                        <span className="status-pill" data-status={VERSION_TONE[v.status]}>
                          {VERSION_LABEL[v.status]}
                        </span>
                      </td>
                      <td>
                        <InstallerCell installer={v.installers.find((i) => i.platform === "windows")}
                          onUpload={(anchor) => setUploadTarget({ version: v, platform: "windows", anchor })} />
                      </td>
                      <td>
                        <InstallerCell installer={v.installers.find((i) => i.platform === "macos")}
                          onUpload={(anchor) => setUploadTarget({ version: v, platform: "macos", anchor })} />
                      </td>
                      <td>
                        <InstallerCell installer={v.installers.find((i) => i.platform === "macos-intel")}
                          onUpload={(anchor) => setUploadTarget({ version: v, platform: "macos-intel", anchor })} />
                      </td>
                      <td className={"cell-wrap" + (v.changelog ? "" : " is-muted")}>
                        {v.changelog || "Sin notas"}
                        {v.release_email_notices && <div className="admin-field__hint">{emailSummary(v.release_email_notices)}</div>}
                      </td>
                      <td className="is-muted">{formatDateTime(v.created_at)}</td>
                      <td>
                        {v.status === "draft" && (
                          <button type="button" className="row-action" data-mini-trigger
                            onClick={(event) => setUploadTarget({ version: v, anchor: event.currentTarget })}>
                            Editar
                          </button>
                        )}
                        {(canPublish || (v.status === "previous" && hasUpload)) && (
                          <button type="button" className="row-action" data-mini-trigger onClick={(event) => openPublish(v, event.currentTarget)}>
                            {v.status === "previous" ? "Volver a publicar" : "Publicar"}
                          </button>
                        )}
                        <button type="button" className="row-action" data-mini-trigger
                          onClick={(event) => {
                            setError("");
                            setAnchor(event.currentTarget);
                            setDeleting(v);
                          }}>
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {uploadTarget && <InstallerUploader open target={uploadTarget} productId={productId} productSlug={productSlug}
        versions={versions} onClose={() => setUploadTarget(undefined)} onUploaded={onChange} />}
      <MiniModal
        open={deleting !== null}
        anchor={anchor}
        title={`Eliminar versión ${deleting?.version ?? ""}`}
        onClose={() => setDeleting(null)}
        locked={busy}
        footer={<>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</Button>
          <Button size="sm" loading={busy} onClick={() => void onDelete()}>Eliminar definitivamente</Button>
        </>}
      >
        <p>Se eliminará la versión y se borrarán de Cloudflare sus instaladores de Windows y macOS. Esta acción es permanente.</p>
        {deleting?.status === "published" && <p>Esta es la versión publicada. Podrás publicar otra desde la lista.</p>}
        {error && deleting && <p role="alert" className="form-error">{error}</p>}
      </MiniModal>
      <MiniModal
        open={selected !== null}
        anchor={anchor}
        title={selected?.status === "previous" ? `Volver a publicar ${selected.version}` : `Publicar ${selected?.version ?? ""}`}
        onClose={() => select(null)}
        locked={busy}
        wide
        footer={<>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => select(null)}>Cancelar</Button>
          <Button size="sm" loading={busy} disabled={notify && (!subject.trim() || !message.trim())} onClick={() => void onPublish()}>
            {notify ? "Publicar y avisar" : "Publicar versión"}
          </Button>
        </>}
      >
        <p className="admin-field__hint">El instalador quedará disponible en la biblioteca de los compradores.</p>
        {selected?.status !== "previous" && <div className="sp-field">
          <label><input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} /> Avisar por correo</label>
          <span className="admin-field__hint">Se avisará a los compradores con licencia activa y correo verificado.</span>
        </div>}
        {notify && <>
          <div className="sp-field">
            <label htmlFor="release-email-subject">Asunto del correo</label>
            <div className="sp-field__control admin-field">
              <input id="release-email-subject" maxLength={150} value={subject} onChange={(event) => setSubject(event.target.value)} />
            </div>
          </div>
          <div className="sp-field">
            <label htmlFor="release-email-message">Mensaje y novedades</label>
            <div className="sp-field__control admin-field">
              <textarea id="release-email-message" rows={6} maxLength={5000} value={message} onChange={(event) => setMessage(event.target.value)} />
            </div>
            <span className="admin-field__hint">El mensaje incluirá un botón para abrir la biblioteca de Hyro.</span>
          </div>
        </>}
        {error && selected && <p role="alert" className="admin-field__hint">{error}</p>}
      </MiniModal>
    </>
  );
}

function pendingEmails(mail: ReleaseEmailStatus) {
  return mail.recipient_count - mail.sent_count - mail.skipped_count - mail.failed_count;
}

function emailSummary(mail: ReleaseEmailStatus): string {
  if (mail.recipient_count === 0) return "Correo · Sin destinatarios";
  const queued = pendingEmails(mail);
  const parts = [`${mail.sent_count} de ${mail.recipient_count} enviados`];
  if (queued > 0) parts.push(`${queued} pendientes`);
  if (mail.failed_count) parts.push(`${mail.failed_count} con error`);
  if (mail.skipped_count) parts.push(`${mail.skipped_count} omitidos`);
  return `Correo · ${parts.join(" · ")}`;
}
