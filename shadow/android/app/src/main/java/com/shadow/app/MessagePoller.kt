package com.shadow.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant

/**
 * Arka plan mesaj denetimi (sunucu push'u yok: Firebase Spark planı). Web arayüzü oturum bilgisini bir kez verir;
 * burada yenileme belirteci ile kısa ömürlü kimlik jetonu alınır ve Firestore REST ile YALNIZCA son denetimden sonra gelen kayıtlar sorgulanır
 * (boş sorgu ~1 okuma). Kurallar aynıdır: kullanıcı yalnızca kendi mesajlarını, Süper Admin ayrıca tüm mesaj/şikâyet/kullanıcı kayıtlarını okur.
 * Yenileme belirteci yalnızca uygulamaya özel (private) depoda durur.
 */
object MessagePoller {
    private const val PREFS = "shadow_notify"
    class AuthRevoked : Exception()

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Volatile private var idToken: String? = null
    @Volatile private var idTokenAt = 0L

    fun save(ctx: Context, uid: String, apiKey: String, projectId: String, refresh: String) {
        val p = prefs(ctx)
        val same = p.getString("uid", null) == uid
        val e = p.edit().putString("uid", uid).putString("key", apiKey).putString("pid", projectId).putString("refresh", refresh)
        if (!same || !p.contains("last")) { val now = System.currentTimeMillis(); e.putLong("last", now).putLong("lastAdm", now).putLong("lastRep", now).putLong("lastUsr", now).remove("admin") }
        e.apply(); idToken = null
    }
    fun clear(ctx: Context) { prefs(ctx).edit().clear().apply(); idToken = null }
    fun enabled(ctx: Context) = prefs(ctx).contains("uid")

