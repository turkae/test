import { useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../Icon";
import { getUserDetail, grantPremium, isOnline, listEntitlements, revokePremium, searchUsers, sendNotification, setUserStatus, subscribeRecentUsers, userInsight, type NoteType, type UserDetail, type UserRow } from "../adminService";
import { place, TR_TIME } from "./Live";
import { ActionStatus, ConfirmButton, Field, fmt, KV, Notice, Panel, Trust, useAction, useAdmin, useLoad, useStream } from "../ui";

const STATUS_TR: Record<string, string> = { active: "Aktif", frozen: "Dondurulmuş (kullanıcı)", suspended: "Askıda", banned: "Yasaklı", deleted: "Silinmiş" };

function UserActions({ detail, onChanged }: { detail: UserDetail; onChanged: () => void }) {
  const { deps, guard } = useAdmin();
  const a = useAction();
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("30");
  const [noteType, setNoteType] = useState<NoteType>("system");
  const [noteTitle, setNoteTitle] = useState("SHADOW YÖNETİM"); const [noteBody, setNoteBody] = useState("");
  const u = detail.user;
  const act = (fn: () => Promise<unknown>, msg: string) => async () => { if (await a.run(() => guard(fn), msg)) onChanged(); };
  return (
    <div className="u-sec" data-testid="user-actions">
      <ActionStatus a={a} />
      <h3>Hesap durumu</h3>
      <Field label="Gerekçe (en çok 300 karakter)"><input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} aria-label="Gerekçe" /></Field>
      <div className="hud-row">
        {u.status !== "suspended" ? <ConfirmButton label="Askıya al" danger disabled={a.busy} testId="suspend" onConfirm={act(() => setUserStatus(deps, u.uid, "suspended", reason), "Hesap askıya alındı.")} /> : null}
        {u.status !== "banned" ? <ConfirmButton label="Yasakla" danger disabled={a.busy} testId="ban" onConfirm={act(() => setUserStatus(deps, u.uid, "banned", reason), "Hesap yasaklandı.")} /> : null}
        {u.status !== "active" ? <ConfirmButton label="Askıyı kaldır / aktifleştir" disabled={a.busy} testId="reactivate" onConfirm={act(() => setUserStatus(deps, u.uid, "active", ""), "Hesap aktifleştirildi.")} /> : null}
      </div>
      <h3>Premium yetkisi</h3>
      <div className="hud-row">
        <Field label="Süre (gün; boş = süresiz)"><input value={days} inputMode="numeric" onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} aria-label="Premium süresi (gün)" /></Field>
        <ConfirmButton label="Premium ver" confirmLabel="Onayla: ver" disabled={a.busy} testId="grant" onConfirm={act(() => grantPremium(deps, u.uid, days === "" ? null : Number(days)), "Premium verildi.")} />
        {detail.entitlement?.active ? <ConfirmButton label="Premium kaldır" danger disabled={a.busy} testId="revoke" onConfirm={act(() => revokePremium(deps, u.uid), "Premium kaldırıldı.")} /> : null}
      </div>
      <h3>Yönetim mesajı (SHADOW YÖNETİM)</h3>
      <div className="hud-form">
        <Field label="Tür"><select aria-label="Bildirim türü" value={noteType} onChange={(e) => setNoteType(e.target.value as NoteType)}><option value="system">Sistem</option><option value="moderation">Moderasyon</option><option value="premium">Premium</option></select></Field>
        <Field label="Başlık (en çok 80)"><input aria-label="Bildirim başlığı" value={noteTitle} maxLength={80} onChange={(e) => setNoteTitle(e.target.value)} /></Field>
        <Field label="Metin (en çok 300)"><textarea aria-label="Bildirim metni" rows={3} value={noteBody} maxLength={300} onChange={(e) => setNoteBody(e.target.value)} /></Field>
        <ConfirmButton label="Bildirim gönder" confirmLabel="Onayla: gönder" disabled={a.busy || !noteTitle.trim() || !noteBody.trim()} testId="send-note"
          onConfirm={async () => { if (await a.run(() => guard(() => sendNotification(deps, u.uid, noteType, noteTitle, noteBody)), "Bildirim gönderildi.")) { setNoteTitle("SHADOW YÖNETİM"); setNoteBody(""); } }} />
        <p className="hud-muted">Kullanıcının gelen kutusunun en üstünde "SHADOW YÖNETİM" rozetiyle görünür ve okunmamış sayacına eklenir.</p>
      </div>
    </div>
  );
}

