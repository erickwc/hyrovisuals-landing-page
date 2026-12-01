import { useEffect, useState } from "react";
import { usePrefs } from "../lib/prefs";
import { asset } from "../lib/asset";
import { cleanInstagram, deleteReview, fetchDownloadUrl, fetchReview, markVersionSeen, platformName, releaseActivation, saveReview } from "../lib/account-data";
import type { License, Platform, Product } from "../lib/account-data";
import { Button } from "./Button";
import { MiniModal } from "./MiniModal";
import { AppleIcon, WindowsIcon } from "./HugeIcons";
import { AnimateIcon } from "./animate-ui/icons/icon";
import { Copy01 } from "./animate-ui/icons/hugeicons/copy-01";
import { Check } from "./animate-ui/icons/hugeicons/check";
import { Star } from "./animate-ui/icons/hugeicons/star";
import { View } from "./animate-ui/icons/hugeicons/view";
import { EyeOff } from "./animate-ui/icons/hugeicons/eye-off";
import { ArrowDown01 } from "./animate-ui/icons/hugeicons/arrow-down-01";
import { Delete02 } from "./animate-ui/icons/hugeicons/delete-02";

type ReviewStatus = "idle" | "submitting" | "error" | "confirmDelete" | "deleting" | "deleteError";

// el instalador de este equipo va primero
const PLATFORMS: Platform[] = /Mac|iPhone|iPad/.test(navigator.userAgent) ? ["mac", "windows"] : ["windows", "mac"];

// la clave con un guion cada cuatro caracteres (la guardada ya los trae; así sale igual aunque falten)
const grouped = (key: string) => key.replace(/-/g, "").match(/.{1,4}/g)?.join("-") ?? key;

