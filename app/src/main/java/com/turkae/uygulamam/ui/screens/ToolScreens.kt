package com.turkae.uygulamam.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material.icons.rounded.TouchApp
import androidx.compose.material.icons.rounded.ViewQuilt
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavHostController
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.accessibility.AccessibilityBridge
import com.turkae.uygulamam.accessibility.ScreenOps
import com.turkae.uygulamam.accessibility.ScreenSnapshot
import com.turkae.uygulamam.data.DashboardCard
import com.turkae.uygulamam.permissions.NexusPermission
import com.turkae.uygulamam.ui.LocalContainer
import com.turkae.uygulamam.ui.bottomInsetPadding
import com.turkae.uygulamam.ui.components.ConfirmDialog
import com.turkae.uygulamam.ui.components.EmptyState
import com.turkae.uygulamam.ui.components.NeonButton
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.NexusSwitch
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

// ---------------------------------------------------------------- Pano düzeni

@Composable
private fun cardLabel(c: DashboardCard): String = stringResource(
    when (c) {
        DashboardCard.STATUS -> R.string.card_status
        DashboardCard.QUICK_CONTROLS -> R.string.card_quick_controls
        DashboardCard.COMMAND -> R.string.card_command
        DashboardCard.FAVORITES -> R.string.card_favorites
        DashboardCard.RECENT_RUNS -> R.string.card_recent
        DashboardCard.HEALTH -> R.string.card_health
        DashboardCard.PERMISSIONS -> R.string.card_permissions
        DashboardCard.NOTIFICATIONS -> R.string.card_notifications
    },
)

@Composable
fun LayoutScreen(nav: NavHostController) {
    val c = LocalContainer.current
    val settings by c.settings.settings.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val order = settings.cardOrder

    LazyColumn(contentPadding = bottomInsetPadding(24), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item {
            ScreenHeader(stringResource(R.string.customize_dashboard), subtitle = stringResource(R.string.layout_subtitle), onBack = { nav.popBackStack() }) {
                IconButton(onClick = { scope.launch { c.settings.resetLayout() } }) { Icon(Icons.Rounded.RestartAlt, stringResource(R.string.reset_default), tint = Nx.TextDim) }
            }
        }
        itemsIndexed(order, key = { _, card -> card.name }) { i, card ->
            val visible = card !in settings.hiddenCards
            NeonCard(accent = if (visible) Nx.Cyan else Nx.Line, contentPadding = androidx.compose.foundation.layout.PaddingValues(Space.sm)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("%02d".format(i + 1), style = MaterialTheme.typography.labelLarge, color = if (visible) Nx.Cyan else Nx.TextFaint, modifier = Modifier.padding(horizontal = Space.sm))
                    Text(cardLabel(card), style = MaterialTheme.typography.bodyMedium, color = if (visible) Nx.Text else Nx.TextFaint, modifier = Modifier.weight(1f))
                    IconButton(onClick = { scope.launch { c.settings.setCardOrder(order.toMutableList().apply { add(i - 1, removeAt(i)) }) } }, enabled = i > 0) {
                        Icon(Icons.Rounded.ArrowUpward, stringResource(R.string.move_up), tint = if (i > 0) Nx.TextDim else Nx.Line)
                    }
                    IconButton(onClick = { scope.launch { c.settings.setCardOrder(order.toMutableList().apply { add(i + 1, removeAt(i)) }) } }, enabled = i < order.lastIndex) {
                        Icon(Icons.Rounded.ArrowDownward, stringResource(R.string.move_down), tint = if (i < order.lastIndex) Nx.TextDim else Nx.Line)
                    }
                    NexusSwitch(visible, { v -> scope.launch { c.settings.setCardHidden(card, !v) } })
                }
            }
        }
    }
}

// ---------------------------------------------------------------- Kayıtlar

@Composable
fun LogsScreen(nav: NavHostController) {
    val c = LocalContainer.current
    val logs by remember { c.db.logs().observeRecent(500) }.collectAsStateWithLifecycle(emptyList())
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var confirm by remember { mutableStateOf(false) }

    LazyColumn(contentPadding = bottomInsetPadding(24), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        item {
            ScreenHeader(stringResource(R.string.logs_title), subtitle = stringResource(R.string.logs_subtitle), onBack = { nav.popBackStack() }) {
                IconButton(onClick = {
                    copyToClipboard(context, "NEXUS logs", logs.joinToString("\n") { "${formatLogTime(it.time)} ${it.level} ${it.tag}: ${it.message}" })
                }) { Icon(Icons.Rounded.ContentCopy, stringResource(R.string.copy), tint = Nx.TextDim) }
                IconButton(onClick = { confirm = true }) { Icon(Icons.Rounded.DeleteSweep, stringResource(R.string.clear), tint = Nx.TextDim) }
            }
            Text(stringResource(R.string.logs_privacy), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint, modifier = Modifier.padding(bottom = Space.sm))
        }
        if (logs.isEmpty()) item { EmptyState(Icons.Rounded.Terminal, stringResource(R.string.no_logs), "") }
        items(logs, key = { it.id }) { l ->
            val color = when (l.level) { "ERROR" -> Nx.Red; "WARN" -> Nx.Orange; else -> Nx.TextDim }
            Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                Row {
                    Text(formatLogTime(l.time), style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint)
                    Spacer(Modifier.width(Space.sm))
                    Text(l.level, style = MaterialTheme.typography.labelSmall, color = color)
                    Spacer(Modifier.width(Space.sm))
                    Text(l.tag, style = MaterialTheme.typography.labelSmall, color = Nx.Cyan)
                }
                Text(l.message, style = MaterialTheme.typography.bodySmall, color = Nx.Text, maxLines = 8, overflow = TextOverflow.Ellipsis)
            }
        }
    }
    if (confirm) {
        ConfirmDialog(stringResource(R.string.clear_logs_title), stringResource(R.string.clear_logs_body), stringResource(R.string.clear),
            onConfirm = { scope.launch { c.db.logs().clear() } }, onDismiss = { confirm = false }, danger = true)
    }
}