const EVENT_TR: Record<string, string> = { page_view: "Sayfa açtı", profile_view: "Profile baktı", message_typed: "Mesaj yazdı", message_sent: "Mesaj gönderdi", register: "Kayıt oldu", login: "Giriş yaptı", logout: "Çıkış yaptı", link_copy: "Bağlantıyı kopyaladı", share: "Paylaştı" };

const hueOf = (name: string) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function UAvatar({ name, online, big }: { name: string; online?: boolean; big?: boolean }) {
  const h = hueOf(name);
  return <span className={`u-av${big ? " big" : ""}`} style={{ ["--h1" as string]: `hsl(${h} 80% 58%)`, ["--h2" as string]: `hsl(${(h + 50) % 360} 75% 52%)` }} aria-hidden="true">{(name[0] ?? "?").toUpperCase()}{online !== undefined ? <i className={`dot${online ? " on" : ""}`} /> : null}</span>;
}

/** Kullanıcı ayrıntı çekmecesi: tek bakışta özet kartları + Özet / Mesajlar / Hareketler / İşlemler sekmeleri. */
function UserSheet({ uid, onClose, onChanged }: { uid: string; onClose: () => void; onChanged: () => void }) {
  const { deps } = useAdmin();
  const detail = useLoad(() => getUserDetail(deps, uid), [deps, uid]);
  const insight = useLoad(() => userInsight(deps, uid), [deps, uid]);
  const [tab, setTab] = useState<"sum" | "msg" | "log" | "act">("sum");
  const d = detail.data; const x = insight.data;
  const online = !!x?.lastSession && isOnline(x.lastSession.lastSeen);
  const premiumActive = d?.entitlement?.active === true && (!d.entitlement.expiresAt || d.entitlement.expiresAt.getTime() > Date.now());
  const tabs: Array<[typeof tab, string]> = [["sum", "Özet"], ["msg", `Mesajlar${x ? ` (${x.sentMessages.length})` : ""}`], ["log", `Hareketler${x ? ` (${x.timeline.length})` : ""}`], ["act", "İşlemler"]];
  // Sayfa geçiş animasyonu (transform) sabit konumlu öğeleri kırpar → çekmece kabuğa taşınır.
  return createPortal(
    <div className="u-drawer" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="u-sheet" role="dialog" aria-modal="true" aria-label="Kullanıcı ayrıntısı" data-testid="user-sheet">
        {detail.error ? <Notice kind="error">{detail.error}</Notice> : null}
        {!d ? <p className="hud-muted">Yükleniyor…</p> : (
          <>
            <div className="u-head">
              <UAvatar name={d.user.username} online={online} big />
              <div><h2>@{d.user.username}</h2>
                <span className={`hud-badge ${d.user.status === "active" ? "ok" : "danger"}`} data-testid="user-status">{STATUS_TR[d.user.status] ?? d.user.status}</span>{" "}
                {premiumActive ? <span className="hud-badge warn">Premium</span> : null} {online ? <span className="hud-badge ok">● Şu an aktif</span> : null}</div>
              <button type="button" className="hud-btn ghost u-close" aria-label="Kapat" onClick={onClose}><Icon name="close" size={16} /></button>
            </div>
            <div className="u-stats">
              <div className="hud-stat"><span>Aldığı mesaj</span><strong>{x?.received ?? "—"}</strong></div>
              <div className="hud-stat"><span>Attığı mesaj</span><strong>{x?.sent ?? "—"}</strong></div>
              <div className="hud-stat"><span>Kayıt</span><strong style={{ fontSize: "1rem" }}>{fmt(d.user.createdAt)}</strong></div>
              <div className="hud-stat"><span>Son aktiflik</span><strong style={{ fontSize: "1rem" }}>{fmt(d.user.lastActiveAt)}</strong></div>
            </div>
            <div className="u-tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
            {tab === "sum" ? (
              <div className="u-sec" data-testid="user-detail">
                <dl className="hud-dl">
                  <KV k="Görünen ad" v={d.displayName || "—"} /><KV k="Biyografi" v={d.bio || "—"} /><KV k="Tema" v={d.themeId} />
                  <KV k="Premium" v={premiumActive ? `Aktif (${d.entitlement?.source}${d.entitlement?.expiresAt ? `, bitiş ${fmt(d.entitlement.expiresAt)}` : ", süresiz"})` : "Yok"} trust="server" />
                  {d.user.statusReason ? <KV k="Durum gerekçesi" v={d.user.statusReason} /> : null}
                  <KV k="UID" v={<code className="hud-wrap">{d.user.uid}</code>} />
                </dl>
                <h3>Son giriş {" "}<Trust kind="client" /></h3>
                {x?.lastSession ? <p>IP <code>{x.lastSession.ip}</code> · {place(x.lastSession)} · {x.lastSession.deviceType} / {x.lastSession.os} · {x.lastSession.browser} · {TR_TIME(x.lastSession.lastSeen)}</p> : <p className="hud-muted">Oturum kaydı yok.</p>}
                {x && x.sessions.length > 1 ? <details><summary>Tüm oturumlar ({x.sessions.length})</summary><ul className="hud-list">{x.sessions.map((s) => <li key={s.id}>{TR_TIME(s.firstSeen)} → {TR_TIME(s.lastSeen)} · <code>{s.ip}</code> · {place(s)} · {s.deviceType}/{s.browser} · {s.actions} işlem</li>)}</ul></details> : null}
                <Notice>E-posta adresi bu panelde gösterilmez (yalnızca Firebase Auth'ta durur). Şifre sıfırlamayı kullanıcı kendisi yapar; siz hesabı askıya alır veya yasaklarsınız.</Notice>
              </div>
            ) : null}
            {tab === "msg" ? (
              <div className="u-sec" data-testid="user-sessions">
                {insight.error ? <Notice kind="error">{insight.error}</Notice> : null}
                {x && x.sentMessages.length === 0 ? <p className="hud-muted">Attığı mesaj yok.</p> : null}
                <ul className="hud-list">{(x?.sentMessages ?? []).map((m) => <li key={m.id}><span className="hud-muted">{TR_TIME(m.at)} · → @{m.recipientName || "?"} · <code>{m.ip}</code></span><blockquote className="hud-quote">{m.body}</blockquote></li>)}</ul>
              </div>
            ) : null}
            {tab === "log" ? (
              <div className="u-sec">
                {x && x.timeline.length === 0 ? <p className="hud-muted">Hareket kaydı yok.</p> : null}
                <ol className="tl-list">{(x?.timeline ?? []).map((e) => <li key={e.id}><time>{TR_TIME(e.ts)}</time> <b>{EVENT_TR[e.type] ?? e.type}</b> <span className="hud-muted">{e.path}</span>{e.target ? <span className="hud-badge">{e.target}</span> : null}</li>)}</ol>
              </div>
            ) : null}
            {tab === "act" ? <UserActions detail={d} onChanged={() => { detail.reload(); onChanged(); }} /> : null}
          </>
        )}
      </aside>
    </div>,
    document.querySelector(".adm-shell") ?? document.body,
  );
}

const FILTERS: Array<[string, string]> = [["all", "Hepsi"], ["active", "Aktif"], ["suspended", "Askıda"], ["banned", "Yasaklı"]];

export function UsersPage() {
  const { deps } = useAdmin();
  const [term, setTerm] = useState("");
  const recent = useStream<UserRow[]>((on, err) => subscribeRecentUsers(deps, on, err), [deps]);
  const [rows, setRows] = useState<UserRow[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const a = useAction();
  const search = async () => { await a.run(async () => setRows(await searchUsers(deps, term)), "Arama tamamlandı."); };
  const refreshRows = async () => { try { if (rows) setRows(await searchUsers(deps, term)); recent.reload(); } catch { /* liste yenilenemezse seçili kayıt yine de güncel kalır */ } };
  const list = (rows ?? recent.data ?? []).filter((u) => filter === "all" || u.status === filter);
  return (
    <Panel title="Kullanıcılar" testId="users">
      <form className="u-toolbar" onSubmit={(e) => { e.preventDefault(); if (term.trim()) void search(); else setRows(null); }}>
        <input value={term} onChange={(e) => { setTerm(e.target.value); if (!e.target.value) setRows(null); }} aria-label="Kullanıcı ara" placeholder="Kullanıcı adı veya UID ara…" />
        <button className="hud-btn" type="submit" disabled={a.busy || !term.trim()}>Ara</button>
        {rows ? <button type="button" className="hud-btn ghost" onClick={() => { setRows(null); setTerm(""); }}>Temizle</button> : null}
      </form>
      <div className="hud-chips" role="group" aria-label="Duruma göre">{FILTERS.map(([k, l]) => <button key={k} type="button" className={`hud-chip${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}</div>
      {a.error ? <Notice kind="error">{a.error}</Notice> : null}
      {recent.error ? <Notice kind="error">{recent.error}</Notice> : null}
      {recent.loading && !rows ? <p className="hud-muted">Yükleniyor…</p> : null}
      {!recent.loading && list.length === 0 ? <p className="hud-muted">Kullanıcı bulunamadı.</p> : null}
      <div className="u-grid" data-testid="user-results">
        {list.map((u) => (
          <button key={u.uid} type="button" className="u-card" aria-label={`@${u.username} incele`} onClick={() => setSelected(u.uid)}>
            <UAvatar name={u.username} />
            <span className="u-main"><b>@{u.username}</b><small>Son aktiflik: {TR_TIME(u.lastActiveAt)}</small></span>
            <span className={`hud-badge ${u.status === "active" ? "ok" : "danger"}`}>{STATUS_TR[u.status] ?? u.status}</span>
          </button>
        ))}
      </div>
      {selected ? <UserSheet uid={selected} onClose={() => setSelected(null)} onChanged={() => void refreshRows()} /> : null}
    </Panel>
  );
}

export function PremiumPage() {
  const { deps, guard } = useAdmin();
  const { data, error, loading, reload } = useLoad(() => listEntitlements(deps), [deps], { every: 30000 });
  const a = useAction();
  const [uid, setUid] = useState(""); const [days, setDays] = useState("30");
  return (
    <Panel title="Premium Yönetimi" testId="premium-admin">
      <Notice>Premium yalnızca yöneticiden gelir (kullanıcı kendini yükseltemez; ödeme/Play Billing bu aşamada YOKTUR). Her değişiklik yeniden kimlik doğrulama + audit ister.</Notice>
      <ActionStatus a={a} />
      <div className="hud-row">
        <Field label="Kullanıcı UID"><input value={uid} onChange={(e) => setUid(e.target.value.trim())} aria-label="Premium UID" /></Field>
        <Field label="Süre (gün; boş = süresiz)"><input value={days} inputMode="numeric" onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} aria-label="Süre" /></Field>
        <ConfirmButton label="Premium ver" confirmLabel="Onayla" disabled={a.busy || !uid} onConfirm={async () => { if (await a.run(() => guard(() => grantPremium(deps, uid, days === "" ? null : Number(days))), "Premium verildi.")) reload(); }} />
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}{loading ? <p className="hud-muted">Yükleniyor…</p> : null}
      <ul className="hud-list" data-testid="entitlements">
        {(data ?? []).map((e) => (
          <li key={e.uid}>
            <b>@{e.username ?? "?"}</b> <span className={`hud-badge ${e.active ? "ok" : ""}`}>{e.active ? "aktif" : "pasif"}</span> <Trust kind="server" />
            <div className="hud-muted hud-wrap">{e.uid} · {e.source} · {e.expiresAt ? `bitiş ${fmt(e.expiresAt)}` : "süresiz"}</div>
            {e.active ? <ConfirmButton label="Kaldır" danger disabled={a.busy} onConfirm={async () => { if (await a.run(() => guard(() => revokePremium(deps, e.uid)), "Premium kaldırıldı.")) reload(); }} /> : null}
          </li>
        ))}
        {!loading && (data ?? []).length === 0 ? <li className="hud-muted">Premium kaydı yok</li> : null}
      </ul>
    </Panel>
  );
}
