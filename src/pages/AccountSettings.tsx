import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { usePrefs } from "../lib/prefs";
import { supabase } from "../lib/supabase";
import type { AccountContext } from "../lib/useSession";
import { Button } from "../components/Button";
import { UserRound } from "../components/animate-ui/icons/hugeicons/user-round";
import { Mail01 } from "../components/animate-ui/icons/hugeicons/mail-01";
import { LockKeyhole } from "../components/animate-ui/icons/hugeicons/lock-keyhole";
import { Download01 } from "../components/animate-ui/icons/hugeicons/download-01";
import { Megaphone } from "../components/animate-ui/icons/hugeicons/megaphone";
import { Delete02 } from "../components/animate-ui/icons/hugeicons/delete-02";
import { Upload01 } from "../components/animate-ui/icons/hugeicons/upload-01";
import { Check } from "../components/animate-ui/icons/hugeicons/check";
import { Cancel01 } from "../components/animate-ui/icons/hugeicons/cancel-01";
import { PencilEdit02 } from "../components/animate-ui/icons/hugeicons/pencil-edit-02";
import { Modal } from "../components/Modal";
import { CaptchaBox, useCaptcha } from "../components/Captcha";

const AVATAR_TYPES = ["image/jpeg", "image/png"];
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

type Status = "idle" | "submitting" | "success";

