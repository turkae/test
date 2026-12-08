import { useState } from "react";
import { getUserDetail, grantPremium, isOnline, listEntitlements, listRecentUsers, revokePremium, searchUsers, sendNotification, setUserStatus, userInsight, type NoteType, type UserDetail, type UserRow } from "../adminService";
import { place, TR_TIME } from "./Live";
import { ActionStatus, ConfirmButton, Field, fmt, KV, Notice, Panel, Trust, useAction, useAdmin, useLoad } from "../ui";

const STATUS_TR: Record<string, string> = { active: "Aktif", frozen: "Dondurulmuş (kullanıcı)", suspended: "Askıda", banned: "Yasaklı", deleted: "Silinmiş" };

function UserActions({ detail, onChanged }: { detail: UserDetail; onChanged: () => void }) {
  const { deps, guard } = useAdmin();
  const a = useAction();
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("30");
  const [noteType, setNoteType] = useState<NoteType>("system");
  const [noteTitle, setNoteTitle] = useState(""); const [noteBody, setNoteBody] = useState("");
  const u = detail.user;
  const premiumActive = detail.entitlement?.active === true && (!detail.entitlement.expiresAt || detail.entitlement.expiresAt.getTime() > Date.now());
  const act = (fn: () => Promise<unknown>, msg: string) => async () => { if (await a.run(() => guard(fn), msg)) onChanged(); };
  return (
    <div data-testid="user-detail">
      <dl className="hud-dl">
        <KV k="Kullanıcı adı" v={u.username} trust="server" />
        <KV k="UID" v={<code className="hud-wrap">{u.uid}</code>} trust="server" />
        <KV k="Durum" v={<span data-testid="user-status">{STATUS_TR[u.status] ?? u.status}</span>} trust="server" />
        {u.statusReason ? <KV k="Durum gerekçesi" v={u.statusReason} /> : null}
        <KV k="Kayıt / son aktiflik" v={`${fmt(u.createdAt)} / ${fmt(u.lastActiveAt)}`} trust="server" />
        <KV k="Görünen ad" v={detail.displayName} /><KV k="Tema" v={detail.themeId} />
        <KV k="Premium" v={premiumActive ? `Aktif (${detail.entitlement?.source}${detail.entitlement?.expiresAt ? `, bitiş ${fmt(detail.entitlement.expiresAt)}` : ", süresiz"})` : "Yok"} trust="server" />
      </dl>
      <Notice>E-posta adresi bu panelde yoktur (Firebase Auth'ta durur; Firestore'a yazılmaz) — bu yüzden yönetici şifre sıfırlayamaz/hesabı Auth'tan silemez: kullanıcı "Şifremi unuttum" akışını kullanır, yönetici hesabı askıya alır/yasaklar. Kullanıcının kendi "dondurma"sı yalnızca kendisi tarafından geri alınır.</Notice>
      <UserInsight uid={u.uid} />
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
      <h3>Uygulama içi bildirim</h3>
      <div className="hud-form">
        <Field label="Tür"><select aria-label="Bildirim türü" value={noteType} onChange={(e) => setNoteType(e.target.value as NoteType)}><option value="system">Sistem</option><option value="moderation">Moderasyon</option><option value="premium">Premium</option></select></Field>
        <Field label="Başlık (en çok 80)"><input aria-label="Bildirim başlığı" value={noteTitle} maxLength={80} onChange={(e) => setNoteTitle(e.target.value)} /></Field>
        <Field label="Metin (en çok 300)"><textarea aria-label="Bildirim metni" rows={3} value={noteBody} maxLength={300} onChange={(e) => setNoteBody(e.target.value)} /></Field>
        <ConfirmButton label="Bildirim gönder" confirmLabel="Onayla: gönder" disabled={a.busy || !noteTitle.trim() || !noteBody.trim()} testId="send-note"
          onConfirm={async () => { if (await a.run(() => guard(() => sendNotification(deps, u.uid, noteType, noteTitle, noteBody)), "Bildirim gönderildi.")) { setNoteTitle(""); setNoteBody(""); } }} />
        <p className="hud-muted">Yalnızca uygulama içindir (Android "Bildirimler"); kullanıcının "sistem bildirimleri" tercihi kapalıysa okunmaz. Anlık/arka plan bildirimi gönderilmez.</p>
      </div>
    </div>
  );
}

const EVENT_TR: Record<string, string> = { page_view: "Sayfa açtı", profile_view: "Profile baktı", message_typed: "Mesaj yazdı", message_sent: "Mesaj gönderdi", register: "Kayıt oldu", login: "Giriş yaptı", logout: "Çıkış yaptı", link_copy: "Bağlantıyı kopyaladı", share: "Paylaştı" };

