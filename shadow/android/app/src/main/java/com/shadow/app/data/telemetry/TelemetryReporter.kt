package com.shadow.app.data.telemetry

import android.content.res.Resources
import android.os.Build
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.shadow.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Date
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Aşama 11 — Android oturum telemetrisi (İSTEMCİ BEYANI). Oturum açıldığında bir kez `client_sessions` belgesi yazar:
 * IP + yaklaşık konum + ISP (üçüncü taraf IP servisi ipwho.is; doğrulanamaz), cihaz türü, OS sürümü, ekran boyutu.
 * Yalnızca yönetici okur (kurallar); kayıt ~90 gün sonra silinir. Hiçbir hata kullanıcıya yansımaz.
 * Cihaz parmak izi, reklam kimliği ve GPS/konum izni KULLANILMAZ (yalnızca INTERNET izni).
 */
@Singleton
class TelemetryReporter @Inject constructor() {
    private var reportedUid: String? = null

    suspend fun reportSession(uid: String, path: String = "/android/home") {
        if (!BuildConfig.FIREBASE_CONFIG_PRESENT || reportedUid == uid) return
        reportedUid = uid
        try {
            val net = withContext(Dispatchers.IO) { lookup() }
            val dm = Resources.getSystem().displayMetrics
            val sid = "a" + UUID.randomUUID().toString().replace("-", "").take(24)
            val doc = hashMapOf<String, Any>(
                "uid" to uid, "role" to "user",
                "ip" to net.ip, "country" to net.country, "city" to net.city, "isp" to net.isp,
                "deviceType" to "android", "os" to ("Android " + Build.VERSION.RELEASE).take(40),
                "browser" to ("SHADOW Android " + BuildConfig.VERSION_NAME).take(60),
                "screen" to "${dm.widthPixels}x${dm.heightPixels}".take(20),
                "path" to path, "actions" to 1,
                "firstSeen" to FieldValue.serverTimestamp(), "lastSeen" to FieldValue.serverTimestamp(),
                "trust" to "client_reported",
                "expireAt" to Timestamp(Date(System.currentTimeMillis() + TTL_DAYS * DAY_MS)),
            )
            FirebaseFirestore.getInstance().collection("client_sessions").document(sid).set(doc).await()
        } catch (ignored: Exception) {
            reportedUid = null  // bir sonraki oturum açılışında yeniden denenir
        }
    }

    data class Net(val ip: String, val country: String, val city: String, val isp: String)

    private fun lookup(): Net {
        val unknown = Net("bilinmiyor", "bilinmiyor", "bilinmiyor", "bilinmiyor")
        return try {
            val c = URL(IP_LOOKUP_URL).openConnection() as HttpURLConnection
            c.connectTimeout = 4000; c.readTimeout = 4000; c.requestMethod = "GET"
            try {
                if (c.responseCode != 200) return unknown
                parse(c.inputStream.bufferedReader().use { it.readText() }) ?: unknown
            } finally { c.disconnect() }
        } catch (e: Exception) { unknown }
    }

    companion object {
        const val IP_LOOKUP_URL = "https://ipwho.is/"
        private const val TTL_DAYS = 90L
        private const val DAY_MS = 86_400_000L

        /** Saf ayrıştırıcı (birim testli): başarısız/eksik yanıt null. */
        fun parse(json: String): Net? = try {
            val o = JSONObject(json)
            val ip = o.optString("ip", "")
            if (!o.optBoolean("success", true) || ip.length < 3) null
            else {
                val conn = o.optJSONObject("connection")
                fun clip(s: String?, n: Int) = (s ?: "").trim().ifEmpty { "bilinmiyor" }.take(n)
                Net(ip.take(45), clip(o.optString("country"), 60), clip(o.optString("city"), 80), clip(conn?.optString("isp") ?: conn?.optString("org"), 100))
            }
        } catch (e: Exception) { null }
    }
}
