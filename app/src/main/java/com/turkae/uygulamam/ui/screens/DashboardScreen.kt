package com.turkae.uygulamam.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Bluetooth
import androidx.compose.material.icons.rounded.BrightnessMedium
import androidx.compose.material.icons.rounded.DoNotDisturbOn
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.FlashlightOn
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.ScreenRotation
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Vibration
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Widgets
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavHostController
import com.turkae.nexus.core.engine.RunReport
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.DndMode
import com.turkae.nexus.core.model.RingerMode
import com.turkae.nexus.core.model.SettingsPanel
import com.turkae.nexus.core.model.VolumeStream
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.data.DashboardCard
import com.turkae.uygulamam.data.NexusSettings
import com.turkae.uygulamam.data.db.AppNotificationCount
import com.turkae.uygulamam.device.BatteryInfo
import com.turkae.uygulamam.device.MemoryStatus
import com.turkae.uygulamam.device.NetType
import com.turkae.uygulamam.device.NetworkStatus
import com.turkae.uygulamam.device.StorageInfo
import com.turkae.uygulamam.device.formatBytes
import com.turkae.uygulamam.permissions.NexusPermission
import com.turkae.uygulamam.ui.Routes
import com.turkae.uygulamam.ui.components.AccentIcon
import com.turkae.uygulamam.ui.components.ControlTile
import com.turkae.uygulamam.ui.components.LevelSlider
import com.turkae.uygulamam.ui.components.LinearMeter
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.RingGauge
import com.turkae.uygulamam.ui.components.SectionTitle
import com.turkae.uygulamam.ui.components.StatusDot
import com.turkae.uygulamam.ui.components.automationIcon
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.navigateTab
import com.turkae.uygulamam.ui.statusColor
import com.turkae.uygulamam.ui.statusLabel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import com.turkae.uygulamam.ui.theme.color
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class LiveLevels(
    val memory: MemoryStatus,
    val storage: StorageInfo,
    val mediaVolume: Int,
    val brightness: Int,
    val canWrite: Boolean,
    val dnd: DndMode,
    val ringer: RingerMode,
    val autoRotate: Boolean,
    val now: Long,
)