export function ProductBoard({ product }: { product: Product }) {
  const { c, lang } = usePrefs();
  const t = c.dashboard.product;

  const [photoFailed, setPhotoFailed] = useState(false);
  const [downloading, setDownloading] = useState<"windows" | "mac" | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [shownPrimaryId, setShownPrimaryId] = useState<string | null>(null);
  const [shownModalId, setShownModalId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<{ id: string; detail: boolean } | null>(null);
  const [keysAnchor, setKeysAnchor] = useState<HTMLElement | null>(null);
  const [expandedKeyId, setExpandedKeyId] = useState<string | null>(null);
  const [released, setReleased] = useState<Set<string>>(() => new Set());
  const [releaseTarget, setReleaseTarget] = useState<{ id: string; anchor: HTMLButtonElement } | null>(null);
  const [releasing, setReleasing] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);

  const [reviewAnchor, setReviewAnchor] = useState<HTMLElement | null>(null);
  const [saved, setSaved] = useState({ rating: 0, comment: "", instagram: "" });
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [instagram, setInstagram] = useState("");
  // lo que escribió no es un usuario de Instagram (y no está vacío)
  const igInvalid = instagram.trim() !== "" && !cleanInstagram(instagram);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>("idle");
  const [reviewNotice, setReviewNotice] = useState<"saved" | "deleted" | null>(null);

  const keys = product.licenses.map((l) =>
    released.has(l.id) ? { ...l, inUse: false, activation: null } : l,
  );
  const primaryKey = keys.find((item) => item.inUse) ?? keys[0];
  const releaseKey = keys.find((item) => item.id === releaseTarget?.id);
  const groups = keys.reduce<{ planId: License["planId"]; items: License[] }[]>((acc, item) => {
    const group = acc.find((g) => g.planId === item.planId);
    if (group) group.items.push(item);
    else acc.push({ planId: item.planId, items: [item] });
    return acc;
  }, []);
  groups.sort((a, b) => Number(b.planId === "personal") - Number(a.planId === "personal"));

  useEffect(() => {
    if (product.hasUnseenVersion) markVersionSeen(product.id);
    fetchReview(product.id)
      .then((review) => {
        if (!review) return;
        setSaved({ rating: review.rating, comment: review.comment, instagram: review.instagram });
        setRating(review.rating);
        setComment(review.comment);
        setInstagram(review.instagram);
      })
      .catch(() => {});
  }, [product.id, product.hasUnseenVersion]);

  useEffect(() => {
    if (!reviewNotice) return;
    const id = setTimeout(() => setReviewNotice(null), 4000);
    return () => clearTimeout(id);
  }, [reviewNotice]);

  const onDownload = async (platform: "windows" | "mac") => {
    setDownloading(platform);
    setDownloadError(null);
    try {
      window.location.href = await fetchDownloadUrl(product.id, platform);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "No se pudo generar el enlace de descarga");
    } finally {
      setDownloading(null);
    }
  };

  const onCopy = async (item: License, detail: boolean) => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(grouped(item.key));
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 2000);
    } catch {
      setCopyError({ id: item.id, detail });
    }
  };

  const closeRelease = () => {
    if (document.activeElement?.closest(".lib-release-modal")) releaseTarget?.anchor.focus({ preventScroll: true });
    setReleaseTarget(null);
  };

  const onRelease = async () => {
    if (releasing || !releaseTarget || !releaseKey?.activation) return;
    setReleasing(true);
    setReleaseError(null);
    try {
      await releaseActivation(releaseKey.activation.id);
      const focus = document.activeElement;
      if (focus === document.body || focus?.closest(".lib-release-modal")) {
        releaseTarget.anchor.closest("li")?.querySelector<HTMLElement>(".key-field__copy")?.focus({ preventScroll: true });
      }
      setReleased((cur) => new Set(cur).add(releaseKey.id));
      setReleaseTarget(null);
    } catch (err) {
      const limit = err instanceof Error && err.message === "release_limit";
      setReleaseError(limit ? t.releaseLimit : t.releaseError);
    } finally {
      setReleasing(false);
    }
  };

  const planName = (item: License) => c.buy.plans[item.planId]?.name ?? item.planId;

  const keyField = (item: License, detail = false) => {
    const shown = (detail ? shownModalId : shownPrimaryId) === item.id;
    const setShown = detail ? setShownModalId : setShownPrimaryId;
    const copied = copiedId === item.id;
    const expanded = expandedKeyId === item.id;
    const formatted = grouped(item.key);
    const ending = detail && formatted.length > 4 ? formatted.slice(-4) : "";
    const masked = formatted.slice(0, formatted.length - ending.length).replace(/[^-]/g, "•").replace(/-/g, " ") + ending;
    return (
      <>
        <div className="key-field">
          {detail && (
            <span className="key-field__used" data-used={item.inUse} title={item.inUse ? t.inUse : t.available}>
              <Check size={10} strokeWidth={3} aria-hidden="true" />
              <span className="sr-only">{item.inUse ? t.inUse : t.available}</span>
            </span>
          )}
          <button type="button" className="key-field__eye" title={shown ? t.hideKey : t.showKey}
            aria-label={shown ? t.hideKey : t.showKey} aria-pressed={shown}
            onClick={() => setShown(shown ? null : item.id)}>
            {shown ? <EyeOff size={18} /> : <View size={18} />}
          </button>
          <code className="key-field__value" data-hidden={!shown} aria-hidden={!shown}>
            {shown ? formatted : masked}
          </code>
          {detail && (
            <button
              type="button"
              className="key-field__expand"
              aria-expanded={expanded}
              aria-controls={`key-detail-${item.id}`}
              aria-label={`${c.dashboard.library.viewDetails}. ${t.keyEnding(formatted.slice(-4))}`}
              disabled={releasing}
              onClick={() => {
                setExpandedKeyId(expanded ? null : item.id);
                setReleaseTarget(null);
              }}
            >
              <ArrowDown01 size={18} aria-hidden="true" />
            </button>
          )}
          <Button variant="ghost" size="sm" className="key-field__copy" aria-label={copied ? t.copied : t.copyKey} title={copied ? t.copied : t.copyKey} onClick={() => onCopy(item, detail)}>
            {copied ? <Check size={16} /> : <Copy01 size={16} />}
            {!detail && <span>{copied ? t.copied : t.copy}</span>}
          </Button>
        </div>
        {copyError?.id === item.id && copyError.detail === detail && <p className="key-error" role="alert">{t.copyError}</p>}
      </>
    );
  };

  // «Liberar equipo» (pide confirmar)
  const releaseButton = (item: License) =>
    item.activation && (
      <button
        type="button"
        className="key-release"
        data-mini-trigger
        aria-haspopup="dialog"
        aria-expanded={releaseTarget?.id === item.id}
        disabled={releasing}
        onClick={(event) => {
          if (releaseTarget?.id === item.id) return closeRelease();
          setReleaseError(null);
          setReleaseTarget({ id: item.id, anchor: event.currentTarget });
        }}
      >
        {t.release}
      </button>
    );

  const licenseDetails = (item: License) => {
    const activation = item.activation;
    const system = activation && platformName(activation.platform);
    const lastSeen = activation && new Date(activation.lastSeenAt);
    return (
      <div className="key-detail">
        {!item.inUse && <p className="key-detail__available">{t.available}</p>}
        {activation && (
          <>
            <dl className="key-detail__meta">
              <div><dt>{t.device}</dt><dd>{activation.deviceName || t.unknownDevice}</dd></div>
              {lastSeen && !Number.isNaN(lastSeen.getTime()) && (
                <div>
                  <dt>{t.lastSeen}</dt>
                  <dd><time dateTime={activation.lastSeenAt}>{lastSeen.toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" })}</time></dd>
                </div>
              )}
              {system && <div><dt>{t.system}</dt><dd>{system}</dd></div>}
            </dl>
            {releaseButton(item)}
          </>
        )}
      </div>
    );
  };

  const toggleReview = (el: HTMLElement) => {
    if (reviewAnchor) return setReviewAnchor(null);
    setKeysAnchor(null);
    setReleaseTarget(null);
    setRating(saved.rating);
    setComment(saved.comment);
    setInstagram(saved.instagram);
    setReviewStatus("idle");
    setReviewAnchor(el);
  };

  const onSubmitReview = async () => {
    if (rating === 0 || igInvalid) return;
    setReviewStatus("submitting");
    try {
      const review = await saveReview(product.id, rating, comment, instagram);
      setSaved({ rating: review.rating, comment: review.comment, instagram: review.instagram });
      setInstagram(review.instagram);
      setReviewStatus("idle");
      setReviewAnchor(null);
      setReviewNotice("saved");
    } catch {
      setReviewStatus("error");
    }
  };

  const onDeleteReview = async () => {
    setReviewStatus("deleting");
    try {
      await deleteReview(product.id);
      setSaved({ rating: 0, comment: "", instagram: "" });
      setRating(0);
      setComment("");
      setInstagram("");
      setReviewStatus("idle");
      setReviewAnchor(null);
      setReviewNotice("deleted");
    } catch {
      setReviewStatus("deleteError");
    }
  };

  const shownRating = hoverRating || rating;
  const busy = reviewStatus === "submitting" || reviewStatus === "deleting";
  const confirming = reviewStatus === "confirmDelete" || reviewStatus === "deleting";

  return (
    <article className="lib-product" aria-labelledby={`product-${product.id}`}>
      <header className="lib-product__header">
        <div className="lib-product__identity">
          <img
            className="lib-product__image"
            src={product.image && !photoFailed ? asset(product.image) : "/landing/img/favicon.png?v=2"}
            alt=""
            decoding="async"
            onError={() => setPhotoFailed(true)}
          />
          <div>
            <h2 className="lib-product__name" id={`product-${product.id}`}>{product.name}</h2>
            <p className="lib-product__version">
              {t.version} {product.version}
              {product.hasUnseenVersion && <span className="lib-product__new">{t.newVersion}</span>}
            </p>
          </div>
        </div>
      </header>
      <div className="lib-product__tools">
        <section className="lib-install" aria-labelledby={`install-${product.id}`}>
          <h3 className="lib-product__label" id={`install-${product.id}`}>{t.downloads}</h3>
          <div className="lib-install__buttons">
            {PLATFORMS.map((platform) => {
              const Logo = platform === "windows" ? WindowsIcon : AppleIcon;
              return (
                <Button
                  key={platform}
                  variant="soft"
                  size="sm"
                  aria-label={platform === "windows" ? t.downloadWindows : t.downloadMac}
                  onClick={() => onDownload(platform)}
                  loading={downloading === platform}
                  disabled={downloading !== null}
                >
                  {downloading !== platform && <Logo width={17} height={17} />}
                  {platform === "windows" ? t.downloadWindows : t.downloadMac}
                </Button>
              );
            })}
          </div>
          {downloadError && <p className="auth__msg" data-tone="error" role="alert">{downloadError}</p>}
        </section>

        {primaryKey && (
          <section className="lib-activation" aria-labelledby={`key-${product.id}`}>
            <h3 className="lib-product__label lib-activation__label" id={`key-${product.id}`}>
              {t.license}
              {keys.length > 1 && <span>{c.dashboard.purchases.planLabel(planName(primaryKey))}</span>}
            </h3>
            <div className="lib-activation__license">
              {keyField(primaryKey)}
              <Button
                variant="soft"
                size="sm"
                data-mini-trigger
                aria-haspopup="dialog"
                aria-expanded={Boolean(keysAnchor)}
                disabled={releasing}
                onClick={(event) => {
                  if (keysAnchor) {
                    setKeysAnchor(null);
                    setReleaseTarget(null);
                    return;
                  }
                  setReviewAnchor(null);
                  setExpandedKeyId(null);
                  setShownModalId(null);
                  setReleaseTarget(null);
                  setCopyError(null);
                  setKeysAnchor(event.currentTarget);
                }}
              >
                {keys.length > 1 ? t.viewKeys(keys.length) : c.dashboard.library.viewDetails}
              </Button>
            </div>
          </section>
        )}
      </div>
      {primaryKey && (
        <MiniModal
          open={Boolean(keysAnchor)}
          anchor={keysAnchor}
          locked={releasing}
          onClose={() => {
            if (document.activeElement?.closest(".lib-keys-modal")) keysAnchor?.focus({ preventScroll: true });
            setKeysAnchor(null);
            setReleaseTarget(null);
          }}
          title={keys.length > 1 ? t.licenses : t.license}
          className="lib-keys-modal"
          placement="left"
          wide
        >
          <div className="lib-keys">
            {groups.map((group) => (
              <div className="key-group" key={group.planId}>
                <h3 className="lib-product__label">{planName(group.items[0])}</h3>
                <ul className="key-list" role="list">
                  {group.items.map((item) => (
                    <li key={item.id}>
                      {keyField(item, true)}
                      <div id={`key-detail-${item.id}`} hidden={expandedKeyId !== item.id}>
                        {expandedKeyId === item.id && licenseDetails(item)}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <MiniModal
            open={Boolean(keysAnchor && releaseTarget && releaseKey?.activation)}
            anchor={releaseTarget?.anchor}
            title={t.releaseTitle}
            onClose={closeRelease}
            locked={releasing}
            className="lib-release-modal"
            placement="right"
            footer={
              <>
                <Button variant="ghost" size="sm" disabled={releasing} onClick={closeRelease}>{t.releaseCancel}</Button>
                <button type="button" className="key-release key-release--confirm" disabled={releasing} onClick={onRelease}>
                  {releasing ? t.releasing : t.release}
                </button>
              </>
            }
          >
            <p className="review-form__desc">{t.releaseDescription(product.name)}</p>
            {releaseError && <p className="key-error" role="alert">{releaseError}</p>}
          </MiniModal>
          <span className="sr-only" role="status">{copiedId ? t.copied : ""}</span>
        </MiniModal>
      )}
      <span className="sr-only" role="status">{!keysAnchor && copiedId ? t.copied : ""}</span>

      {product.changelog && (
        <details className="lib-news">
          <summary>{t.changelog}<ArrowDown01 size={18} /></summary>
          <p>{product.changelog}</p>
        </details>
      )}

      <button
        type="button"
        className="lib-review"
        data-mini-trigger
        aria-haspopup="dialog"
        aria-expanded={Boolean(reviewAnchor)}
        aria-label={saved.rating ? t.edit : t.addReview}
        onClick={(e) => toggleReview(e.currentTarget)}
      >
        <span className="lib-review__heading">
          <span className="lib-review__title">{saved.rating ? t.myReview : t.reviewCta}</span>
          {saved.rating > 0 && (
            <span className="lib-review__rating" role="img" aria-label={`${saved.rating} / 5`}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Star key={value} size={15} fill="currentColor" stroke="none" data-on={value <= saved.rating} />
              ))}
            </span>
          )}
        </span>
        {saved.comment && <span className="lib-review__comment">{saved.comment}</span>}
        {saved.instagram && <span className="lib-review__instagram">@{saved.instagram}</span>}
        {reviewNotice && <span className="lib-review__notice" aria-hidden="true">{reviewNotice === "deleted" ? t.reviewDeleted : t.reviewSuccess}</span>}
      </button>
      <span className="sr-only" role="status">
        {reviewNotice && (reviewNotice === "deleted" ? t.reviewDeleted : t.reviewSuccess)}
      </span>

      <MiniModal
        open={Boolean(reviewAnchor)}
        anchor={reviewAnchor}
        placement="top"
        className="lib-review-modal"
        onClose={() => setReviewAnchor(null)}
        locked={busy}
        title={t.reviewTitle}
        wide
        footer={
          confirming ? (
            // confirmación en el mismo pie: no abre otra ventana encima
            <>
              <span className="review-form__confirm">{t.deleteConfirm}</span>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setReviewStatus("idle")}>
                {t.deleteCancel}
              </Button>
              <Button size="sm" loading={reviewStatus === "deleting"} onClick={onDeleteReview}>
                {reviewStatus === "deleting" ? t.deleting : t.deleteYes}
              </Button>
            </>
          ) : (
            <>
              {saved.rating > 0 && (
                <AnimateIcon animateOnHover asChild>
                  <button type="button" className="review-form__delete" disabled={busy} onClick={() => setReviewStatus("confirmDelete")}>
                    <Delete02 size={16} />
                    {t.deleteReview}
                  </button>
                </AnimateIcon>
              )}
              <Button size="sm" disabled={rating === 0 || igInvalid} loading={reviewStatus === "submitting"} onClick={onSubmitReview}>
                {reviewStatus === "submitting" ? t.submitting : t.submitReview}
              </Button>
            </>
          )
        }
      >
        <div className="review-form">
          <p className="review-form__desc">{t.reviewSubtitle}</p>
          <div className="stars" role="radiogroup" aria-label={t.ratingLabel} onPointerLeave={() => setHoverRating(0)}>
            {[1, 2, 3, 4, 5].map((value) => (
              <AnimateIcon key={value} animateOnHover asChild>
                <button
                  type="button"
                  role="radio"
                  aria-checked={value === rating}
                  aria-label={`${value} / 5`}
                  data-active={value <= shownRating}
                  onPointerEnter={() => setHoverRating(value)}
                  onClick={() => setRating(value)}
                >
                  <Star size={22} fill="currentColor" stroke="none" />
                </button>
              </AnimateIcon>
            ))}
          </div>

          <textarea
            aria-label={t.commentLabel}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t.commentPlaceholder}
            maxLength={600}
          />

          {/* opcional: en la web se muestra su @ y lleva a su perfil (así se dan a conocer los productores) */}
          <div className="review-form__ig">
            <span className="field__control review-form__ig-field" data-invalid={igInvalid}>
              <b aria-hidden="true">@</b>
              <input
                type="text"
                aria-label={t.instagramLabel}
                aria-invalid={igInvalid}
                aria-describedby={igInvalid ? `review-instagram-error-${product.id}` : undefined}
                inputMode="text"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={60}
                value={instagram.replace(/^@/, "")}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder={t.instagramPlaceholder}
              />
            </span>
            {igInvalid && <span className="review-form__ig-hint" id={`review-instagram-error-${product.id}`}>{t.instagramInvalid}</span>}
          </div>

          {(reviewStatus === "error" || reviewStatus === "deleteError") && (
            <p className="auth__msg" data-tone="error">
              {reviewStatus === "error" ? t.reviewError : t.deleteError}
            </p>
          )}
        </div>
      </MiniModal>
    </article>
  );
}
