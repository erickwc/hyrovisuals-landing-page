import { useCallback, useEffect, useState } from "react";
import { usePrefs } from "../lib/prefs";
import { fetchLibrary, type Product } from "../lib/account-data";
import { fetchActiveAnnouncements, type PublicAnnouncement } from "../lib/announcements";
import { Button } from "../components/Button";
import { ProductBoard } from "../components/ProductBoard";
import { RichText } from "../components/RichText";
import { Megaphone } from "../components/animate-ui/icons/hugeicons/megaphone";

type Status = "loading" | "ready" | "empty" | "error";

function AnnouncementBody({ text }: { text: string }) {
  const sections: { lines: string[]; items: string[] }[] = [];
  let section: (typeof sections)[number] = { lines: [], items: [] };
  for (const rawLine of text.trim().split(/\r?\n/)) {
    const line = rawLine.trim();
    const item = /^[-*]\s+(.+)$/.exec(line);
    if (item) {
      section.items.push(item[1]);
    } else if (line) {
      if (section.items.length) {
        sections.push(section);
        section = { lines: [], items: [] };
      }
      section.lines.push(line);
    } else if (section.lines.length && !section.items.length) {
      section.lines.push("");
    }
  }
  sections.push(section);

  return (
    <div className="lib-announce__body">
      {sections.map(({ lines, items }, index) => (
        <div className="lib-announce__group" key={index}>
          {lines.length > 0 && (
            <p className={items.length ? "lib-announce__group-label" : undefined}>
              <RichText text={lines.join("\n").trim()} />
            </p>
          )}
          {items.length > 0 && (
            <ul role="list">{items.map((item, itemIndex) => <li key={itemIndex}><RichText text={item} /></li>)}</ul>
          )}
        </div>
      ))}
    </div>
  );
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
                {a.body.trim() && <AnnouncementBody text={a.body} />}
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
