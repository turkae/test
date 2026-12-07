package com.turkae.uygulamam.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.ViewQuilt
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.turkae.nexus.core.model.SettingsPanel
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.device.AppUsage
import com.turkae.uygulamam.device.PowerSource
import com.turkae.uygulamam.device.formatBytes
import com.turkae.uygulamam.ui.Routes
import com.turkae.uygulamam.ui.bottomInsetPadding
import com.turkae.uygulamam.ui.components.InfoRow
import com.turkae.uygulamam.ui.components.LinearMeter
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.RingGauge
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.components.SectionTitle
import com.turkae.uygulamam.ui.components.SettingRow
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space

class DeviceViewModel(val c: AppContainer) : ViewModel() {
    val battery = c.device.battery
    val network = c.device.network
    fun storage() = c.device.storage()
    fun memory() = c.device.memory()
    fun info() = c.device.deviceInfo()
    fun openPanel(p: SettingsPanel) = c.launcher.openSettings(p)
}

@Composable
fun DeviceScreen(nav: NavHostController) {
    val vm = containerViewModel { DeviceViewModel(it) }
    val battery by vm.battery.collectAsStateWithLifecycle()
    val network by vm.network.collectAsStateWithLifecycle()
    val usage by produceState<List<AppUsage>?>(null) { value = if (vm.c.apps.hasUsageAccess()) vm.c.apps.usageToday().take(6) else null }
    val storage = vm.storage()
    val memory = vm.memory()

    LazyColumn(contentPadding = bottomInsetPadding(), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item { ScreenHeader(stringResource(R.string.tab_device), subtitle = stringResource(R.string.device_subtitle)) }
        item {
            NeonCard(accent = Nx.Cyan) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val b = battery
                    val level = b?.level ?: 0
                    RingGauge(level / 100f, if (b?.charging == true) Nx.Green else if (level <= 20) Nx.Red else Nx.Cyan, size = 92.dp) {
                        Text("%$level", style = MaterialTheme.typography.titleLarge, color = Nx.Text)
                    }
                    Spacer(Modifier.width(Space.lg))
                    Column(Modifier.weight(1f)) {
                        InfoRow(stringResource(R.string.state), stringResource(if (b?.charging == true) R.string.charging else R.string.not_charging))
                        InfoRow(stringResource(R.string.power_source), stringResource(
                            when (b?.plugged) { PowerSource.AC -> R.string.power_ac; PowerSource.USB -> R.string.power_usb; PowerSource.WIRELESS -> R.string.power_wireless; else -> R.string.power_battery },
                        ))
                        b?.temperatureC?.let { InfoRow(stringResource(R.string.battery_temp), "%.1f °C".format(it), if (it > 40) Nx.Red else Nx.Text) }
                        b?.voltageMv?.let { InfoRow(stringResource(R.string.voltage), "$it mV") }
                        if (b != null) InfoRow(stringResource(R.string.battery_health), stringResource(if (b.healthy) R.string.health_good else R.string.health_check), if (b.healthy) Nx.Green else Nx.Orange)
                    }
                }
            }
        }
        item {
            SectionTitle(stringResource(R.string.network))
            NeonCard(accent = Nx.Line, onClick = { vm.openPanel(SettingsPanel.INTERNET_PANEL) }) {
                InfoRow(stringResource(R.string.connection), networkLabel(network), if (network.connected) Nx.Green else Nx.Red)
                InfoRow(stringResource(R.string.internet_access), stringResource(if (network.validated) R.string.net_validated else R.string.net_not_validated), if (network.validated) Nx.Green else Nx.Orange)
                InfoRow(stringResource(R.string.metered), stringResource(if (network.metered) R.string.yes else R.string.no))
            }
        }
        item {
            SectionTitle(stringResource(R.string.resources), accent = Nx.Violet)
            NeonCard(accent = Nx.Line) {
                Text("${stringResource(R.string.memory)} · ${formatBytes(memory.availableBytes)} ${stringResource(R.string.free)}", style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                Spacer(Modifier.height(6.dp))
                LinearMeter(memory.usedFraction, if (memory.low) Nx.Red else Nx.Blue)
                Spacer(Modifier.height(Space.md))
                Text("${stringResource(R.string.storage)} · ${formatBytes(storage.freeBytes)} / ${formatBytes(storage.totalBytes)} ${stringResource(R.string.free)}", style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                Spacer(Modifier.height(6.dp))
                LinearMeter(storage.usedFraction, Nx.Violet)
                Spacer(Modifier.height(Space.sm))
                Text(stringResource(R.string.memory_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
            }
        }
        item {
            SectionTitle(stringResource(R.string.usage_today), accent = Nx.Orange)
            NeonCard(accent = Nx.Line, onClick = if (usage == null) ({ nav.navigate(Routes.PERMISSIONS) }) else null) {
                val list = usage
                if (list == null) Text(stringResource(R.string.usage_needs_permission), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                else if (list.isEmpty()) Text(stringResource(R.string.no_usage), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                else {
                    val max = list.maxOf { it.foregroundMs }.coerceAtLeast(1)
                    list.forEach { u ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            AppIcon(u.packageName, 24.dp)
                            Spacer(Modifier.width(Space.sm))
                            Text(u.label, style = MaterialTheme.typography.bodySmall, color = Nx.Text, modifier = Modifier.weight(1f))
                            Text(formatDuration(u.foregroundMs), style = MaterialTheme.typography.labelSmall, color = Nx.Orange)
                        }
                        LinearMeter(u.foregroundMs.toFloat() / max, Nx.Orange)
                        Spacer(Modifier.height(Space.sm))
                    }
                }
            }
        }
        item {
            SectionTitle(stringResource(R.string.tools))
            NeonCard(accent = Nx.Line, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = Space.md, vertical = Space.xs)) {
                val arrow: @Composable () -> Unit = { Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = Nx.TextFaint) }
                SettingRow(stringResource(R.string.apps_title), subtitle = stringResource(R.string.apps_subtitle), icon = Icons.Rounded.Apps, onClick = { nav.navigate(Routes.APPS) }, trailing = arrow)
                SettingRow(stringResource(R.string.notifications_title), subtitle = stringResource(R.string.notifications_subtitle), icon = Icons.Rounded.Notifications, accent = Nx.Pink, onClick = { nav.navigate(Routes.NOTIFICATIONS) }, trailing = arrow)
                SettingRow(stringResource(R.string.inspector_title), subtitle = stringResource(R.string.inspector_subtitle), icon = Icons.Rounded.ViewQuilt, accent = Nx.Violet, onClick = { nav.navigate(Routes.INSPECTOR) }, trailing = arrow)
                SettingRow(stringResource(R.string.permissions_title), subtitle = stringResource(R.string.permissions_subtitle), icon = Icons.Rounded.Security, accent = Nx.Orange, onClick = { nav.navigate(Routes.PERMISSIONS) }, trailing = arrow)
                SettingRow(stringResource(R.string.system_settings), subtitle = stringResource(R.string.system_settings_subtitle), icon = Icons.Rounded.Settings, accent = Nx.TextDim, onClick = { vm.openPanel(SettingsPanel.SETTINGS_HOME) }, trailing = arrow)
            }
        }
        item {
            SectionTitle(stringResource(R.string.device_info))
            NeonCard(accent = Nx.Line) { vm.info().forEach { (label, value) -> InfoRow(stringResource(label), value) } }
        }
    }
}

fun formatDuration(ms: Long): String {
    val m = ms / 60_000
    return if (m >= 60) "${m / 60} sa ${m % 60} dk" else "$m dk"
}
