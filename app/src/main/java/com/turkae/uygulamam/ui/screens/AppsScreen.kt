package com.turkae.uygulamam.ui.screens

import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Launch
import androidx.compose.material.icons.rounded.Refresh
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavHostController
import com.turkae.nexus.core.command.TurkishText
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.device.AppUsage
import com.turkae.uygulamam.device.InstalledApp
import com.turkae.uygulamam.ui.bottomInsetPadding
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScanLoader
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.components.SectionTitle
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

class AppsViewModel(private val c: AppContainer) : ViewModel() {
    val apps = MutableStateFlow<List<InstalledApp>?>(null)
    val recent = MutableStateFlow<List<AppUsage>>(emptyList())
    val hasUsage get() = c.apps.hasUsageAccess()

    init { load(false) }

    fun load(force: Boolean) = viewModelScope.launch {
        apps.value = c.apps.launchableApps(force)
        recent.value = if (c.apps.hasUsageAccess()) c.apps.recentApps(8) else emptyList()
    }

    fun open(pkg: String) {
        c.apps.launchIntent(pkg)?.let { c.launcher.start(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    fun details(pkg: String) = c.launcher.openAppDetails(pkg)
}

@Composable
fun AppsScreen(nav: NavHostController) {
    val vm = containerViewModel { AppsViewModel(it) }
    val apps by vm.apps.collectAsStateWithLifecycle()
    val recent by vm.recent.collectAsStateWithLifecycle()
    var query by remember { mutableStateOf("") }

    LazyColumn(contentPadding = bottomInsetPadding(24), verticalArrangement = Arrangement.spacedBy(Space.xs)) {
        item {
            ScreenHeader(stringResource(R.string.apps_title), subtitle = apps?.let { stringResource(R.string.apps_count, it.size) }, onBack = { nav.popBackStack() }) {
                IconButton(onClick = { vm.load(true) }) { Icon(Icons.Rounded.Refresh, stringResource(R.string.refresh), tint = Nx.TextDim) }
            }
            NexusField(query, { query = it }, stringResource(R.string.search))
            NeonCard(accent = Nx.Line, modifier = Modifier.padding(top = Space.sm)) {
                Text(stringResource(R.string.apps_limits_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
        }
        if (recent.isNotEmpty() && query.isBlank()) {
            item { SectionTitle(stringResource(R.string.recent_apps), accent = Nx.Orange) }
            items(recent, key = { "r-" + it.packageName }) { u -> AppRow(u.packageName, u.label, formatDuration(u.foregroundMs), vm) }
        }
        val list = apps
        if (list == null) {
            item { Row(Modifier.padding(Space.xl)) { ScanLoader() } }
        } else {
            val q = TurkishText.normalize(query)
            val filtered = if (q.isBlank()) list else list.filter { TurkishText.normalize(it.label).contains(q) || it.packageName.contains(q) }
            item { SectionTitle(stringResource(R.string.all_apps)) }
            items(filtered, key = { it.packageName }) { a -> AppRow(a.packageName, a.label, if (a.system) stringResource(R.string.system_app) else null, vm) }
        }
    }
}

@Composable
private fun AppRow(pkg: String, label: String, badge: String?, vm: AppsViewModel) {
    NeonCard(accent = Nx.Line, onClick = { vm.open(pkg) }, onLongClick = { vm.details(pkg) }, contentPadding = androidx.compose.foundation.layout.PaddingValues(Space.sm)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AppIcon(pkg, 36.dp)
            Spacer(Modifier.width(Space.md))
            Column(Modifier.weight(1f)) {
                Text(label, style = MaterialTheme.typography.bodyMedium, color = Nx.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(pkg, style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (badge != null) Pill(badge, Nx.TextDim)
            IconButton(onClick = { vm.details(pkg) }) { Icon(Icons.Rounded.Info, stringResource(R.string.app_info), tint = Nx.TextDim) }
            IconButton(onClick = { vm.open(pkg) }) { Icon(Icons.Rounded.Launch, stringResource(R.string.open), tint = Nx.Cyan) }
        }
    }
}
