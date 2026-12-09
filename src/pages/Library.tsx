import { useCallback, useEffect, useState } from "react";
import { usePrefs } from "../lib/prefs";
import { fetchLibrary, type Product } from "../lib/account-data";
import { fetchActiveAnnouncements, type PublicAnnouncement } from "../lib/announcements";
import { Button } from "../components/Button";
import { ProductBoard } from "../components/ProductBoard";
import { richParts } from "../lib/rich-text";
import { Megaphone } from "../components/animate-ui/icons/hugeicons/megaphone";

type Status = "loading" | "ready" | "empty" | "error";

function announcementLine(text: string) {
  const parts: string[] = [];
  let names: string[] = [];
  const plain = richParts(text).map((part) => part.text).join("");
  for (const rawLine of plain.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const item = /^[-*]\s+(.+)$/.exec(line);
    if (item) {
      names.push(item[1]);
      continue;
    }
    if (names.length) {
      parts.push(`(${names.join(", ")}).`);
      names = [];
    }
    parts.push(line);
  }
  if (names.length) parts.push(`(${names.join(", ")}).`);
  return parts.join(" ");
}

export function Library() {
  const { c } = usePrefs();
  const t = c.dashboard.library;
  const [products, setProducts] = useState<Product[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [announcements, setAnnouncements] = useState<PublicAnnouncement[]>([]);

  const load = useCallback(() => {
    setStatus("loading");
    fetchLibrary()
      .then((list) => {
        setProducts(list);
        setStatus(list.length > 0 ? "ready" : "empty");
      })
      .catch(() => setStatus("error"));
    fetchActiveAnnouncements("library").then(setAnnouncements);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="dash__section">
      <div className="dash__head">
        <h1 className="dash__title">{t.title}</h1>
        <p className="sub dash__sub">{t.subtitle}</p>
      </div>

      {announcements.length > 0 && (
        <div className="lib-announce">
          {announcements.map((a) => (
            <article className="lib-announce__card" key={a.id}>
              <Megaphone size={20} aria-hidden="true" />
              <div className="lib-announce__content">
                <h2 className="lib-announce__title">{a.title}</h2>
                {a.body.trim() && <p className="lib-announce__body">{announcementLine(a.body)}</p>}
              </div>
            </article>
          ))}
        </div>
      )}

      {status === "loading" && (
        <div role="status">
          <span className="sr-only">{t.loading}</span>
          <div className="lib-product lib-product--loading" aria-hidden="true">
            <div className="lib-product__header">
              <div className="lib-product__identity">
                <div className="lib-product__image skel-block" />
                <div className="skel-line" />
              </div>
            </div>
            <div className="lib-product__tools">
              <section className="lib-install"><div className="skel-line" /></section>
              <section className="lib-activation"><div className="skel-line" /></section>
            </div>
            <div className="lib-review"><div className="skel-line" /></div>
          </div>
        </div>
      )}

      {status === "error" && (
        <div className="dash-state">
          <p>{t.error}</p>
          <Button variant="ghost" size="sm" onClick={load}>
            {t.retry}
          </Button>
        </div>
      )}

      {status === "empty" && (
        <div className="dash-state">
          <p className="dash-state__title">{t.empty.title}</p>
          <p className="sub">{t.empty.subtitle}</p>
          <Button href="/" arrow>
            {t.empty.cta}
          </Button>
        </div>
      )}

      {status === "ready" && (
        <div className="lib-list">
          {products.map((product) => (
            <ProductBoard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
