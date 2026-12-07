package com.turkae.uygulamam.accessibility

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo
import com.turkae.nexus.core.command.TurkishText
import com.turkae.nexus.core.model.GlobalNav
import com.turkae.nexus.core.model.ScrollDirection
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/** Ekrandaki bir öğenin güvenli özeti. Parola alanlarının içeriği asla alınmaz. */
data class UiElement(
    val text: String?,
    val description: String?,
    val viewId: String?,
    val className: String,
    val clickable: Boolean,
    val editable: Boolean,
    val password: Boolean,
    val bounds: Rect,
    val depth: Int,
) {
    val displayText: String get() = text ?: description ?: viewId?.substringAfter(":id/") ?: className.substringAfterLast('.')
}

data class ScreenSnapshot(val packageName: String?, val elements: List<UiElement>, val takenAt: Long)

sealed interface OpResult {
    data class Ok(val detail: String = "") : OpResult
    data class Fail(val reason: Reason, val detail: String = "") : OpResult
    enum class Reason { SERVICE_OFF, NOT_FOUND, REFUSED_PASSWORD, ACTION_FAILED, NOT_SUPPORTED }
}

/**
 * Erişilebilirlik hizmeti üzerinden ekran işlemleri. Tüm işlemler kullanıcının tanımladığı
 * otomasyon adımlarından çağrılır.
 */
object ScreenOps {
    private const val MAX_NODES = 2_500

    private fun service(): NexusAccessibilityService? = AccessibilityBridge.service.value

    private fun root(): AccessibilityNodeInfo? {
        val s = service() ?: return null
        s.rootInActiveWindow?.let { return it }
        return runCatching { s.windows.firstOrNull { it.isActive }?.root ?: s.windows.firstOrNull()?.root }.getOrNull()
    }

    private inline fun traverse(root: AccessibilityNodeInfo, visit: (AccessibilityNodeInfo, Int) -> Unit) {
        val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
        queue.add(root to 0)
        var count = 0
        while (queue.isNotEmpty() && count < MAX_NODES) {
            val (node, depth) = queue.removeFirst()
            count++
            visit(node, depth)
            for (i in 0 until node.childCount) node.getChild(i)?.let { queue.add(it to depth + 1) }
        }
    }

    private fun AccessibilityNodeInfo.label(): String? =
        text?.toString()?.takeIf { it.isNotBlank() } ?: contentDescription?.toString()?.takeIf { it.isNotBlank() }

    private fun AccessibilityNodeInfo.hint(): String? =
        if (Build.VERSION.SDK_INT >= 26) hintText?.toString() else null

    fun globalAction(action: GlobalNav): OpResult {
        val s = service() ?: return OpResult.Fail(OpResult.Reason.SERVICE_OFF)
        val code = when (action) {
            GlobalNav.BACK -> AccessibilityService.GLOBAL_ACTION_BACK
            GlobalNav.HOME -> AccessibilityService.GLOBAL_ACTION_HOME
            GlobalNav.RECENTS -> AccessibilityService.GLOBAL_ACTION_RECENTS
            GlobalNav.NOTIFICATIONS -> AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS
            GlobalNav.QUICK_SETTINGS -> AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS
            GlobalNav.POWER_DIALOG -> AccessibilityService.GLOBAL_ACTION_POWER_DIALOG
            GlobalNav.LOCK_SCREEN -> if (Build.VERSION.SDK_INT >= 28) AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN
                else return OpResult.Fail(OpResult.Reason.NOT_SUPPORTED)
            GlobalNav.SCREENSHOT -> if (Build.VERSION.SDK_INT >= 28) AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT
                else return OpResult.Fail(OpResult.Reason.NOT_SUPPORTED)
        }
        return if (s.performGlobalAction(code)) OpResult.Ok() else OpResult.Fail(OpResult.Reason.ACTION_FAILED)
    }

