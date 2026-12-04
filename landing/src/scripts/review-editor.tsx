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

export async function prepareReviewEditor(expectedUserId: string) {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || session?.user.id !== expectedUserId) return "signed-out" as const;

  const userId = session.user.id;
  const [{ data: license, error: licenseError }, { data: purchase, error: purchaseError }] = await Promise.all([
    supabase.from("licenses").select("product_id, products!inner(slug)").eq("user_id", userId)
      .eq("status", "active").eq("products.slug", "hyro-visuals").limit(1).maybeSingle(),
    supabase.from("purchases").select("id, products!inner(slug)").eq("user_id", userId)
      .eq("status", "paid").eq("products.slug", "hyro-visuals").limit(1).maybeSingle(),
  ]);
  if (licenseError) throw licenseError;
  if (purchaseError) throw purchaseError;
  if (!license || !purchase) return "ineligible" as const;
  return { productId: license.product_id, review: await fetchReview(license.product_id) };
}

export function openReviewEditor(
  trigger: HTMLAnchorElement,
  { productId, review }: { productId: string; review: Review | null },
  onChange: (review: Review | null) => void,
) {
  if (!editor) {
    const host = document.createElement("div");
    host.className = "landing-review";
    document.body.append(host);
    editor = createRoot(host);
  }
  trigger.setAttribute("aria-expanded", "true");
  editor.render(<LandingEditor key={++openCount} trigger={trigger} productId={productId} initialReview={review} onChange={onChange} />);
}
