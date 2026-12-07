package com.turkae.uygulamam.accessibility

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import android.view.inputmethod.InputMethodManager
import com.turkae.uygulamam.logging.NexusLog
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * NEXUS erişilebilirlik hizmeti. Yalnızca kullanıcının başlattığı/tanımladığı otomasyonlar için
 * ekran öğelerini okur ve onlarla etkileşir. Sürekli ekran içeriği kaydetmez;
 * yalnızca hangi uygulamanın ön planda olduğunu izler (uygulama açıldı tetikleyicisi için).
 */
class NexusAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        AccessibilityBridge.attach(this)
        NexusLog.i("A11y", "Erişilebilirlik hizmeti bağlandı")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        AccessibilityBridge.onWindowChanged(this, pkg)
    }

    override fun onInterrupt() = Unit

    override fun onUnbind(intent: Intent?): Boolean {
        AccessibilityBridge.detach(this)
        NexusLog.w("A11y", "Erişilebilirlik hizmeti ayrıldı")
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        AccessibilityBridge.detach(this)
        super.onDestroy()
    }
}

object AccessibilityBridge {
    private val _service = MutableStateFlow<NexusAccessibilityService?>(null)
    val service: StateFlow<NexusAccessibilityService?> = _service

    private val _foreground = MutableStateFlow<String?>(null)
    val foregroundPackage: StateFlow<String?> = _foreground

    /** Ön plandaki uygulama değiştiğinde çağrılır (tetikleyici motoru bağlar). */
    @Volatile var onAppOpened: ((String) -> Unit)? = null

    private var imePackages: Set<String> = emptySet()

    internal fun attach(service: NexusAccessibilityService) {
        _service.value = service
        imePackages = runCatching {
            service.getSystemService(InputMethodManager::class.java).enabledInputMethodList.map { it.packageName }.toSet()
        }.getOrDefault(emptySet())
    }

    internal fun detach(service: NexusAccessibilityService) {
        if (_service.value === service) _service.value = null
    }

    internal fun onWindowChanged(context: Context, pkg: String) {
        if (pkg in imePackages || pkg == "com.android.systemui") return
        if (_foreground.value == pkg) return
        _foreground.value = pkg
        if (pkg != context.packageName) onAppOpened?.invoke(pkg)
    }

    val isConnected: Boolean get() = _service.value != null
}