    /** Metni (Türkçe karakter ve büyük/küçük harf farkı gözetmeden) içeren görünür öğeler, en iyi eşleşme önce. */
    fun findByText(text: String, exact: Boolean): List<AccessibilityNodeInfo> {
        val r = root() ?: return emptyList()
        val wanted = if (exact) listOf(TurkishText.normalize(text)) else TurkishText.stemCandidates(text)
        val scored = mutableListOf<Pair<AccessibilityNodeInfo, Int>>()
        traverse(r) { node, _ ->
            if (!node.isVisibleToUser) return@traverse
            val label = node.label()?.let(TurkishText::normalize) ?: return@traverse
            var best = 0
            for ((i, w) in wanted.withIndex()) {
                val penalty = i // kök adayları biraz daha düşük puan alır
                val score = when {
                    label == w -> 30
                    exact -> 0
                    label.startsWith(w) -> 20
                    label.contains(w) -> 10
                    else -> 0
                }
                if (score > 0) best = maxOf(best, score - penalty)
            }
            if (best > 0) scored += node to best
        }
        return scored.sortedByDescending { it.second }.map { it.first }
    }

    fun findByViewId(viewId: String): AccessibilityNodeInfo? {
        val r = root() ?: return null
        val full = if (viewId.contains(":id/")) viewId else null
        val list = if (full != null) r.findAccessibilityNodeInfosByViewId(full) else emptyList()
        list.firstOrNull { it.isVisibleToUser }?.let { return it }
        var found: AccessibilityNodeInfo? = null
        traverse(r) { node, _ ->
            if (found == null && node.viewIdResourceName?.substringAfter(":id/") == viewId.substringAfter(":id/") && node.isVisibleToUser) found = node
        }
        return found
    }

    fun isTextVisible(text: String): Boolean = findByText(text, exact = false).isNotEmpty()

    suspend fun click(node: AccessibilityNodeInfo): OpResult {
        var current: AccessibilityNodeInfo? = node
        var level = 0
        while (current != null && level < 6) {
            if (current.isClickable && current.isEnabled) {
                return if (current.performAction(AccessibilityNodeInfo.ACTION_CLICK)) OpResult.Ok() else break
            }
            current = current.parent
            level++
        }
        val rect = Rect().also { node.getBoundsInScreen(it) }
        if (rect.isEmpty) return OpResult.Fail(OpResult.Reason.ACTION_FAILED)
        return if (tap(rect.exactCenterX(), rect.exactCenterY())) OpResult.Ok() else OpResult.Fail(OpResult.Reason.ACTION_FAILED)
    }

    suspend fun tapText(text: String, exact: Boolean): OpResult {
        if (service() == null) return OpResult.Fail(OpResult.Reason.SERVICE_OFF)
        val node = findByText(text, exact).firstOrNull() ?: return OpResult.Fail(OpResult.Reason.NOT_FOUND)
        return when (val r = click(node)) {
            is OpResult.Ok -> OpResult.Ok(node.label().orEmpty())
            else -> r
        }
    }

    suspend fun tapViewId(viewId: String): OpResult {
        if (service() == null) return OpResult.Fail(OpResult.Reason.SERVICE_OFF)
        val node = findByViewId(viewId) ?: return OpResult.Fail(OpResult.Reason.NOT_FOUND)
        return click(node)
    }