private fun formatLogTime(t: Long): String = java.text.SimpleDateFormat("dd.MM HH:mm:ss", java.util.Locale.ROOT).format(java.util.Date(t))

fun copyToClipboard(context: Context, label: String, text: String) {
    context.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText(label, text))
    Toast.makeText(context, R.string.copied, Toast.LENGTH_SHORT).show()
}

// ---------------------------------------------------------------- Ekran denetleyici

class InspectorViewModel(private val c: AppContainer) : ViewModel() {
    val snapshot = MutableStateFlow<ScreenSnapshot?>(null)
    val countdown = MutableStateFlow(0)

    /** Kullanıcıya hedef uygulamaya geçmesi için süre tanır, ardından ekranı okur. */
    fun scan(delaySeconds: Int) = viewModelScope.launch {
        for (s in delaySeconds downTo 1) { countdown.value = s; delay(1_000) }
        countdown.value = 0
        val snap = ScreenOps.snapshot()
        snapshot.value = snap
        val msg = if (snap == null) c.context.getString(R.string.inspector_failed) else c.context.getString(R.string.inspector_done, snap.elements.size)
        Toast.makeText(c.context, msg, Toast.LENGTH_SHORT).show()
    }

    fun openAccessibility() = c.permissions.open(NexusPermission.ACCESSIBILITY)
}

@Composable
fun InspectorScreen(nav: NavHostController) {
    val vm = containerViewModel { InspectorViewModel(it) }
    val snap by vm.snapshot.collectAsStateWithLifecycle()
    val countdown by vm.countdown.collectAsStateWithLifecycle()
    val service by AccessibilityBridge.service.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val container = LocalContainer.current

    LazyColumn(contentPadding = bottomInsetPadding(24), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item {
            ScreenHeader(stringResource(R.string.inspector_title), subtitle = stringResource(R.string.inspector_subtitle), onBack = { nav.popBackStack() })
            NeonCard(accent = Nx.Violet) {
                Text(stringResource(R.string.inspector_intro), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                Spacer(Modifier.height(Space.sm))
                if (service == null) {
                    Text(stringResource(R.string.accessibility_required), style = MaterialTheme.typography.bodySmall, color = Nx.Orange)
                    Spacer(Modifier.height(Space.sm))
                    NeonButton(stringResource(R.string.grant_access), { vm.openAccessibility() }, Modifier.fillMaxWidth(), accent = Nx.Orange)
                } else if (countdown > 0) {
                    Text(stringResource(R.string.inspector_countdown, countdown), style = MaterialTheme.typography.titleMedium, color = Nx.Violet)
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                        NeonButton(stringResource(R.string.scan_in_5), { vm.scan(5) }, Modifier.weight(1f), accent = Nx.Violet)
                        NeonButton(stringResource(R.string.scan_now), { vm.scan(0) }, Modifier.weight(1f), accent = Nx.Violet, filled = false)
                    }
                }
            }
        }
        val s = snap
        if (s == null) {
            item { EmptyState(Icons.Rounded.ViewQuilt, stringResource(R.string.no_snapshot), stringResource(R.string.no_snapshot_body)) }
        } else {
            item {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "${s.packageName?.let { container.apps.label(it) } ?: "?"} · ${s.elements.size}",
                        style = MaterialTheme.typography.titleSmall, color = Nx.Text, modifier = Modifier.weight(1f),
                    )
                    IconButton(onClick = {
                        copyToClipboard(context, "NEXUS screen", s.elements.joinToString("\n") { e -> listOfNotNull(e.text, e.description, e.viewId).joinToString(" | ") })
                    }) { Icon(Icons.Rounded.ContentCopy, stringResource(R.string.copy), tint = Nx.TextDim) }
                }
            }
            items(s.elements) { e ->
                NeonCard(
                    accent = if (e.clickable) Nx.Cyan else Nx.Line,
                    onClick = { copyToClipboard(context, "NEXUS", e.text ?: e.description ?: e.viewId.orEmpty()) },
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(Space.sm),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (e.clickable) Icon(Icons.Rounded.TouchApp, null, tint = Nx.Cyan, modifier = Modifier.padding(end = Space.sm))
                        Column(Modifier.weight(1f)) {
                            Text(
                                if (e.password) stringResource(R.string.password_hidden) else e.displayText,
                                style = MaterialTheme.typography.bodySmall, color = Nx.Text, maxLines = 2, overflow = TextOverflow.Ellipsis,
                            )
                            e.viewId?.let { Text(it, style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                        }
                        if (e.editable) Pill(stringResource(R.string.editable), Nx.Violet)
                    }
                }
            }
        }
    }
}