class DashboardViewModel(private val c: AppContainer) : ViewModel() {
    val battery: StateFlow<BatteryInfo?> = c.device.battery
    val network: StateFlow<NetworkStatus> = c.device.network
    val settings: StateFlow<NexusSettings> = c.settings.settings
    val permissions = c.permissions.state
    val torch = c.system.torchOn
    val favorites: StateFlow<List<Automation>> = c.automations.automations
        .map { list -> list.filter { it.favorite } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val recent: StateFlow<List<RunReport>> = c.history.observe(5)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    val notificationCounts: StateFlow<List<AppNotificationCount>> = c.notificationsRepo.observeCounts()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private fun readLevels() = LiveLevels(
        memory = c.device.memory(),
        storage = c.device.storage(),
        mediaVolume = c.system.volumePercent(VolumeStream.MEDIA),
        brightness = c.system.brightnessPercent(),
        canWrite = c.system.canWriteSettings(),
        dnd = c.system.dndMode(),
        ringer = c.system.ringerMode(),
        autoRotate = c.system.autoRotate(),
        now = System.currentTimeMillis(),
    )

    /** Saniyelik saat; bellek/depolama/ses gibi değerler her 3 saniyede bir okunur. Ekran görünmüyorsa durur. */
    val levels: StateFlow<LiveLevels> = flow {
        var tick = 0
        var cached = readLevels()
        while (true) {
            if (tick % 3 == 0) cached = readLevels()
            emit(cached.copy(now = System.currentTimeMillis()))
            tick++
            delay(1_000)
        }
    }.flowOn(Dispatchers.Default).stateIn(viewModelScope, SharingStarted.WhileSubscribed(2_000), readLevels())

    fun run(a: Automation) = c.runner.launch(a, RunSource.MANUAL)
    fun toggleTorch() = c.system.setTorch(!c.system.torchOn.value)
    fun setVolume(p: Int) = c.system.setVolume(VolumeStream.MEDIA, p)
    fun setBrightness(p: Int) = c.system.setBrightness(p)
    fun toggleDnd(): Boolean {
        if (!c.system.hasDndAccess()) return false
        c.system.setDnd(if (c.system.dndMode() == DndMode.OFF) DndMode.PRIORITY else DndMode.OFF)
        return true
    }
    fun cycleRinger() {
        val next = when (c.system.ringerMode()) {
            RingerMode.NORMAL -> RingerMode.VIBRATE
            RingerMode.VIBRATE -> if (c.system.hasDndAccess()) RingerMode.SILENT else RingerMode.NORMAL
            RingerMode.SILENT -> RingerMode.NORMAL
        }
        c.system.setRingerMode(next)
    }
    fun toggleRotate(): Boolean {
        if (!c.system.canWriteSettings()) return false
        c.system.setAutoRotate(!c.system.autoRotate())
        return true
    }
    fun openPanel(p: SettingsPanel) = c.launcher.openSettings(p)
    fun openPermission(p: NexusPermission) = c.permissions.open(p)
    fun refreshPermissions() = c.permissions.refresh()
}

@Composable
fun DashboardScreen(nav: NavHostController) {
    val vm = containerViewModel { DashboardViewModel(it) }
    val settings by vm.settings.collectAsStateWithLifecycle()
    val battery by vm.battery.collectAsStateWithLifecycle()
    val network by vm.network.collectAsStateWithLifecycle()
    val levels by vm.levels.collectAsStateWithLifecycle()
    val perms by vm.permissions.collectAsStateWithLifecycle()
    val torch by vm.torch.collectAsStateWithLifecycle()
    val favorites by vm.favorites.collectAsStateWithLifecycle()
    val recent by vm.recent.collectAsStateWithLifecycle()
    val notifCounts by vm.notificationCounts.collectAsStateWithLifecycle()

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { vm.refreshPermissions() }

    LazyColumn(
        contentPadding = PaddingValues(start = Space.screen, end = Space.screen, bottom = 120.dp),
        verticalArrangement = Arrangement.spacedBy(Space.md),
    ) {
        item {
            Row(Modifier.fillMaxWidth().statusBarsPadding().padding(top = Space.md), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.dashboard_kicker), style = MaterialTheme.typography.labelSmall, color = Nx.Cyan)
                    Text(stringResource(R.string.app_name), style = MaterialTheme.typography.displaySmall, color = Nx.Text)
                }
                IconButton(onClick = { nav.navigate(Routes.LAYOUT) }) { Icon(Icons.Rounded.Edit, stringResource(R.string.customize), tint = Nx.TextDim) }
            }
        }
        settings.visibleCards.forEach { card ->
            item(key = card.name) {
                when (card) {
                    DashboardCard.STATUS -> StatusCard(battery, network, levels.now)
                    DashboardCard.QUICK_CONTROLS -> QuickControls(vm, levels, torch, perms, nav)
                    DashboardCard.COMMAND -> CommandCard(nav)
                    DashboardCard.FAVORITES -> FavoritesCard(favorites, vm::run, nav)
                    DashboardCard.RECENT_RUNS -> RecentRunsCard(recent, nav)
                    DashboardCard.HEALTH -> HealthCard(levels, battery)
                    DashboardCard.PERMISSIONS -> PermissionsCard(perms, nav)
                    DashboardCard.NOTIFICATIONS -> NotificationsCard(notifCounts, perms[NexusPermission.NOTIFICATION_LISTENER] == true, nav)
                }
            }
        }
    }
}

@Composable
private fun StatusCard(battery: BatteryInfo?, network: NetworkStatus, now: Long) {
    val time = remember { SimpleDateFormat("HH:mm:ss", Locale.forLanguageTag("tr")) }
    val date = remember { SimpleDateFormat("d MMMM EEEE", Locale.forLanguageTag("tr")) }
    val level = battery?.level ?: 0
    val batteryColor = when {
        battery?.charging == true -> Nx.Green
        level <= 15 -> Nx.Red
        level <= 30 -> Nx.Orange
        else -> Nx.Cyan
    }
    NeonCard(accent = Nx.Cyan, glow = true) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(time.format(Date(now)), style = MaterialTheme.typography.displaySmall, color = Nx.Text)
                Text(date.format(Date(now)), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                Spacer(Modifier.height(Space.md))
                Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                    val netColor = if (network.connected && network.validated) Nx.Green else if (network.connected) Nx.Orange else Nx.Red
                    Pill(networkLabel(network), netColor, icon = Icons.Rounded.Wifi)
                    if (battery?.charging == true) Pill(stringResource(R.string.charging), Nx.Green)
                }
            }
            RingGauge(level / 100f, batteryColor, size = 104.dp) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("$level", style = MaterialTheme.typography.headlineMedium, color = Nx.Text)
                    Text(stringResource(R.string.battery_short), style = MaterialTheme.typography.labelSmall, color = batteryColor)
                }
            }
        }
    }
}