    /** Yazı alanına metin yazar. Parola alanları reddedilir. */
    suspend fun inputText(text: String, fieldHint: String?): OpResult {
        val r = root() ?: return OpResult.Fail(OpResult.Reason.SERVICE_OFF)
        val editables = mutableListOf<AccessibilityNodeInfo>()
        traverse(r) { node, _ -> if (node.isEditable && node.isVisibleToUser) editables += node }
        if (editables.isEmpty()) return OpResult.Fail(OpResult.Reason.NOT_FOUND)

        val target = if (!fieldHint.isNullOrBlank()) {
            val hint = TurkishText.normalize(fieldHint)
            editables.firstOrNull { n ->
                listOfNotNull(n.hint(), n.text?.toString(), n.contentDescription?.toString(), n.viewIdResourceName)
                    .any { TurkishText.normalize(it).contains(hint) }
            }
        } else {
            r.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.takeIf { it.isEditable } ?: editables.first()
        } ?: return OpResult.Fail(OpResult.Reason.NOT_FOUND)

        if (target.isPassword) return OpResult.Fail(OpResult.Reason.REFUSED_PASSWORD)
        target.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }
        if (!target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) return OpResult.Fail(OpResult.Reason.ACTION_FAILED)
        delay(150)
        target.refresh()
        return if (target.text?.toString()?.contains(text) == true) OpResult.Ok() else OpResult.Ok("unverified")
    }

    suspend fun scroll(direction: ScrollDirection): OpResult {
        val s = service() ?: return OpResult.Fail(OpResult.Reason.SERVICE_OFF)
        val r = root() ?: return OpResult.Fail(OpResult.Reason.SERVICE_OFF)
        var best: AccessibilityNodeInfo? = null
        var bestArea = 0
        traverse(r) { node, _ ->
            if (node.isScrollable && node.isVisibleToUser) {
                val rect = Rect().also { node.getBoundsInScreen(it) }
                val area = rect.width() * rect.height()
                if (area > bestArea) { bestArea = area; best = node }
            }
        }
        val forward = direction == ScrollDirection.DOWN || direction == ScrollDirection.RIGHT
        best?.let {
            if (it.performAction(if (forward) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD)) {
                return OpResult.Ok()
            }
        }
        // Kaydırılabilir öğe bulunamazsa ekran ortasında kaydırma hareketi
        val dm = s.resources.displayMetrics
        val cx = dm.widthPixels / 2f
        val cy = dm.heightPixels / 2f
        val dy = dm.heightPixels * 0.3f
        val dx = dm.widthPixels * 0.3f
        val (from, to) = when (direction) {
            ScrollDirection.DOWN -> (cx to cy + dy) to (cx to cy - dy)
            ScrollDirection.UP -> (cx to cy - dy) to (cx to cy + dy)
            ScrollDirection.RIGHT -> (cx + dx to cy) to (cx - dx to cy)
            ScrollDirection.LEFT -> (cx - dx to cy) to (cx + dx to cy)
        }
        return if (swipe(from.first, from.second, to.first, to.second)) OpResult.Ok() else OpResult.Fail(OpResult.Reason.ACTION_FAILED)
    }

    suspend fun tap(x: Float, y: Float): Boolean {
        val path = Path().apply { moveTo(x, y) }
        return gesture(GestureDescription.StrokeDescription(path, 0, 60))
    }

    suspend fun swipe(x1: Float, y1: Float, x2: Float, y2: Float): Boolean {
        val path = Path().apply { moveTo(x1, y1); lineTo(x2, y2) }
        return gesture(GestureDescription.StrokeDescription(path, 0, 350))
    }

    private suspend fun gesture(stroke: GestureDescription.StrokeDescription): Boolean {
        val s = service() ?: return false
        val description = GestureDescription.Builder().addStroke(stroke).build()
        return suspendCancellableCoroutine { cont ->
            val dispatched = s.dispatchGesture(description, object : AccessibilityService.GestureResultCallback() {
                override fun onCompleted(gestureDescription: GestureDescription?) { if (cont.isActive) cont.resume(true) }
                override fun onCancelled(gestureDescription: GestureDescription?) { if (cont.isActive) cont.resume(false) }
            }, null)
            if (!dispatched && cont.isActive) cont.resume(false)
        }
    }

    suspend fun waitForText(text: String, timeoutMs: Long): Boolean {
        val end = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < end) {
            if (isTextVisible(text)) return true
            delay(400)
        }
        return false
    }

    suspend fun waitForPackage(packageName: String, timeoutMs: Long): Boolean {
        val end = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < end) {
            if (currentPackage() == packageName) return true
            delay(250)
        }
        return false
    }

    fun currentPackage(): String? =
        root()?.packageName?.toString() ?: AccessibilityBridge.foregroundPackage.value

    /** Ekrandaki anlamlı öğelerin özeti. Parola alanlarının metni alınmaz. */
    fun snapshot(limit: Int = 300): ScreenSnapshot? {
        val r = root() ?: return null
        val list = mutableListOf<UiElement>()
        traverse(r) { node, depth ->
            if (list.size >= limit || !node.isVisibleToUser) return@traverse
            val password = node.isPassword
            val text = if (password) null else node.text?.toString()?.takeIf { it.isNotBlank() }
            val desc = node.contentDescription?.toString()?.takeIf { it.isNotBlank() }
            if (text == null && desc == null && !node.isClickable && !node.isEditable) return@traverse
            list += UiElement(
                text = text?.take(200),
                description = desc?.take(200),
                viewId = node.viewIdResourceName,
                className = node.className?.toString().orEmpty(),
                clickable = node.isClickable,
                editable = node.isEditable,
                password = password,
                bounds = Rect().also { node.getBoundsInScreen(it) },
                depth = depth,
            )
        }
        return ScreenSnapshot(r.packageName?.toString(), list, System.currentTimeMillis())
    }
}