export function AccountSettings() {
  const { c, lang } = usePrefs();
  const t = c.dashboard.account;
  const navigate = useNavigate();
  const { userId, email, createdAt, name: initialName, avatarUrl: initialAvatarUrl, updateProfile } = useOutletContext<AccountContext>();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const nameEditActionRef = useRef<HTMLDivElement>(null);
  const restoreNameFocus = useRef(false);

  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(initialName ?? "");
  const [savedName, setSavedName] = useState(initialName ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameStatus, setNameStatus] = useState<Status>("idle");

  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  const [codeStatus, setCodeStatus] = useState<"idle" | "sending">("idle");
  const [codeError, setCodeError] = useState<string | null>(null);

  const createdLabel = new Intl.DateTimeFormat(lang, { dateStyle: "long" }).format(new Date(createdAt));

  useEffect(() => {
    if (editingName) {
      nameInputRef.current?.focus();
    } else if (restoreNameFocus.current) {
      nameEditActionRef.current?.querySelector("button")?.focus();
      restoreNameFocus.current = false;
    }
  }, [editingName]);

  const beginNameEdit = () => {
    setName(savedName);
    setNameError(null);
    setNameStatus("idle");
    restoreNameFocus.current = true;
    setEditingName(true);
  };

  const cancelNameEdit = () => {
    setNameError(null);
    setEditingName(false);
  };

  const onSaveName = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingName || nameStatus === "submitting" || name.trim() === savedName) return;

    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(t.errors.nameRequired);
      return;
    }
    setNameError(null);

    setNameStatus("submitting");
    try {
      const { error } = await supabase!.from("profiles").update({ name: trimmed }).eq("id", userId);
      if (error) throw error;
      updateProfile({ name: trimmed });
      setSavedName(trimmed);
      setNameStatus("success");
      setEditingName(false);
    } catch {
      setNameStatus("idle");
      setNameError(t.errors.generic);
    }
  };

  const onAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setAvatarError(null);
    if (!AVATAR_TYPES.includes(file.type)) {
      setAvatarError(t.errors.avatarType);
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setAvatarError(t.errors.avatarSize);
      return;
    }

    setAvatarUploading(true);
    try {
      const ext = file.type === "image/png" ? "png" : "jpg";
      const path = `${userId}/avatar.${ext}`;
      const { error: uploadError } = await supabase!.storage.from("avatars").upload(path, file, { upsert: true, cacheControl: "3600" });
      if (uploadError) throw uploadError;

      const { data } = supabase!.storage.from("avatars").getPublicUrl(path);
      const publicUrl = `${data.publicUrl}?t=${Date.now()}`;
      const { error: updateError } = await supabase!.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId);
      if (updateError) throw updateError;

      setAvatarUrl(publicUrl);
      updateProfile({ avatarUrl: publicUrl });
    } catch {
      setAvatarError(t.errors.avatarGeneric);
    } finally {
      setAvatarUploading(false);
    }
  };

  const onRemoveAvatar = async () => {
    if (avatarUploading) return;
    setAvatarUploading(true);
    setAvatarError(null);
    try {
      const { error } = await supabase!.from("profiles").update({ avatar_url: null }).eq("id", userId);
      if (error) throw error;
      setAvatarUrl(null);
      updateProfile({ avatarUrl: null });
    } catch {
      setAvatarError(t.errors.avatarGeneric);
    } finally {
      setAvatarUploading(false);
    }
  };

  // envía el código de recuperación al correo y sigue en la página de restablecer, ya en el paso del código
  const captcha = useCaptcha();
  const onChangePassword = async () => {
    if (codeStatus === "sending") return;
    setCodeError(null);
    setCodeStatus("sending");
    try {
      const captchaToken = await captcha.token();
      if (captchaToken === null) {
        setCodeStatus("idle");
        setCodeError(c.auth.captcha);
        return;
      }
      const { error } = await supabase!.auth.resetPasswordForEmail(email, { captchaToken });
      captcha.reset();
      if (error) {
        setCodeStatus("idle");
        setCodeError(
          /captcha/i.test(error.message) ? c.auth.captcha : /rate limit|too many/i.test(error.message) ? t.errors.rateLimited : t.errors.generic,
        );
        return;
      }
      navigate("/recuperar-contrasena", { state: { email, codeSent: true } });
    } catch {
      setCodeStatus("idle");
      setCodeError(t.errors.connection);
    }
  };

  // descarga todo lo que la base guarda de este usuario (cada tabla solo devuelve sus filas, por RLS)
  const d = t.data;
  const [exporting, setExporting] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [newsDone, setNewsDone] = useState(false);

  const onExport = async () => {
    if (exporting || !supabase) return;
    setExporting(true);
    setDataError(null);
    try {
      const sb = supabase;
      const tables = ["profiles", "purchases", "licenses", "license_activations", "reviews", "legal_consents"] as const;
      const rows = await Promise.all(
        tables.map(async (table) => {
          const { data, error } = await sb.from(table).select("*");
          return [table, error ? { error: error.message } : data] as const;
        }),
      );
      const file = { exportedAt: new Date().toISOString(), account: { id: userId, email, createdAt }, ...Object.fromEntries(rows) };
      const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `hyro-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDataError(t.errors.generic);
    } finally {
      setExporting(false);
    }
  };

  const onUnsubscribe = async () => {
    if (!supabase) return;
    setDataError(null);
    const { error } = await supabase.rpc("newsletter_unsubscribe_me");
    if (error) setDataError(t.errors.generic);
    else setNewsDone(true);
  };

  // eliminar la cuenta: ventana que explica qué se borra y qué se guarda por ley, y pide escribir ELIMINAR
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const canDelete = deleteText.trim().toUpperCase() === "ELIMINAR";

  const onDeleteAccount = async () => {
    if (!supabase || !canDelete || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    const { data, error } = await supabase.functions.invoke<{ deleted?: boolean; error?: string }>("delete-account", { body: { confirm: "ELIMINAR" } });
    if (error || !data?.deleted) {
      let code: string | undefined = data?.error;
      const response = (error as { context?: Response } | null)?.context;
      if (response && typeof response.json === "function") code = (await response.json().catch(() => null))?.error;
      setDeleting(false);
      setDeleteError(code === "admin_account" ? d.deleteAdmin : d.deleteError);
      return;
    }
    // la cuenta ya no existe: se cierra la sesión local y se vuelve a la landing
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    window.location.replace("/");
  };

  const nameChanged = name.trim() !== savedName;

  return (
    <div className="dash__section acct-page">
      <h1 className="sr-only">{t.title}</h1>

      <div className="acct-me">
        <span className="avatar-preview" aria-hidden="true">
          {avatarUrl ? <img src={avatarUrl} alt="" /> : <UserRound size={28} />}
        </span>
        <div className="acct-me__info">
          <h2 className="acct-me__name">{savedName || email}</h2>
          <p className="acct-me__meta">{t.createdOn(createdLabel)}</p>
          {avatarError && <p className="field__error" role="alert">{avatarError}</p>}
        </div>
        <div className="acct-me__actions">
          <input ref={avatarInputRef} type="file" hidden accept="image/png,image/jpeg" onChange={onAvatarChange} />
          <Button variant="soft" size="sm" onClick={() => avatarInputRef.current?.click()} loading={avatarUploading}>
            {!avatarUploading && <Upload01 size={15} aria-hidden="true" />}
            {avatarUploading ? t.uploadingPhoto : avatarUrl ? t.changePhoto : t.uploadPhoto}
          </Button>
          {avatarUrl && (
            <Button variant="soft" size="sm" onClick={onRemoveAvatar} disabled={avatarUploading}>
              <Delete02 size={15} aria-hidden="true" />
              {t.removePhoto}
            </Button>
          )}
        </div>
      </div>

      <section className="acct-group" aria-labelledby="account-profile">
        <h2 className="acct-group__title" id="account-profile">{t.profileGroup}</h2>
        <div className="acct-panel">
          <form className="acct-row" onSubmit={onSaveName} noValidate>
            <UserRound size={19} className="acct-row__icon" aria-hidden="true" />
            <div className="acct-row__copy">
              {editingName ? (
                <>
                  <label className="acct-row__title" htmlFor="account-name">{t.nameLabel}</label>
                  <p className="acct-board__hint" id="account-name-hint">{t.nameHint}</p>
                </>
              ) : (
                <>
                  <h3 className="acct-row__title">{t.nameLabel}</h3>
                  <p className={savedName ? "acct-row__value" : "acct-board__hint"}>{savedName || t.nameHint}</p>
                  {nameStatus === "success" && <p className="acct-board__hint" role="status">{t.nameSaved}</p>}
                </>
              )}
            </div>
            {editingName ? (
              <div className="acct-row__field">
                <div className="acct-board__row">
                  <input
                    ref={nameInputRef}
                    id="account-name"
                    className="acct-input acct-name-input"
                    type="text"
                    value={name}
                    aria-invalid={Boolean(nameError)}
                    aria-describedby={nameError ? "account-name-hint account-name-error" : "account-name-hint"}
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameError(null);
                    }}
                    readOnly={nameStatus === "submitting"}
                    placeholder={t.namePlaceholder}
                    autoComplete="name"
                    maxLength={60}
                  />
                  <div className="acct-name-actions">
                    <Button type="submit" variant="soft" size="sm" disabled={!nameChanged} loading={nameStatus === "submitting"}>
                      {nameStatus !== "submitting" && <Check size={15} aria-hidden="true" />}
                      {nameStatus === "submitting" ? t.savingName : t.saveName}
                    </Button>
                    <Button variant="soft" size="sm" onClick={cancelNameEdit} disabled={nameStatus === "submitting"}>
                      <Cancel01 size={15} aria-hidden="true" />
                      {t.cancelEdit}
                    </Button>
                  </div>
                </div>
                {nameError && <p id="account-name-error" className="field__error" role="alert">{nameError}</p>}
              </div>
            ) : (
              <div className="acct-row__action" ref={nameEditActionRef}>
                <Button variant="soft" size="sm" onClick={beginNameEdit}>
                  <PencilEdit02 size={15} aria-hidden="true" />
                  {t.editName}
                </Button>
              </div>
            )}
          </form>
          <div className="acct-row">
            <Mail01 size={19} className="acct-row__icon" aria-hidden="true" />
            <div className="acct-row__copy">
              <h3 className="acct-row__title">{t.emailLabel}</h3>
              <p className="acct-row__value">{email}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="acct-group" aria-labelledby="account-access">
        <h2 className="acct-group__title" id="account-access">{t.accessGroup}</h2>
        <div className="acct-panel">
          <div className="acct-row">
            <LockKeyhole size={19} className="acct-row__icon" aria-hidden="true" />
            <div className="acct-row__copy">
              <h3 className="acct-row__title">{t.passwordTitle}</h3>
              <p className="acct-board__hint">{t.passwordDesc}</p>
              {codeError && <p className="field__error" role="alert">{codeError}</p>}
              <CaptchaBox captcha={captcha} />
            </div>
            <Button variant="soft" size="sm" onClick={onChangePassword} loading={codeStatus === "sending"}>
              {codeStatus !== "sending" && <LockKeyhole size={15} aria-hidden="true" />}
              {codeStatus === "sending" ? t.sendingCode : t.changePassword}
            </Button>
          </div>
        </div>
      </section>

      <section className="acct-group" aria-labelledby="account-privacy">
        <h2 className="acct-group__title" id="account-privacy">{t.privacyGroup}</h2>
        <div className="acct-panel">
          <div className="acct-row">
            <Download01 size={19} className="acct-row__icon" aria-hidden="true" />
            <div className="acct-row__copy">
              <h3 className="acct-row__title">{d.title}</h3>
              <p className="acct-board__hint">
                {d.exportDesc}{" "}
                <a className="acct-board__link" href="/legal/privacidad" target="_blank" rel="noopener">{d.policy}</a>
              </p>
              {dataError && <p className="field__error" role="alert">{dataError}</p>}
            </div>
            <Button variant="soft" size="sm" onClick={onExport} loading={exporting}>
              {!exporting && <Download01 size={15} aria-hidden="true" />}
              {exporting ? d.exporting : d.exportBtn}
            </Button>
          </div>
          <div className="acct-row">
            <Megaphone size={19} className="acct-row__icon" aria-hidden="true" />
            <div className="acct-row__copy">
              <h3 className="acct-row__title">{d.newsTitle}</h3>
              <p className="acct-board__hint" role={newsDone ? "status" : undefined}>
                {newsDone ? d.newsDone : d.newsDesc}
              </p>
            </div>
            <Button variant="soft" size="sm" onClick={onUnsubscribe} disabled={newsDone}>
              <Mail01 size={15} aria-hidden="true" />
              {d.newsBtn}
            </Button>
          </div>
        </div>
      </section>

      <section className="acct-panel acct-panel--danger" aria-labelledby="account-danger">
        <div className="acct-row">
          <Delete02 size={19} className="acct-row__icon" aria-hidden="true" />
          <div className="acct-row__copy">
            <h2 className="acct-row__title" id="account-danger">{d.deleteRowTitle}</h2>
            <p className="acct-board__hint">{d.deleteDesc}</p>
          </div>
          <Button
            variant="soft"
            size="sm"
            onClick={() => {
              setDeleteText("");
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          >
            <Delete02 size={15} aria-hidden="true" />
            {d.deleteBtn}
          </Button>
        </div>
      </section>
      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} locked={deleting} title={d.deleteTitle} className="dlg--sm acct-delete" role="alertdialog">
        <p className="acct-delete__label">{d.deleteGoneLabel}</p>
        <ul className="acct-delete__list">
          {d.deleteGone.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="acct-delete__kept">{d.deleteKept}</p>
        <label className="acct-delete__confirm" htmlFor="delete-confirm">
          {d.deleteConfirmLabel}
        </label>
        <input
          id="delete-confirm"
          className="acct-input"
          value={deleteText}
          onChange={(e) => setDeleteText(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          data-autofocus
        />
        {deleteError && (
          <p className="field__error" role="alert">
            {deleteError}
          </p>
        )}
        <div className="acct-delete__actions">
          <Button variant="soft" size="sm" onClick={() => setDeleteOpen(false)} disabled={deleting}>
            <Cancel01 size={15} aria-hidden="true" />
            {d.deleteCancel}
          </Button>
          <Button size="sm" className="acct-delete__go" onClick={onDeleteAccount} disabled={!canDelete} loading={deleting}>
            {!deleting && <Delete02 size={15} aria-hidden="true" />}
            {deleting ? d.deleting : d.deleteConfirm}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
