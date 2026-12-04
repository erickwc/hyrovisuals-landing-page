import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ReviewModal } from "../../../src/components/ReviewModal";
import { content, type Lang } from "../../../src/data/content";
import { fetchReview, type Review } from "../../../src/lib/account-data";
import { supabase } from "../../../src/lib/supabase";

const pageLang = (): Lang => document.documentElement.lang === "en" ? "en" : "es";

function LandingEditor({ trigger, productId, initialReview, onChange }: {
  trigger: HTMLAnchorElement;
  productId: string;
  initialReview: Review | null;
  onChange: (review: Review | null) => void;
}) {
  const [lang, setLang] = useState(pageLang);
  const [open, setOpen] = useState(true);
  const [review, setReview] = useState(initialReview);

  useEffect(() => {
    const updateLang = () => setLang(pageLang());
    document.addEventListener("lang:change", updateLang);
    return () => document.removeEventListener("lang:change", updateLang);
  }, []);

  const close = () => {
    setOpen(false);
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus({ preventScroll: true });
  };

  return <ReviewModal
    anchor={open ? trigger : null}
    productId={productId}
    review={review}
    t={content[lang].dashboard.product}
    onClose={close}
    onChange={(updated) => {
      setReview(updated);
      onChange(updated);
    }}
  />;
}

let editor: ReturnType<typeof createRoot> | undefined;
let openCount = 0;

export async function openReviewEditor(trigger: HTMLAnchorElement, onChange: (review: Review | null) => void) {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) return "signed-out";

  const userId = session.user.id;
  const { data: license, error: licenseError } = await supabase.from("licenses")
    .select("product_id, products!inner(slug)").eq("user_id", userId)
    .eq("status", "active").eq("products.slug", "hyro-visuals").limit(1).maybeSingle();
  if (licenseError) throw licenseError;
  if (!license) return "ineligible";

  const productId = license.product_id;
  const { data: purchase, error: purchaseError } = await supabase.from("purchases")
    .select("id").eq("user_id", userId).eq("product_id", productId).eq("status", "paid").limit(1).maybeSingle();
  if (purchaseError) throw purchaseError;
  if (!purchase) return "ineligible";

  const review = await fetchReview(productId);
  if (!editor) {
    const host = document.createElement("div");
    host.className = "landing-review";
    document.body.append(host);
    editor = createRoot(host);
  }
  trigger.setAttribute("aria-expanded", "true");
  editor.render(<LandingEditor key={++openCount} trigger={trigger} productId={productId} initialReview={review} onChange={onChange} />);
  return "opened";
}
