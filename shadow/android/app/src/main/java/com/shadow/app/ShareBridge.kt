package com.shadow.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File

/**
 * Web arayüzünün (`window.ShadowAndroid`) çağırdığı yerel paylaşım köprüsü. JavaScript'ten gelen girdilere GÜVENİLMEZ:
 *  - Bağlantılar yalnızca kendi sitemizin https adresi olabilir ([UrlPolicy.isShareableLink]).
 *  - Metinler uzunlukla sınırlanır; görsel boyutu sınırlanır; dosya adı sabittir (yol enjeksiyonu yok).
 *  - Köprü yalnızca güvenilir sayfa yüklüyken çalışır (geçerli adres [currentUrl] ile denetlenir).
 * Tüm intent işlemleri UI iş parçacığında yapılır.
 */
class ShareBridge(private val activity: Activity, private val webView: WebView, private val baseUrl: String, private val currentUrl: () -> String?) {

    /** WebView.getUrl() yalnızca UI iş parçacığından çağrılabilir; köprü ise JavaBridge iş parçacığında çalışır → adres önbellekten okunur. */
    private fun trusted(): Boolean = UrlPolicy.isTrustedForBridge(currentUrl(), baseUrl)
    private fun ui(block: () -> Unit) = activity.runOnUiThread { if (!activity.isFinishing) block() }
    private fun clean(s: String?, max: Int) = (s ?: "").take(max)

    private fun toast(res: Int) = Toast.makeText(activity, res, Toast.LENGTH_SHORT).show()