    private fun http(method: String, url: String, body: String?, contentType: String?, bearer: String?): Pair<Int, String> {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = method; c.connectTimeout = 15_000; c.readTimeout = 20_000
            if (contentType != null) c.setRequestProperty("Content-Type", contentType)
            if (bearer != null) c.setRequestProperty("Authorization", "Bearer $bearer")
            if (body != null) { c.doOutput = true; c.outputStream.use { it.write(body.toByteArray()) } }
            val code = c.responseCode
            val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            return code to text
        } finally { c.disconnect() }
    }
    private fun post(url: String, body: String, contentType: String, bearer: String? = null): String {
        val (code, text) = http("POST", url, body, contentType, bearer)
        if (code == 400 || code == 401 || code == 403) throw AuthRevoked()
        if (code !in 200..299) throw java.io.IOException("HTTP $code")
        return text
    }

    private fun token(p: android.content.SharedPreferences): String {
        val cached = idToken
        if (cached != null && System.currentTimeMillis() - idTokenAt < 45 * 60_000) return cached
        val tok = JSONObject(post(
            "https://securetoken.googleapis.com/v1/token?key=" + URLEncoder.encode(p.getString("key", "")!!, "UTF-8"),
            "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(p.getString("refresh", "")!!, "UTF-8"),
            "application/x-www-form-urlencoded"))
        tok.optString("refresh_token").takeIf { it.isNotEmpty() }?.let { p.edit().putString("refresh", it).apply() }
        idToken = tok.getString("id_token"); idTokenAt = System.currentTimeMillis()
        return idToken!!
    }

    private fun iso(ms: Long) = Instant.ofEpochMilli(ms).toString()
    private fun parseMs(f: JSONObject, name: String): Long? {
        val at = f.optJSONObject(name)?.optString("timestampValue")?.takeIf { it.isNotEmpty() } ?: return null
        return try { Instant.parse(at).toEpochMilli() } catch (_: Exception) { null }
    }
    private fun s(f: JSONObject, name: String) = f.optJSONObject(name)?.optString("stringValue") ?: ""

    /** `collection` içinde `createdAt > since` olan belgeler (yeni → eski, en çok 20). `uid` verilirse recipientUid eşitliği de uygulanır. */
    private fun fresh(pid: String, tok: String, collection: String, since: Long, recipientUid: String?): List<JSONObject> {
        val after = JSONObject().put("fieldFilter", JSONObject().put("field", JSONObject().put("fieldPath", "createdAt")).put("op", "GREATER_THAN")
            .put("value", JSONObject().put("timestampValue", iso(since))))
        val where = if (recipientUid == null) after else JSONObject().put("compositeFilter", JSONObject().put("op", "AND").put("filters", JSONArray()
            .put(JSONObject().put("fieldFilter", JSONObject().put("field", JSONObject().put("fieldPath", "recipientUid")).put("op", "EQUAL").put("value", JSONObject().put("stringValue", recipientUid))))
            .put(after)))
        val q = JSONObject().put("structuredQuery", JSONObject()
            .put("from", JSONArray().put(JSONObject().put("collectionId", collection)))
            .put("where", where)
            .put("orderBy", JSONArray().put(JSONObject().put("field", JSONObject().put("fieldPath", "createdAt")).put("direction", "DESCENDING")))
            .put("limit", 20))
        val res = JSONArray(post("https://firestore.googleapis.com/v1/projects/$pid/databases/(default)/documents:runQuery", q.toString(), "application/json", tok))
        val out = ArrayList<JSONObject>()
        for (i in 0 until res.length()) res.getJSONObject(i).optJSONObject("document")?.optJSONObject("fields")?.let { out.add(it) }
        return out
    }

    /** Süper Admin mi? `admin_allowlist/{uid}` belgesini yalnızca sahibi okuyabilir (404 = admin değil). Sonuç önbelleğe alınır. */
    private fun isAdmin(p: android.content.SharedPreferences, pid: String, uid: String, tok: String): Boolean {
        val cached = p.getString("admin", null)
        if (cached != null) return cached == "1"
        val (code, _) = http("GET", "https://firestore.googleapis.com/v1/projects/$pid/databases/(default)/documents/admin_allowlist/$uid", null, null, tok)
        if (code == 401) throw AuthRevoked()
        if (code != 200 && code != 404 && code != 403) throw java.io.IOException("HTTP $code")
        val a = code == 200
        p.edit().putString("admin", if (a) "1" else "0").apply()
        return a
    }

    /** Yeni kayıtları denetler, gerekiyorsa bildirim gösterir; bildirim sayısını döndürür. Ağ hatasında IOException (yeniden denenir). */
    @Synchronized fun poll(ctx: Context): Int {
        val p = prefs(ctx)
        val uid = p.getString("uid", null) ?: return 0
        val pid = p.getString("pid", null) ?: return 0
        if (p.getString("key", null) == null || p.getString("refresh", null) == null) return 0
        val quiet = Foreground.visible   // ön planda web arayüzü ses/rozeti kendisi yapar: yalnızca imleci ilerlet
        var shown = 0
        val hadCache = idToken != null
        try {
            val tok = token(p)
            // 1) Kendi gelen kutum
            val last = p.getLong("last", System.currentTimeMillis())
            var newest = last; var n = 0
            for (f in fresh(pid, tok, "messages", last, uid)) {
                val ms = parseMs(f, "createdAt") ?: continue
                if (ms > newest) newest = ms
                if (f.optJSONObject("readAt")?.has("timestampValue") == true || f.optJSONObject("archived")?.optBoolean("booleanValue") == true) continue
                n++
            }
            if (newest > last) p.edit().putLong("last", newest).apply()
            if (n > 0 && !quiet) { Notifier.show(ctx, "SHADOW", if (n == 1) "Yeni bir anonim mesajın var 💌" else "$n yeni anonim mesajın var 💌"); shown++ }

            // 2) Süper Admin: Komuta Merkezi bildirimleri (sistemdeki her yeni mesaj, şikâyet, kayıt)
            if (isAdmin(p, pid, uid, tok)) {
                shown += adminAlerts(ctx, p, pid, tok, uid, quiet)
            }
        } catch (_: AuthRevoked) { if (hadCache) idToken = null else clear(ctx) }   // eski jeton → yeniden al; yenileme belirteci geçersiz → bildirimleri kapat
        return shown
    }

    private fun adminAlerts(ctx: Context, p: android.content.SharedPreferences, pid: String, tok: String, uid: String, quiet: Boolean): Int {
        var shown = 0
        try {
            val last = p.getLong("lastAdm", System.currentTimeMillis()); var newest = last; val rows = ArrayList<JSONObject>()
            for (f in fresh(pid, tok, "messages", last, null)) { val ms = parseMs(f, "createdAt") ?: continue; if (ms > newest) newest = ms; if (s(f, "recipientUid") != uid) rows.add(f) }
            if (newest > last) p.edit().putLong("lastAdm", newest).apply()
            if (rows.isNotEmpty() && !quiet) {
                val body = rows.first().optJSONObject("body")?.optString("stringValue").orEmpty().take(90)
                Notifier.show(ctx, "Komuta Merkezi · " + (if (rows.size == 1) "yeni mesaj" else "${rows.size} yeni mesaj"), body.ifBlank { "Sistemde yeni anonim mesaj" }, 4102, "/app/settings"); shown++
            }
        } catch (_: Exception) { }   // bu kaynak okunamadıysa (ağ/kural) diğerleri etkilenmez
        try {
            val last = p.getLong("lastRep", System.currentTimeMillis()); var newest = last; var n = 0
            for (f in fresh(pid, tok, "message_reports", last, null)) { val ms = parseMs(f, "createdAt") ?: continue; if (ms > newest) newest = ms; n++ }
            if (newest > last) p.edit().putLong("lastRep", newest).apply()
            if (n > 0 && !quiet) { Notifier.show(ctx, "Komuta Merkezi · şikâyet", if (n == 1) "Yeni bir mesaj şikâyeti var" else "$n yeni şikâyet var", 4103, "/app/settings"); shown++ }
        } catch (_: Exception) { }   // bu kaynak okunamadıysa (ağ/kural) diğerleri etkilenmez
        try {
            val last = p.getLong("lastUsr", System.currentTimeMillis()); var newest = last; var n = 0
            for (f in fresh(pid, tok, "users", last, null)) { val ms = parseMs(f, "createdAt") ?: continue; if (ms > newest) newest = ms; n++ }
            if (newest > last) p.edit().putLong("lastUsr", newest).apply()
            if (n > 0 && !quiet) { Notifier.show(ctx, "Komuta Merkezi · yeni üye", if (n == 1) "Yeni bir kullanıcı kaydoldu" else "$n yeni kullanıcı kaydoldu", 4104, "/app/settings"); shown++ }
        } catch (_: Exception) { }   // bu kaynak okunamadıysa (ağ/kural) diğerleri etkilenmez
        return shown
    }
}
