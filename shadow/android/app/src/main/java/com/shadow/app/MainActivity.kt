package com.shadow.app

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/**
 * SHADOW Android: canlı web uygulamasını (BuildConfig.BASE_URL) tam ekran WebView içinde açar.
 *  - Klavye uyumlu: sistem çubukları + IME boşlukları kök görünüme uygulanır (kenardan kenara, targetSdk 35).
 *  - Geri tuşu: önce WebView geçmişi, sonra uygulama kapanır.
 *  - Yerel paylaşım: `window.ShadowAndroid` köprüsü (sistem menüsü, Instagram Hikâye, WhatsApp, PNG kart).
 *  - Yalnızca kendi alan adımız uygulama içinde açılır; diğer bağlantılar sistemde açılır.
 *  - Telemetri: WebView kullanıcı aracısına `ShadowAndroid/<sürüm>` eklenir; admin panelinde "Shadow Android uygulaması" olarak görünür.
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private val baseUrl = BuildConfig.BASE_URL

    /** Geçerli sayfa adresi (UI iş parçacığında güncellenir; JavaBridge iş parçacığı güvenle okuyabilir). */
    @Volatile private var currentUrl: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            setBackgroundColor(Color.parseColor("#FF08040F"))
            overScrollMode = WebView.OVER_SCROLL_NEVER
        }
        val root = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#FF08040F")); addView(webView) }
        setContentView(root)

        // Kenardan kenara: sistem çubukları ve klavye kadar boşluk bırak → giriş alanı klavyenin altında kalmaz.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }

        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true                       // Firebase Auth/Firestore oturumu için gerekli
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportMultipleWindows(false)
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
            textZoom = 100
            userAgentString = "$userAgentString ShadowAndroid/${BuildConfig.VERSION_NAME}"
        }
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false)

        webView.addJavascriptInterface(ShareBridge(this, webView, baseUrl) { currentUrl }, "ShadowAndroid")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url.toString()
                if (UrlPolicy.isInternal(url, baseUrl)) return false
                openExternally(request.url)
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) { currentUrl = url }
            override fun onPageFinished(view: WebView, url: String?) { currentUrl = url }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) view.loadUrl(UrlPolicy.OFFLINE_URL)
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else { isEnabled = false; onBackPressedDispatcher.onBackPressed() }
            }
        })

        if (savedInstanceState != null) webView.restoreState(savedInstanceState) else webView.loadUrl(startUrl(intent))
    }

    /** Dışarıdan gelen `https://<alan-adı>/u/ad` bağlantısı doğrudan açılır; başka her şey ana sayfayı açar. */
    private fun startUrl(i: Intent?): String {
        val data = i?.data?.toString()
        return if (i?.action == Intent.ACTION_VIEW && UrlPolicy.isInternal(data, baseUrl)) data!! else baseUrl
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        webView.loadUrl(startUrl(intent))
    }

    private fun openExternally(uri: Uri) {
        val scheme = uri.scheme?.lowercase()
        if (scheme != "https" && scheme != "http" && scheme != "mailto" && scheme != "tel") return   // intent:, javascript:, file: vb. engellenir
        try { startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (_: ActivityNotFoundException) { /* sessiz */ }
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); webView.saveState(outState) }
    override fun onResume() { super.onResume(); webView.onResume() }
    override fun onPause() { webView.onPause(); super.onPause() }
    override fun onDestroy() { (webView.parent as? ViewGroup)?.removeView(webView); webView.destroy(); super.onDestroy() }
}
