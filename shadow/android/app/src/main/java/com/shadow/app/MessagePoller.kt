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
 * burada yenileme belirteci ile kısa ömürlü kimlik jetonu alınır ve Firestore REST ile alıcının yeni (okunmamış) mesajları sorgulanır.
 * Kurallar aynıdır: kullanıcı yalnızca kendi mesajlarını okuyabilir. Sır tutulmaz; yalnızca uygulamaya özel (private) depoda yenileme belirteci durur.
 */
object MessagePoller {
    private const val PREFS = "shadow_notify"

    class AuthRevoked : Exception()

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun save(ctx: Context, uid: String, apiKey: String, projectId: String, refresh: String) {
        val p = prefs(ctx)
        val keepLast = p.getString("uid", null) == uid && p.contains("last")
        val e = p.edit().putString("uid", uid).putString("key", apiKey).putString("pid", projectId).putString("refresh", refresh)
        if (!keepLast) e.putLong("last", System.currentTimeMillis())   // ilk açılışta eski mesajlar için bildirim gönderilmez
        e.apply()
    }

    fun clear(ctx: Context) { prefs(ctx).edit().clear().apply() }
    fun enabled(ctx: Context) = prefs(ctx).contains("uid")

    private fun post(url: String, body: String, contentType: String, bearer: String? = null): String {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"; c.connectTimeout = 15_000; c.readTimeout = 20_000; c.doOutput = true
            c.setRequestProperty("Content-Type", contentType)
            if (bearer != null) c.setRequestProperty("Authorization", "Bearer $bearer")
            c.outputStream.use { it.write(body.toByteArray()) }
            val code = c.responseCode
            val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            if (code == 400 || code == 401 || code == 403) throw AuthRevoked()
            if (code !in 200..299) throw java.io.IOException("HTTP $code")
            return text
        } finally { c.disconnect() }
    }

    /** Yeni mesaj sayısını döndürür ve gerekiyorsa bildirim gösterir. Ağ hatasında IOException fırlatır (iş yeniden denenir). */
    fun poll(ctx: Context): Int {
        val p = prefs(ctx)
        val uid = p.getString("uid", null) ?: return 0
        val key = p.getString("key", null) ?: return 0
        val pid = p.getString("pid", null) ?: return 0
        val refresh = p.getString("refresh", null) ?: return 0
        try {
            val tok = JSONObject(post(
                "https://securetoken.googleapis.com/v1/token?key=" + URLEncoder.encode(key, "UTF-8"),
                "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(refresh, "UTF-8"),
                "application/x-www-form-urlencoded"))
            val idToken = tok.getString("id_token")
            tok.optString("refresh_token").takeIf { it.isNotEmpty() }?.let { p.edit().putString("refresh", it).apply() }
            val q = JSONObject().put("structuredQuery", JSONObject()
                .put("from", JSONArray().put(JSONObject().put("collectionId", "messages")))
                .put("where", JSONObject().put("fieldFilter", JSONObject()
                    .put("field", JSONObject().put("fieldPath", "recipientUid")).put("op", "EQUAL")
                    .put("value", JSONObject().put("stringValue", uid))))
                .put("orderBy", JSONArray().put(JSONObject().put("field", JSONObject().put("fieldPath", "createdAt")).put("direction", "DESCENDING")))
                .put("limit", 20))
            val res = JSONArray(post("https://firestore.googleapis.com/v1/projects/$pid/databases/(default)/documents:runQuery", q.toString(), "application/json", idToken))
            val last = p.getLong("last", System.currentTimeMillis())
            var newest = last; var fresh = 0
            for (i in 0 until res.length()) {
                val f = res.getJSONObject(i).optJSONObject("document")?.optJSONObject("fields") ?: continue
                val at = f.optJSONObject("createdAt")?.optString("timestampValue")?.takeIf { it.isNotEmpty() } ?: continue
                val ms = try { Instant.parse(at).toEpochMilli() } catch (_: Exception) { continue }
                if (ms <= last) continue
                if (f.has("readAt") && f.optJSONObject("readAt")?.has("timestampValue") == true) continue
                if (f.optJSONObject("archived")?.optBoolean("booleanValue") == true) continue
                fresh++; if (ms > newest) newest = ms
            }
            if (fresh > 0) {
                Notifier.show(ctx, "SHADOW", if (fresh == 1) "Yeni bir anonim mesajın var 💌" else "$fresh yeni anonim mesajın var 💌")
                p.edit().putLong("last", newest).apply()
            }
            return fresh
        } catch (_: AuthRevoked) { clear(ctx); return 0 }
    }
}
