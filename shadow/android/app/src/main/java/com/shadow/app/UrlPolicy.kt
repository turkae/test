package com.shadow.app

import java.net.URI

/**
 * WebView'in hangi adresleri uygulama İÇİNDE açacağını belirler. Yalnızca SHADOW'un kendi adresi (https) uygulama içinde kalır;
 * diğer her bağlantı (WhatsApp, Instagram, tarayıcı...) sistemde açılır. Bu sayede JavaScript köprüsü yalnızca güvenilir sayfaya sunulur.
 */
object UrlPolicy {
    /** Kullanıcı sitesi + (isteğe bağlı) yerel çevrimdışı sayfa. */
    fun isInternal(url: String?, baseUrl: String): Boolean {
        if (url.isNullOrBlank()) return false
        if (url == OFFLINE_URL) return true
        return try {
            val u = URI(url.trim()); val b = URI(baseUrl.trim())
            u.scheme.equals("https", ignoreCase = true) && u.host.equals(b.host, ignoreCase = true)
        } catch (_: Exception) { false }
    }

    /** Köprüye güvenilir yalnızca kendi sitemiz ve çevrimdışı sayfa. */
    fun isTrustedForBridge(url: String?, baseUrl: String): Boolean = isInternal(url, baseUrl)

    const val OFFLINE_URL = "file:///android_asset/offline.html"

    /** Paylaşılacak bağlantı yalnızca kendi sitemizin https adresi olabilir (köprü kötüye kullanımını önler). */
    fun isShareableLink(url: String?, baseUrl: String): Boolean = url != null && url.length <= 300 && isInternal(url, baseUrl) && url != OFFLINE_URL
}
