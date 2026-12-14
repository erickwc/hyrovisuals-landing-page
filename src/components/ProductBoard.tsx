import { useEffect, useState } from "react";
import { usePrefs } from "../lib/prefs";
import { asset } from "../lib/asset";
import { fetchDownloadUrl, fetchReview, markVersionSeen, platformName, releaseActivation } from "../lib/account-data";
import type { DownloadPlatform, License, Platform, Product, Review } from "../lib/account-data";
import { Button } from "./Button";
import { MiniModal } from "./MiniModal";
import { AppleIcon, WindowsIcon } from "./HugeIcons";
import { Copy01 } from "./animate-ui/icons/hugeicons/copy-01";
import { Check } from "./animate-ui/icons/hugeicons/check";
import { Star } from "./animate-ui/icons/hugeicons/star";
import { View } from "./animate-ui/icons/hugeicons/view";
import { EyeOff } from "./animate-ui/icons/hugeicons/eye-off";
import { ArrowDown01 } from "./animate-ui/icons/hugeicons/arrow-down-01";
import { ReviewModal } from "./ReviewModal";

// el instalador de este equipo va primero
const PLATFORMS: Platform[] = /Mac|iPhone|iPad/.test(navigator.userAgent) ? ["mac", "windows"] : ["windows", "mac"];

// la clave con un guion cada cuatro caracteres (la guardada ya los trae; así sale igual aunque falten)
const grouped = (key: string) => key.replace(/-/g, "").match(/.{1,4}/g)?.join("-") ?? key;

export function ProductBoard({ product }: { product: Product }) {
  const { c, lang } = usePrefs();
  const t = c.dashboard.product;

  const [photoFailed, setPhotoFailed] = useState(false);
  const [downloading, setDownloading] = useState<DownloadPlatform | null>(null);
  const [macAnchor, setMacAnchor] = useState<HTMLButtonElement | null>(null);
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
  const [saved, setSaved] = useState<Review | null>(null);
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
  }, [product.id, product.hasUnseenVersion]);

  useEffect(() => {
    let current = true;
    fetchReview(product.id).then((review) => {
      if (current) setSaved(review);
    }).catch(() => {});
    return () => { current = false; };
  }, [product.id]);

  useEffect(() => {
    if (!reviewNotice) return;
    const id = setTimeout(() => setReviewNotice(null), 4000);
    return () => clearTimeout(id);
  }, [reviewNotice]);

  const onDownload = async (platform: DownloadPlatform) => {
    setDownloading(platform);
    setDownloadError(null);
    try {
      window.location.href = await fetchDownloadUrl(product.id, platform);
      setMacAnchor(null);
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
    setReviewAnchor(el);
  };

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
                  data-mini-trigger={platform === "mac" ? true : undefined}
                  aria-haspopup={platform === "mac" ? "dialog" : undefined}
                  aria-expanded={platform === "mac" ? macAnchor !== null : undefined}
                  onClick={(event) => {
                    if (platform === "windows") { void onDownload(platform); return; }
                    setDownloadError(null);
                    const anchor = event.currentTarget;
                    setMacAnchor((current) => current ? null : anchor);
                  }}
                  loading={downloading === platform}
                  disabled={downloading !== null}
                >
                  {downloading !== platform && <Logo width={17} height={17} />}
                  {platform === "windows" ? t.downloadWindows : t.downloadMac}
                </Button>
              );
            })}
          </div>
          <MiniModal open={macAnchor !== null} anchor={macAnchor} align="start"
            title={t.macArchitecture} locked={downloading !== null} onClose={() => setMacAnchor(null)}>
            <div className="lib-install__buttons">
              <Button variant="soft" size="sm" loading={downloading === "mac"} disabled={downloading !== null}
                onClick={() => void onDownload("mac")}>{t.macAppleSilicon}</Button>
              <Button variant="soft" size="sm" loading={downloading === "mac-intel"} disabled={downloading !== null}
                onClick={() => void onDownload("mac-intel")}>{t.macIntel}</Button>
            </div>
            {downloadError && macAnchor && <p className="auth__msg" data-tone="error" role="alert">{downloadError}</p>}
          </MiniModal>
          {downloadError && !macAnchor && <p className="auth__msg" data-tone="error" role="alert">{downloadError}</p>}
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

      <button
        type="button"
        className="lib-review"
        data-mini-trigger
        aria-haspopup="dialog"
        aria-expanded={Boolean(reviewAnchor)}
        aria-label={saved ? t.edit : t.addReview}
        onClick={(e) => toggleReview(e.currentTarget)}
      >
        <span className="lib-review__heading">
          <span className="lib-review__title">{saved ? t.myReview : t.reviewCta}</span>
          {saved && saved.rating > 0 && (
            <span className="lib-review__rating" role="img" aria-label={`${saved.rating} / 5`}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Star key={value} size={15} fill="currentColor" stroke="none" data-on={value <= saved.rating} />
              ))}
            </span>
          )}
        </span>
        {saved?.comment && <span className="lib-review__comment">{saved.comment}</span>}
        {saved?.instagram && <span className="lib-review__instagram">@{saved.instagram}</span>}
        {reviewNotice && <span className="lib-review__notice" aria-hidden="true">{reviewNotice === "deleted" ? t.reviewDeleted : t.reviewSuccess}</span>}
      </button>
      <span className="sr-only" role="status">
        {reviewNotice && (reviewNotice === "deleted" ? t.reviewDeleted : t.reviewSuccess)}
      </span>

      <ReviewModal
        anchor={reviewAnchor}
        productId={product.id}
        review={saved}
        t={t}
        onClose={() => setReviewAnchor(null)}
        onChange={(review) => {
          setSaved(review);
          setReviewNotice(review ? "saved" : "deleted");
        }}
      />
    </article>
  );
}