@Composable
fun networkLabel(n: NetworkStatus): String = stringResource(
    when {
        !n.connected -> R.string.net_none
        n.type == NetType.WIFI -> R.string.net_wifi
        n.type == NetType.CELLULAR -> R.string.net_cellular
        n.type == NetType.ETHERNET -> R.string.net_ethernet
        n.type == NetType.VPN -> R.string.net_vpn
        else -> R.string.net_other
    },
)

@Composable
private fun QuickControls(
    vm: DashboardViewModel,
    levels: LiveLevels,
    torch: Boolean,
    perms: Map<NexusPermission, Boolean>,
    nav: NavHostController,
) {
    var volume by remember { mutableFloatStateOf(levels.mediaVolume / 100f) }
    var brightness by remember { mutableFloatStateOf(levels.brightness / 100f) }
    var volumeDragging by remember { mutableStateOf(false) }
    var brightDragging by remember { mutableStateOf(false) }
    if (!volumeDragging) volume = levels.mediaVolume / 100f
    if (!brightDragging) brightness = levels.brightness / 100f

    Column {
        SectionTitle(stringResource(R.string.card_quick_controls))
        Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
            ControlTile(Icons.Rounded.FlashlightOn, stringResource(R.string.ctl_torch), stringResource(if (torch) R.string.on else R.string.off), torch, Modifier.weight(1f)) { vm.toggleTorch() }
            val dndOn = levels.dnd != DndMode.OFF
            ControlTile(
                Icons.Rounded.DoNotDisturbOn, stringResource(R.string.ctl_dnd),
                if (perms[NexusPermission.DND_ACCESS] == true) stringResource(if (dndOn) R.string.on else R.string.off) else stringResource(R.string.needs_permission),
                dndOn, Modifier.weight(1f), accent = Nx.Violet,
                onLongClick = { vm.openPanel(SettingsPanel.DND) },
            ) { if (!vm.toggleDnd()) vm.openPermission(NexusPermission.DND_ACCESS) }
            ControlTile(
                Icons.Rounded.Vibration, stringResource(R.string.ctl_ringer),
                stringResource(when (levels.ringer) { RingerMode.NORMAL -> R.string.ringer_normal; RingerMode.VIBRATE -> R.string.ringer_vibrate; RingerMode.SILENT -> R.string.ringer_silent }),
                levels.ringer != RingerMode.NORMAL, Modifier.weight(1f), accent = Nx.Orange,
                onLongClick = { vm.openPanel(SettingsPanel.SOUND) },
            ) { vm.cycleRinger() }
        }
        Spacer(Modifier.height(Space.sm))
        Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
            ControlTile(Icons.Rounded.Wifi, stringResource(R.string.panel_wifi), stringResource(R.string.open_panel), false, Modifier.weight(1f), accent = Nx.Blue) { vm.openPanel(SettingsPanel.WIFI) }
            ControlTile(Icons.Rounded.Bluetooth, stringResource(R.string.panel_bluetooth), stringResource(R.string.open_panel), false, Modifier.weight(1f), accent = Nx.Blue) { vm.openPanel(SettingsPanel.BLUETOOTH) }
            ControlTile(
                Icons.Rounded.ScreenRotation, stringResource(R.string.ctl_rotate),
                if (levels.canWrite) stringResource(if (levels.autoRotate) R.string.on else R.string.off) else stringResource(R.string.needs_permission),
                levels.autoRotate, Modifier.weight(1f),
            ) { if (!vm.toggleRotate()) vm.openPermission(NexusPermission.WRITE_SETTINGS) }
        }
        Spacer(Modifier.height(Space.sm))
        NeonCard(accent = Nx.Line) {
            LevelSlider(
                Icons.Rounded.VolumeUp, stringResource(R.string.media_volume), volume,
                onValueChange = { volumeDragging = true; volume = it; vm.setVolume((it * 100).toInt()) },
                onValueChangeFinished = { volumeDragging = false },
            )
            LevelSlider(
                Icons.Rounded.BrightnessMedium,
                if (levels.canWrite) stringResource(R.string.brightness) else stringResource(R.string.brightness_needs_permission),
                brightness,
                enabled = levels.canWrite,
                accent = Nx.Violet,
                onValueChange = { brightDragging = true; brightness = it },
                onValueChangeFinished = { brightDragging = false; vm.setBrightness((brightness * 100).toInt()) },
            )
            if (!levels.canWrite) {
                Text(
                    stringResource(R.string.grant_write_settings),
                    style = MaterialTheme.typography.labelMedium, color = Nx.Cyan,
                    modifier = Modifier.clickable { vm.openPermission(NexusPermission.WRITE_SETTINGS) }.padding(vertical = Space.xs),
                )
            }
        }
    }
}