/** Üye içgörüsü: son IP/cihaz, alınan/gönderilen sayısı, attığı mesajlar, tüm adımların zaman çizelgesi (istemci beyanı). */
function UserInsight({ uid }: { uid: string }) {
  const { deps } = useAdmin();
  const d = useLoad(() => userInsight(deps, uid), [deps, uid]);
  const x = d.data;
  return (
    <div data-testid="user-sessions">
      <h3>Telemetri ve hareketler <Trust kind="client" /></h3>
      {d.error ? <Notice kind="error">{d.error}</Notice> : null}
      {x ? (
        <>
          <div className="hud-grid">
            <div className="hud-stat"><span>Aldığı mesaj</span><strong>{x.received ?? "?"}</strong></div>
            <div className="hud-stat"><span>Attığı mesaj (iddia)</span><strong>{x.sent ?? "?"}</strong></div>
            <div className="hud-stat"><span>Durum</span><strong>{x.lastSession && isOnline(x.lastSession.lastSeen) ? "AKTİF" : "PASİF"}</strong></div>
          </div>
          {x.lastSession ? <p>Son giriş: <code>{x.lastSession.ip}</code> · {place(x.lastSession)} · {x.lastSession.deviceType} / {x.lastSession.os} · {x.lastSession.browser} · {TR_TIME(x.lastSession.lastSeen)}</p> : <p className="hud-muted">Oturum kaydı yok.</p>}
          <h3>Oturumlar</h3>
          <ul className="hud-list">{x.sessions.map((s) => <li key={s.id}>{TR_TIME(s.firstSeen)} → {TR_TIME(s.lastSeen)} · <code>{s.ip}</code> · {place(s)} · {s.deviceType}/{s.browser} · {s.actions} işlem</li>)}</ul>
          <h3>Attığı mesajlar ({x.sentMessages.length})</h3>
          <ul className="hud-list">{x.sentMessages.map((m) => <li key={m.id}>{TR_TIME(m.at)} · → @{m.recipientName || "?"} · <code>{m.ip}</code><blockquote className="hud-quote">{m.body}</blockquote></li>)}</ul>
          <h3>Tüm adımlar ({x.timeline.length})</h3>
          <ol className="tl-list">{x.timeline.map((e) => <li key={e.id}><time>{TR_TIME(e.ts)}</time> <b>{EVENT_TR[e.type] ?? e.type}</b> <span className="hud-muted">{e.path}</span>{e.target ? <span className="hud-badge">{e.target}</span> : null}</li>)}</ol>
        </>
      ) : d.loading ? <p className="hud-muted">Yükleniyor…</p> : null}
    </div>
  );
}

export function UsersPage() {
  const { deps } = useAdmin();
  const [term, setTerm] = useState("");
  const recent = useLoad(() => listRecentUsers(deps), [deps]);
  const [rows, setRows] = useState<UserRow[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const a = useAction();
  const detail = useLoad(() => (selected ? getUserDetail(deps, selected) : Promise.resolve(null)), [deps, selected]);
  const search = async () => { setSelected(null); await a.run(async () => setRows(await searchUsers(deps, term)), "Arama tamamlandı."); };
  const refreshRows = async () => { try { setRows(await searchUsers(deps, term)); } catch { /* liste yenilenemezse seçili kayıt yine de güncel kalır */ } };
  return (
    <Panel title="Kullanıcılar" testId="users">
      <form className="hud-row" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <Field label="Kullanıcı adı öneki veya UID"><input value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Kullanıcı ara" /></Field>
        <button className="hud-btn" type="submit" disabled={a.busy || !term.trim()}>Ara</button>
      </form>
      {a.error ? <Notice kind="error">{a.error}</Notice> : null}
      {rows && rows.length === 0 ? <p className="hud-muted">Sonuç yok</p> : null}
      <ul className="hud-list" data-testid="user-results">
        {(rows ?? []).map((u) => (
          <li key={u.uid}><button className="hud-link" onClick={() => setSelected(u.uid)}>@{u.username}</button> <span className="hud-badge">{STATUS_TR[u.status] ?? u.status}</span></li>
        ))}
      </ul>
      {rows === null ? (
        <div className="hud-table-wrap"><table className="hud-table" data-testid="user-table">
          <thead><tr><th>Kullanıcı</th><th>UID</th><th>Durum</th><th>Kayıt (UTC+3)</th><th>Son aktiflik (UTC+3)</th><th>İncele</th></tr></thead>
          <tbody>{(recent.data ?? []).map((u) => (
            <tr key={u.uid} className={selected === u.uid ? "on" : ""}><td>@{u.username}</td><td><code>{u.uid.slice(0, 10)}…</code></td><td><span className={`hud-badge ${u.status === "active" ? "ok" : "danger"}`}>{STATUS_TR[u.status] ?? u.status}</span></td><td>{TR_TIME(u.createdAt)}</td><td>{TR_TIME(u.lastActiveAt)}</td>
              <td><button type="button" className="hud-link" aria-label={`@${u.username} incele`} onClick={() => setSelected(u.uid)}>👁 detay</button></td></tr>
          ))}</tbody>
        </table>{recent.loading ? <p className="hud-muted">Yükleniyor…</p> : null}{recent.error ? <Notice kind="error">{recent.error}</Notice> : null}</div>
      ) : <button type="button" className="hud-btn ghost" onClick={() => setRows(null)}>Tüm kullanıcıları göster</button>}
      {detail.error ? <Notice kind="error">{detail.error}</Notice> : null}
      {detail.data ? <UserActions detail={detail.data} onChanged={() => { detail.reload(); void refreshRows(); }} /> : null}
    </Panel>
  );
}

export function PremiumPage() {
  const { deps, guard } = useAdmin();
  const { data, error, loading, reload } = useLoad(() => listEntitlements(deps), [deps]);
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
