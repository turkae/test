import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { t } from "../shared/i18n";
import { ADMIN_MODULES } from "./modules";
import { Icon } from "./Icon";

/** Türkçe/ASCII farkını yok sayan arama katlaması (ı→i, ş→s …): "ip" yazan "IP" bulur. */
export const fold = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").toLowerCase();

interface Item { id: string; icon: string; title: string; desc: string; run: () => void }

/** KOMUT PALETİ (Ctrl+K veya "/"): her modüle ve işleme yazarak atla; ↑/↓ seç, Enter çalıştır, Esc kapat. */
export function CommandPalette({ open, onClose, onLogout }: { open: boolean; onClose: () => void; onLogout: () => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState(""); const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const items: Item[] = useMemo(() => [
    ...ADMIN_MODULES.map((m) => ({ id: m.path, icon: m.icon, title: t(m.label), desc: m.desc, run: () => nav(`/${m.path}`) })),
    { id: "logout", icon: "logout", title: "Çıkış yap", desc: "Yönetici oturumunu kapat.", run: onLogout },
  ], [nav, onLogout]);
  const shown = useMemo(() => {
    const k = fold(q.trim());
    return k ? items.filter((x) => fold(x.title + " " + x.desc + " " + x.id).includes(k)) : items;
  }, [items, q]);
  useEffect(() => { if (open) { setQ(""); setI(0); window.setTimeout(() => input.current?.focus(), 0); } }, [open]);
  useEffect(() => setI(0), [q]);
  if (!open) return null;
  const go = (x: Item | undefined) => { if (!x) return; onClose(); x.run(); };
  return (
    <div className="pal-scrim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pal" role="dialog" aria-modal="true" aria-label="Komut paleti">
        <input ref={input} className="pal-in" placeholder="Nereye gitmek istiyorsun? (ör. mesaj, ip, premium)" aria-label="Komut ara" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") { e.preventDefault(); setI((n) => Math.min(shown.length - 1, n + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setI((n) => Math.max(0, n - 1)); }
            else if (e.key === "Enter") { e.preventDefault(); go(shown[i]); }
          }} />
        <ul className="pal-list" role="listbox">
          {shown.map((x, n) => (
            <li key={x.id} role="option" aria-selected={n === i}>
              <button type="button" className={`pal-item${n === i ? " on" : ""}`} onMouseEnter={() => setI(n)} onClick={() => go(x)}>
                <span className="pal-ic"><Icon name={x.icon} size={20} /></span><span><b>{x.title}</b><small>{x.desc}</small></span>
              </button>
            </li>
          ))}
          {shown.length === 0 ? <li className="hud-muted pal-empty">Sonuç yok.</li> : null}
        </ul>
        <div className="pal-foot">Yukarı/aşağı seç · Enter aç · Esc kapat</div>
      </div>
    </div>
  );
}