@Composable
private fun CommandCard(nav: NavHostController) {
    var text by rememberSaveable { mutableStateOf("") }
    val submit = {
        if (text.isNotBlank()) {
            nav.navigate(Routes.command(text.trim())) { launchSingleTop = true }
            text = ""
        }
    }
    Column {
        SectionTitle(stringResource(R.string.card_command), accent = Nx.Violet)
        OutlinedTextField(
            value = text,
            onValueChange = { text = it },
            modifier = Modifier.fillMaxWidth(),
            placeholder = { Text(stringResource(R.string.command_placeholder), color = Nx.TextFaint) },
            singleLine = true,
            shape = RoundedCornerShape(16.dp),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
            keyboardActions = KeyboardActions(onSend = { submit() }),
            trailingIcon = { IconButton(onClick = submit) { Icon(Icons.AutoMirrored.Rounded.Send, stringResource(R.string.send), tint = Nx.Violet) } },
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = Nx.Violet, unfocusedBorderColor = Nx.Line,
                focusedContainerColor = Nx.Panel, unfocusedContainerColor = Nx.Panel,
            ),
        )
    }
}

@Composable
private fun FavoritesCard(favorites: List<Automation>, run: (Automation) -> Unit, nav: NavHostController) {
    Column {
        SectionTitle(stringResource(R.string.card_favorites)) {
            Text(stringResource(R.string.see_all), style = MaterialTheme.typography.labelMedium, color = Nx.Cyan,
                modifier = Modifier.clickable { nav.navigateTab(Routes.AUTOMATIONS) })
        }
        if (favorites.isEmpty()) {
            NeonCard(accent = Nx.Line, onClick = { nav.navigateTab(Routes.AUTOMATIONS) }) {
                Text(stringResource(R.string.no_favorites), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
        } else {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                items(favorites, key = { it.id }) { a ->
                    val c = a.color.color()
                    NeonCard(Modifier.width(156.dp), accent = c, onClick = { run(a) }, onLongClick = { nav.navigate(Routes.editor(a.id)) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            AccentIcon(automationIcon(a.icon), c, size = 36.dp)
                            Spacer(Modifier.weight(1f))
                            Icon(Icons.Rounded.PlayArrow, null, tint = c)
                        }
                        Spacer(Modifier.height(Space.sm))
                        Text(a.name, style = MaterialTheme.typography.titleSmall, color = Nx.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(stringResource(R.string.steps_count, a.steps.count { it.enabled }), style = MaterialTheme.typography.labelSmall, color = Nx.TextDim)
                    }
                }
            }
        }
    }
}

@Composable
private fun RecentRunsCard(recent: List<RunReport>, nav: NavHostController) {
    val fmt = remember { SimpleDateFormat("HH:mm", Locale.forLanguageTag("tr")) }
    Column {
        SectionTitle(stringResource(R.string.card_recent)) {
            Icon(Icons.Rounded.History, null, tint = Nx.Cyan, modifier = Modifier.size(18.dp).clickable { nav.navigate(Routes.HISTORY) })
        }
        NeonCard(accent = Nx.Line, onClick = { nav.navigate(Routes.HISTORY) }) {
            if (recent.isEmpty()) {
                Text(stringResource(R.string.no_runs_yet), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
            recent.forEach { r ->
                Row(Modifier.padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                    StatusDot(statusColor(r.status))
                    Spacer(Modifier.width(Space.sm))
                    Text(r.automationName, style = MaterialTheme.typography.bodyMedium, color = Nx.Text, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(statusLabel(r.status), style = MaterialTheme.typography.labelSmall, color = statusColor(r.status))
                    Spacer(Modifier.width(Space.sm))
                    Text(fmt.format(Date(r.startedAt)), style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint)
                }
            }
        }
    }
}

@Composable
private fun HealthCard(levels: LiveLevels, battery: BatteryInfo?) {
    Column {
        SectionTitle(stringResource(R.string.card_health), accent = Nx.Green)
        NeonCard(accent = Nx.Line) {
            val mem = levels.memory
            MeterRow(stringResource(R.string.memory), "${formatBytes(mem.availableBytes)} / ${formatBytes(mem.totalBytes)}", mem.usedFraction, if (mem.low) Nx.Red else Nx.Blue)
            Spacer(Modifier.height(Space.md))
            val st = levels.storage
            MeterRow(stringResource(R.string.storage), "${formatBytes(st.freeBytes)} / ${formatBytes(st.totalBytes)}", st.usedFraction, if (st.usedFraction > 0.9f) Nx.Orange else Nx.Violet)
            battery?.temperatureC?.let { t ->
                Spacer(Modifier.height(Space.md))
                MeterRow(stringResource(R.string.battery_temp), "%.1f °C".format(t), (t / 50f).coerceIn(0f, 1f), if (t > 40) Nx.Red else Nx.Green)
            }
        }
    }
}

@Composable
private fun MeterRow(label: String, value: String, fraction: Float, color: androidx.compose.ui.graphics.Color) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim, modifier = Modifier.weight(1f))
        Text(value, style = MaterialTheme.typography.labelMedium, color = Nx.Text)
    }
    Spacer(Modifier.height(6.dp))
    LinearMeter(fraction, color)
}

@Composable
private fun PermissionsCard(perms: Map<NexusPermission, Boolean>, nav: NavHostController) {
    val essential = NexusPermission.entries.filter { it.essential }
    val missing = essential.filter { perms[it] != true }
    Column {
        SectionTitle(stringResource(R.string.card_permissions), accent = if (missing.isEmpty()) Nx.Green else Nx.Orange)
        NeonCard(accent = if (missing.isEmpty()) Nx.Green else Nx.Orange, onClick = { nav.navigate(Routes.PERMISSIONS) }) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                AccentIcon(Icons.Rounded.Security, if (missing.isEmpty()) Nx.Green else Nx.Orange)
                Spacer(Modifier.width(Space.md))
                Column(Modifier.weight(1f)) {
                    Text(
                        stringResource(R.string.permissions_ratio, essential.size - missing.size, essential.size),
                        style = MaterialTheme.typography.titleSmall, color = Nx.Text,
                    )
                    Text(
                        if (missing.isEmpty()) stringResource(R.string.permissions_all_good)
                        else missing.joinToString(", ") { p -> nav.context.getString(p.title) },
                        style = MaterialTheme.typography.bodySmall, color = Nx.TextDim, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@Composable
private fun NotificationsCard(counts: List<AppNotificationCount>, enabled: Boolean, nav: NavHostController) {
    Column {
        SectionTitle(stringResource(R.string.card_notifications), accent = Nx.Pink)
        NeonCard(accent = Nx.Line, onClick = { nav.navigate(Routes.NOTIFICATIONS) }) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                AccentIcon(Icons.Rounded.Notifications, Nx.Pink)
                Spacer(Modifier.width(Space.md))
                Column(Modifier.weight(1f)) {
                    if (!enabled) {
                        Text(stringResource(R.string.notifications_disabled), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                    } else {
                        Text(stringResource(R.string.notifications_total, counts.sumOf { it.count }), style = MaterialTheme.typography.titleSmall, color = Nx.Text)
                        Text(counts.take(3).joinToString(" · ") { "${it.appLabel} ${it.count}" }, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                Icon(Icons.Rounded.Widgets, null, tint = Nx.TextFaint)
            }
        }
    }
}
