import { useEffect, useId, useState } from "react";
import type { Content } from "../data/content";
import { cleanInstagram, deleteReview, saveReview, type Review } from "../lib/account-data";
import { Button } from "./Button";
import { MiniModal } from "./MiniModal";
import { AnimateIcon } from "./animate-ui/icons/icon";
import { Delete02 } from "./animate-ui/icons/hugeicons/delete-02";
import { Star } from "./animate-ui/icons/hugeicons/star";
import "../styles/review-modal.css";

type ReviewStatus = "idle" | "submitting" | "error" | "confirmDelete" | "deleting" | "deleteError";

export function ReviewModal({ anchor, productId, review, t, onClose, onChange }: {
  anchor: HTMLElement | null;
  productId: string;
  review: Review | null;
  t: Content["dashboard"]["product"];
  onClose: () => void;
  onChange: (review: Review | null) => void;
}) {
  const errorId = useId();
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState(review?.comment ?? "");
  const [instagram, setInstagram] = useState(review?.instagram ?? "");
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>("idle");

  useEffect(() => {
    if (!anchor) return;
    setRating(review?.rating ?? 0);
    setHoverRating(0);
    setComment(review?.comment ?? "");
    setInstagram(review?.instagram ?? "");
    setReviewStatus("idle");
  }, [anchor, review]);

  const igInvalid = instagram.trim() !== "" && !cleanInstagram(instagram);
  const shownRating = hoverRating || rating;
  const busy = reviewStatus === "submitting" || reviewStatus === "deleting";
  const confirming = reviewStatus === "confirmDelete" || reviewStatus === "deleting";

  const onSubmitReview = async () => {
    if (!rating || igInvalid) return;
    setReviewStatus("submitting");
    try {
      const updated = await saveReview(productId, rating, comment, instagram);
      setReviewStatus("idle");
      onChange(updated);
      onClose();
    } catch {
      setReviewStatus("error");
    }
  };

  const onDeleteReview = async () => {
    setReviewStatus("deleting");
    try {
      await deleteReview(productId);
      setReviewStatus("idle");
      onChange(null);
      onClose();
    } catch {
      setReviewStatus("deleteError");
    }
  };

  return (
      <MiniModal
        open={Boolean(anchor)}
        anchor={anchor}
        placement="top"
        className="lib-review-modal"
        onClose={onClose}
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
              {Boolean(review) && (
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
                aria-describedby={igInvalid ? errorId : undefined}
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
            {igInvalid && <span className="review-form__ig-hint" id={errorId}>{t.instagramInvalid}</span>}
          </div>

          {(reviewStatus === "error" || reviewStatus === "deleteError") && (
            <p className="auth__msg" data-tone="error">
              {reviewStatus === "error" ? t.reviewError : t.deleteError}
            </p>
          )}
        </div>
      </MiniModal>
  );
}