    private fun send(text: String, pkg: String?): Boolean {
        val i = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text); if (pkg != null) setPackage(pkg) }
        return try { activity.startActivity(if (pkg == null) Intent.createChooser(i, activity.getString(R.string.share_chooser)) else i); true } catch (_: ActivityNotFoundException) { false }
    }

    @JavascriptInterface
    fun share(text: String?, url: String?) {
        if (!trusted() || !UrlPolicy.isShareableLink(url, baseUrl)) return
        ui { if (!send("${clean(text, 140)} $url".trim(), null)) toast(R.string.no_app) }
    }

    @JavascriptInterface
    fun shareToWhatsApp(text: String?, url: String?) {
        if (!trusted() || !UrlPolicy.isShareableLink(url, baseUrl)) return
        ui {
            val msg = "${clean(text, 140)} $url".trim()
            if (!send(msg, "com.whatsapp") && !send(msg, "com.whatsapp.w4b")) { if (!send(msg, null)) toast(R.string.no_app) }
        }
    }

    /**
     * Instagram Hikâye: bağlantı panoya kopyalanır ve Instagram hikâye kamerası açılır (bağlantı çıkartması olarak yapıştırılır).
     * Instagram yoksa sistem paylaşım menüsü açılır. (Instagram yalnızca medya dosyasını ADD_TO_STORY ile alır; metin/bağlantı alamaz.)
     */
    @JavascriptInterface
    fun shareToInstagram(text: String?, url: String?) {
        if (!trusted() || !UrlPolicy.isShareableLink(url, baseUrl)) return
        ui {
            copyNow(url!!)
            val i = Intent(Intent.ACTION_VIEW, Uri.parse("instagram://story-camera")).setPackage("com.instagram.android")
            try { activity.startActivity(i); Toast.makeText(activity, R.string.instagram_hint, Toast.LENGTH_LONG).show() }
            catch (_: ActivityNotFoundException) { if (!send("${clean(text, 140)} $url".trim(), null)) toast(R.string.no_app) }
        }
    }

    /**
     * Instagram Hikâye düzenleyicisi DOĞRUDAN açılır: hazır hikâye görseli (PNG, 1080x1920) arka plan olarak eklenir.
     * Bağlantı panoya kopyalanır (kullanıcı "Bağlantı" etiketine yapıştırır). Instagram yoksa sistem paylaşım menüsüne düşer.
     * Renkler yalnızca #RRGGBB olabilir; görsel yalnızca PNG ve ≤ ~6 MB.
     */
    @JavascriptInterface
    fun shareStoryToInstagram(base64Png: String?, url: String?, topColor: String?, bottomColor: String?) {
        if (!trusted() || !UrlPolicy.isShareableLink(url, baseUrl) || base64Png.isNullOrEmpty() || base64Png.length > 8_000_000) return
        val bytes = try { Base64.decode(base64Png, Base64.DEFAULT) } catch (_: IllegalArgumentException) { return }
        if (bytes.size < 8 || bytes[1] != 'P'.code.toByte() || bytes[2] != 'N'.code.toByte() || bytes[3] != 'G'.code.toByte()) return
        val hex = Regex("^#[0-9a-fA-F]{6}$")
        val top = topColor?.takeIf { hex.matches(it) } ?: "#EE1D8F"
        val bottom = bottomColor?.takeIf { hex.matches(it) } ?: "#FF8A1E"
        ui {
            copyNow(url!!)
            val dir = File(activity.cacheDir, "shared").apply { mkdirs() }
            val f = File(dir, "shadow-story.png").also { it.writeBytes(bytes) }
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", f)
            // Hikâye görseli ARKA PLAN olarak verilir (setDataAndType): Instagram hikâye düzenleyicisi doğrudan açılır.
            val i = Intent("com.instagram.share.ADD_TO_STORY").apply {
                setPackage("com.instagram.android")
                setDataAndType(uri, "image/png")
                clipData = ClipData.newRawUri("", uri)
                if (BuildConfig.FACEBOOK_APP_ID.isNotBlank()) putExtra("source_application", BuildConfig.FACEBOOK_APP_ID)
                putExtra("top_background_color", top)
                putExtra("bottom_background_color", bottom)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.grantUriPermission("com.instagram.android", uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            try { activity.startActivity(i); Toast.makeText(activity, R.string.instagram_hint, Toast.LENGTH_LONG).show() }
            catch (_: Exception) { shareImage(base64Png, "") }
        }
    }

    /** Yanıt kartı (PNG, base64) → FileProvider ile sistem paylaşım menüsü / Instagram / WhatsApp. En çok ~6 MB. */
    @JavascriptInterface
    fun shareImage(base64Png: String?, text: String?) {
        if (!trusted() || base64Png.isNullOrEmpty() || base64Png.length > 8_000_000) return
        val bytes = try { Base64.decode(base64Png, Base64.DEFAULT) } catch (_: IllegalArgumentException) { return }
        if (bytes.size < 8 || bytes[1] != 'P'.code.toByte() || bytes[2] != 'N'.code.toByte() || bytes[3] != 'G'.code.toByte()) return   // yalnızca PNG
        ui {
            val dir = File(activity.cacheDir, "shared").apply { mkdirs() }
            val f = File(dir, "shadow-card.png").also { it.writeBytes(bytes) }
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", f)
            val i = Intent(Intent.ACTION_SEND).apply {
                type = "image/png"; putExtra(Intent.EXTRA_STREAM, uri); putExtra(Intent.EXTRA_TEXT, clean(text, 140))
                clipData = ClipData.newRawUri("", uri); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            try { activity.startActivity(Intent.createChooser(i, activity.getString(R.string.share_chooser))) } catch (_: ActivityNotFoundException) { toast(R.string.no_app) }
        }
    }

    /** Sesli yerel bildirim (uygulama arka plandayken web arayüzü çağırır). */
    @JavascriptInterface
    fun notify(title: String?, body: String?) {
        if (!trusted()) return
        Notifier.show(activity.applicationContext, clean(title, 60).ifBlank { "SHADOW" }, clean(body, 160))
    }

    /** Arka plan mesaj denetimini açar. Girdiler biçim denetiminden geçer; bildirim izni (Android 13+) istenir. */
    @JavascriptInterface
    fun enableNotifications(uid: String?, apiKey: String?, projectId: String?, refreshToken: String?) {
        if (!trusted()) return
        if (uid == null || apiKey == null || projectId == null || refreshToken == null) return
        if (!Regex("^[A-Za-z0-9]{10,40}$").matches(uid) || !Regex("^[A-Za-z0-9_-]{20,60}$").matches(apiKey) ||
            !Regex("^[a-z0-9-]{4,40}$").matches(projectId) || refreshToken.length > 1500 || !Regex("^[A-Za-z0-9_.-]+$").matches(refreshToken)) return
        val app = activity.applicationContext
        MessagePoller.save(app, uid, apiKey, projectId, refreshToken)
        MessageWorker.schedule(app)
        MessageService.start(app)
        ui { (activity as? MainActivity)?.askNotificationPermission() }
    }

    @JavascriptInterface
    fun disableNotifications() {
        if (!trusted()) return
        val app = activity.applicationContext
        MessagePoller.clear(app); MessageWorker.cancel(app); MessageService.stop(app)
    }

    @JavascriptInterface
    fun notificationsAllowed(): Boolean = Notifier.allowed(activity.applicationContext)

    @JavascriptInterface
    fun copy(text: String?) {
        if (!trusted()) return
        ui { copyNow(clean(text, 500)); toast(R.string.link_copied) }
    }

    /** Çevrimdışı sayfadaki "Yeniden dene" düğmesi. */
    @JavascriptInterface
    fun reload() { ui { webView.loadUrl(baseUrl) } }

    private fun copyNow(s: String) {
        val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("SHADOW", s))
    }
}
