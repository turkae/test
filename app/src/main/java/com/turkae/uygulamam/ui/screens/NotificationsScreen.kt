package com.turkae.uygulamam.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.NotificationsOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavHostController
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.permissions.NexusPermission
import com.turkae.uygulamam.ui.bottomInsetPadding
import com.turkae.uygulamam.ui.components.ConfirmDialog
import com.turkae.uygulamam.ui.components.EmptyState
import com.turkae.uygulamam.ui.components.NeonButton
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.NexusSwitch
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.components.SectionTitle
import com.turkae.uygulamam.ui.components.SettingRow
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class NotificationsViewModel(private val c: AppContainer) : ViewModel() {
    val items = c.notificationsRepo.observeRecent(300).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val counts = c.notificationsRepo.observeCounts().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val settings = c.settings.settings
    val permissions = c.permissions.state

    fun clear() = viewModelScope.launch { c.notificationsRepo.clear() }
    fun clearPackage(pkg: String) = viewModelScope.launch { c.notificationsRepo.clearPackage(pkg) }
    fun setCapture(v: Boolean) = viewModelScope.launch { c.settings.setNotificationCapture(v) }
    fun setStoreContent(v: Boolean) = viewModelScope.launch { c.settings.setNotificationStoreContent(v) }
    fun setRetention(d: Int) = viewModelScope.launch { c.settings.setNotificationRetention(d) }
    fun grant() = c.permissions.open(NexusPermission.NOTIFICATION_LISTENER)
    fun refresh() = c.permissions.refresh()
}

@Composable
fun NotificationsScreen(nav: NavHostController) {
    val vm = containerViewModel { NotificationsViewModel(it) }
    val items by vm.items.collectAsStateWithLifecycle()
    val counts by vm.counts.collectAsStateWithLifecycle()
    val settings by vm.settings.collectAsStateWithLifecycle()
    val perms by vm.permissions.collectAsStateWithLifecycle()
    var filter by remember { mutableStateOf<String?>(null) }
    var confirmClear by remember { mutableStateOf(false) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { vm.refresh() }
    val granted = perms[NexusPermission.NOTIFICATION_LISTENER] == true

    LazyColumn(contentPadding = bottomInsetPadding(24), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item {
            ScreenHeader(stringResource(R.string.notifications_title), subtitle = stringResource(R.string.notifications_subtitle), onBack = { nav.popBackStack() }) {
                if (items.isNotEmpty()) IconButton(onClick = { confirmClear = true }) { Icon(Icons.Rounded.DeleteSweep, stringResource(R.string.clear), tint = Nx.TextDim) }
            }
        }
        item {
            NeonCard(accent = Nx.Pink) {
                Text(stringResource(R.string.privacy_title), style = MaterialTheme.typography.titleSmall, color = Nx.Pink)
                Text(stringResource(R.string.notif_privacy_body), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                if (!granted) {
                    Spacer(Modifier.width(Space.sm))
                    NeonButton(stringResource(R.string.grant_access), { vm.grant() }, accent = Nx.Pink, modifier = Modifier.padding(top = Space.sm))
                }
            }
        }
        item {
            NeonCard(accent = Nx.Line, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = Space.md, vertical = Space.xs)) {
                SettingRow(stringResource(R.string.notif_capture), subtitle = stringResource(R.string.notif_capture_desc)) {
                    NexusSwitch(settings.notificationCapture, { vm.setCapture(it) })
                }
                SettingRow(stringResource(R.string.notif_store_content), subtitle = stringResource(R.string.notif_store_content_desc)) {
                    NexusSwitch(settings.notificationStoreContent, { vm.setStoreContent(it) })
                }
                Text(stringResource(R.string.retention_days), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim, modifier = Modifier.padding(top = Space.sm))
                ChoiceChips(listOf(1, 3, 7, 30), settings.notificationRetentionDays, { stringResource(R.string.n_days, it) }, { vm.setRetention(it) }, accent = Nx.Pink)
            }
        }
        if (counts.isNotEmpty()) {
            item {
                SectionTitle(stringResource(R.string.by_app), accent = Nx.Pink)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                    items(counts, key = { it.packageName }) { c ->
                        val sel = filter == c.packageName
                        NeonCard(accent = if (sel) Nx.Pink else Nx.Line, onClick = { filter = if (sel) null else c.packageName }, onLongClick = { vm.clearPackage(c.packageName) },
                            contentPadding = androidx.compose.foundation.layout.PaddingValues(Space.sm)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                AppIcon(c.packageName, 24.dp)
                                Spacer(Modifier.width(Space.sm))
                                Text(c.appLabel, style = MaterialTheme.typography.bodySmall, color = Nx.Text)
                                Spacer(Modifier.width(Space.sm))
                                Pill("${c.count}", Nx.Pink)
                            }
                        }
                    }
                }
            }
        }
        val shown = if (filter == null) items else items.filter { it.packageName == filter }
        if (shown.isEmpty()) {
            item { EmptyState(Icons.Rounded.NotificationsOff, stringResource(R.string.no_notifications), stringResource(if (granted) R.string.no_notifications_body else R.string.notifications_disabled)) }
        }
        items(shown, key = { it.id }) { n ->
            NeonCard(accent = Nx.Line, contentPadding = androidx.compose.foundation.layout.PaddingValues(Space.md)) {
                Row(verticalAlignment = Alignment.Top) {
                    AppIcon(n.packageName, 28.dp)
                    Spacer(Modifier.width(Space.md))
                    Column(Modifier.weight(1f)) {
                        Row {
                            Text(n.appLabel, style = MaterialTheme.typography.labelMedium, color = Nx.Pink, modifier = Modifier.weight(1f))
                            Text(formatTime(n.postedAt), style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint)
                        }
                        if (n.title != null) Text(n.title, style = MaterialTheme.typography.bodyMedium, color = Nx.Text)
                        if (n.text != null) Text(n.text, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim, maxLines = 4)
                        if (n.title == null && n.text == null) Text(stringResource(R.string.content_not_stored), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
                    }
                }
            }
        }
    }

    if (confirmClear) {
        ConfirmDialog(
            stringResource(R.string.clear_notifications_title), stringResource(R.string.clear_notifications_body), stringResource(R.string.clear),
            onConfirm = { vm.clear() }, onDismiss = { confirmClear = false }, danger = true,
        )
    }
}
