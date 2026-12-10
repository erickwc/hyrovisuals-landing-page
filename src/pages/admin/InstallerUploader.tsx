import { useEffect, useState } from "react";
import {
  createVersionDraft,
  installerObjectKey,
  attachUploadedInstaller,
  requestUploadUrl,
  uploadFileToR2,
  updateVersionDraftNotes,
  type InstallerPlatform,
  type ProductVersion,
} from "../../lib/admin-data";
import { MiniModal } from "../../components/MiniModal";
import { Button } from "../../components/Button";
import { Upload01 } from "../../components/animate-ui/icons/hugeicons/upload-01";

const PLATFORMS: { platform: InstallerPlatform; label: string; accept: string }[] = [
  { platform: "windows", label: "Windows", accept: ".exe,.msi" },
  { platform: "macos", label: "macOS", accept: ".dmg,.pkg,.zip" },
];

// Mini ventana "Actualizar instaladores": versión, archivos y novedades. Guarda la versión como borrador
// y sube cada archivo a R2; mientras sube no se puede cerrar, para no dejar la versión a medias.
export function InstallerUploader({
  open,
  productId,
  productSlug,
  versions,
  target,
  onClose,
  onUploaded,
}: {
  open: boolean;
  productId: string;
  productSlug: string;
  versions: ProductVersion[];
  target?: { version: ProductVersion; platform?: InstallerPlatform; anchor: HTMLElement };
  onClose: () => void;
  onUploaded: () => void;
}) {
  const [version, setVersion] = useState("");
  const [changelog, setChangelog] = useState("");
  const [files, setFiles] = useState<Partial<Record<InstallerPlatform, File>>>({});
  const [progress, setProgress] = useState<Partial<Record<InstallerPlatform, number>>>({});
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const editing = target !== undefined && target.platform === undefined;

  // Cargar las notas del borrador al abrir el editor.
  useEffect(() => {
    if (!open) return;
    setVersion("");
    setChangelog(editing ? target.version.changelog : "");
    setFiles({});
    setProgress({});
    setError(null);
  }, [open, editing, target]);

  const enteredVersion = target?.version.version ?? version.trim();
  const normalized = productSlug === "hyro-visuals" && /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(enteredVersion)
    ? `${enteredVersion}.0` : enteredVersion;
  const existing = target?.version ?? versions.find((item) => item.version === enteredVersion)
    ?? versions.find((item) => item.version === normalized);
  const isUploaded = (platform: InstallerPlatform) => existing?.installers.some(
    (installer) => installer.platform === platform && installer.status === "uploaded",
  );
  const platforms = target?.platform ? PLATFORMS.filter(({ platform }) => platform === target.platform) : PLATFORMS;
  const canUpload = !!enteredVersion && !uploading && (editing || platforms.some(({ platform }) => files[platform] && !isUploaded(platform)));

  const onUpload = async () => {
    if (!canUpload) return;
    setUploading(true);
    setError(null);
    try {
      const release = target?.version ?? await createVersionDraft(productId, existing?.version ?? normalized, changelog);
      if (editing) await updateVersionDraftNotes(release.id, changelog);
      for (const { platform } of platforms) {
        const file = files[platform];
        if (!file || isUploaded(platform)) continue;
        if (release.installers.some((installer) => installer.platform === platform && installer.status === "uploaded")) {
          throw new Error(`Esta versión ya tiene un instalador para ${platform === "windows" ? "Windows" : "macOS"}.`);
        }
        const key = installerObjectKey(productSlug, release.version, platform, `${crypto.randomUUID()}/${file.name}`);
        const uploadUrl = await requestUploadUrl(key);
        await uploadFileToR2(uploadUrl, file, (pct) => setProgress((p) => ({ ...p, [platform]: pct })));
        await attachUploadedInstaller(release.id, platform, key, file.size);
        setFiles((selected) => ({ ...selected, [platform]: undefined }));
      }
      onClose();
      onUploaded();
    } catch (err) {
      setError((err as { message?: string } | null)?.message ?? "No se pudo completar la subida.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <MiniModal
      open={open}
      anchor={target?.anchor}
      wide={!target || editing}
      locked={uploading}
      title={editing ? `Editar borrador · ${enteredVersion}` : target ? `Subir instalador de ${platforms[0].label} · ${enteredVersion}` : "Actualizar instaladores"}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={uploading}>
            Cancelar
          </Button>
          <Button size="sm" loading={uploading} disabled={!canUpload} onClick={onUpload}>
            {editing ? (uploading ? "Guardando…" : "Guardar cambios") : uploading ? "Subiendo…" : target ? "Subir instalador" : "Subir instaladores"}
          </Button>
        </>
      }
    >
      {!target && <div className="sp-field">
        <label htmlFor="iu-version">Versión</label>
        <div className="sp-field__control admin-field">
          <input id="iu-version" list="iu-versions" placeholder="1.5.0" value={version} disabled={uploading} onChange={(e) => { setVersion(e.target.value); setFiles({}); setProgress({}); }} />
          <datalist id="iu-versions">
            {versions.map((item) => <option key={item.id} value={item.version} />)}
          </datalist>
          <span className="admin-field__hint">Escribe una versión nueva o elige una existente para completar sus instaladores.</span>
        </div>
      </div>}
      {platforms.map(({ platform, label, accept }) => (
        <div className="sp-field" key={platform}>
          <label>{label}</label>
          <div className="sp-field__control admin-field">
            {isUploaded(platform) ? <span className="admin-field__hint">Instalador subido</span> : <label className="file-pick" data-has-file={Boolean(files[platform])} aria-disabled={uploading || undefined}>
              <Upload01 size={14} />
              <span>{files[platform]?.name ?? "Seleccionar archivo"}</span>
              <input key={existing?.id ?? normalized} type="file" accept={accept} disabled={uploading} onChange={(e) => setFiles((f) => ({ ...f, [platform]: e.target.files?.[0] }))} />
            </label>}
            {files[platform] && progress[platform] !== undefined && <span className="admin-field__hint">Subiendo {progress[platform]}%</span>}
          </div>
        </div>
      ))}
      {(editing || !existing) && <div className="sp-field">
        <label htmlFor="iu-notes">Novedades</label>
        <div className="sp-field__control admin-field">
          <textarea
            id="iu-notes"
            rows={4}
            placeholder="Qué cambió en esta versión…"
            value={changelog}
            disabled={uploading}
            onChange={(e) => setChangelog(e.target.value)}
          />
        </div>
      </div>}
      {error && <p className="form-error">{error}</p>}
    </MiniModal>
  );
}
