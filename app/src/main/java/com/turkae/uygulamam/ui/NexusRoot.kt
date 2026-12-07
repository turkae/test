package com.turkae.uygulamam.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.Memory
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Widgets
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.turkae.nexus.core.engine.RunStatus
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.automation.ActiveRun
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.NexusBackground
import com.turkae.uygulamam.ui.components.ScanLoader
import com.turkae.uygulamam.ui.screens.AiSettingsScreen
import com.turkae.uygulamam.ui.screens.AppsScreen
import com.turkae.uygulamam.ui.screens.AutomationEditorScreen
import com.turkae.uygulamam.ui.screens.AutomationsScreen
import com.turkae.uygulamam.ui.screens.CommandScreen
import com.turkae.uygulamam.ui.screens.DashboardScreen
import com.turkae.uygulamam.ui.screens.DeviceScreen
import com.turkae.uygulamam.ui.screens.HistoryScreen
import com.turkae.uygulamam.ui.screens.InspectorScreen
import com.turkae.uygulamam.ui.screens.LayoutScreen
import com.turkae.uygulamam.ui.screens.LogsScreen
import com.turkae.uygulamam.ui.screens.NotificationsScreen
import com.turkae.uygulamam.ui.screens.PermissionsScreen
import com.turkae.uygulamam.ui.screens.SettingsScreen
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space

val LocalContainer = staticCompositionLocalOf<AppContainer> { error("AppContainer sağlanmadı") }

@Composable
inline fun <reified VM : ViewModel> containerViewModel(key: String? = null, crossinline create: (AppContainer) -> VM): VM {
    val container = LocalContainer.current
    return viewModel(key = key, factory = viewModelFactory { initializer { create(container) } })
}

object Routes {
    const val DASHBOARD = "dashboard"
    const val AUTOMATIONS = "automations"
    const val COMMAND = "command"
    const val COMMAND_WITH_QUERY = "command?q={q}"
    const val DEVICE = "device"
    const val SETTINGS = "settings"
    const val EDITOR = "editor/{id}"
    const val HISTORY = "history"
    const val APPS = "apps"
    const val NOTIFICATIONS = "notifications"
    const val PERMISSIONS = "permissions"
    const val INSPECTOR = "inspector"
    const val LOGS = "logs"
    const val AI = "ai"
    const val LAYOUT = "layout"

    fun editor(id: String?) = "editor/${id ?: "new"}"
    fun command(query: String) = "command?q=" + android.net.Uri.encode(query)
}

private data class Tab(val route: String, val label: Int, val icon: ImageVector)

private val tabs = listOf(
    Tab(Routes.DASHBOARD, R.string.tab_dashboard, Icons.Rounded.Dashboard),
    Tab(Routes.AUTOMATIONS, R.string.tab_automations, Icons.Rounded.Widgets),
    Tab(Routes.COMMAND_WITH_QUERY, R.string.tab_command, Icons.Rounded.AutoAwesome),
    Tab(Routes.DEVICE, R.string.tab_device, Icons.Rounded.Memory),
    Tab(Routes.SETTINGS, R.string.tab_settings, Icons.Rounded.Tune),
)

/** Alt çubuk gizliyken içerik, sistem gezinme çubuğunun altında kalmasın. */
@Composable
fun bottomInsetPadding(extra: Int = 96): PaddingValues {
    val nav = WindowInsets.navigationBars.asPaddingValues()
    return PaddingValues(start = Space.screen, end = Space.screen, top = Space.sm, bottom = nav.calculateBottomPadding() + extra.dp)
}

@Composable
fun statusLabel(status: RunStatus): String = stringResource(
    when (status) {
        RunStatus.SUCCESS -> R.string.status_success
        RunStatus.PARTIAL -> R.string.status_partial
        RunStatus.FAILED -> R.string.status_failed
        RunStatus.CANCELLED -> R.string.status_cancelled
    },
)

fun statusColor(status: RunStatus): Color = when (status) {
    RunStatus.SUCCESS -> Nx.Green
    RunStatus.PARTIAL -> Nx.Orange
    RunStatus.FAILED -> Nx.Red
    RunStatus.CANCELLED -> Nx.TextDim
}

fun NavHostController.navigateTab(route: String) = navigate(route) {
    popUpTo(Routes.DASHBOARD) { saveState = true }
    launchSingleTop = true
    restoreState = true
}

@Composable
fun NexusRoot() {
    val nav = rememberNavController()
    val container = LocalContainer.current
    val context = LocalContext.current
    val active by container.runner.active.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val backStack by nav.currentBackStackEntryAsState()
    val route = backStack?.destination?.route
    val showBottom = tabs.any { it.route == route }

    LaunchedEffect(Unit) {
        container.runner.reports.collect { r ->
            val status = context.getString(
                when (r.status) {
                    RunStatus.SUCCESS -> R.string.status_success
                    RunStatus.PARTIAL -> R.string.status_partial
                    RunStatus.FAILED -> R.string.status_failed
                    RunStatus.CANCELLED -> R.string.status_cancelled
                },
            )
            val firstError = r.entries.firstOrNull { it.status == com.turkae.nexus.core.engine.EntryStatus.FAILED }
            snackbar.showSnackbar("${r.automationName} · $status" + (firstError?.let { "\n${it.label}: ${it.detail}" } ?: ""))
        }
    }

    NexusBackground {
        Scaffold(
            containerColor = Color.Transparent,
            contentWindowInsets = WindowInsets(0),
            snackbarHost = {
                SnackbarHost(snackbar) { data ->
                    Snackbar(data, containerColor = Nx.PanelHigh, contentColor = Nx.Text, actionColor = Nx.Cyan)
                }
            },
            bottomBar = {
                if (showBottom) {
                    NavigationBar(containerColor = Nx.Graphite.copy(alpha = 0.97f), tonalElevation = 0.dp) {
                        tabs.forEach { tab ->
                            NavigationBarItem(
                                selected = route == tab.route,
                                onClick = { nav.navigateTab(if (tab.route == Routes.COMMAND_WITH_QUERY) Routes.COMMAND else tab.route) },
                                icon = { Icon(tab.icon, null) },
                                label = { Text(stringResource(tab.label), style = MaterialTheme.typography.labelSmall, maxLines = 1) },
                                colors = NavigationBarItemDefaults.colors(
                                    selectedIconColor = Nx.Cyan,
                                    selectedTextColor = Nx.Cyan,
                                    indicatorColor = Nx.Cyan.copy(alpha = 0.12f),
                                    unselectedIconColor = Nx.TextDim,
                                    unselectedTextColor = Nx.TextFaint,
                                ),
                            )
                        }
                    }
                }
            },
        ) { padding ->
            Box(Modifier.padding(padding)) {
                NavHost(nav, startDestination = Routes.DASHBOARD) {
                    composable(Routes.DASHBOARD) { DashboardScreen(nav) }
                    composable(Routes.AUTOMATIONS) { AutomationsScreen(nav) }
                    composable(
                        Routes.COMMAND_WITH_QUERY,
                        arguments = listOf(navArgument("q") { type = NavType.StringType; nullable = true; defaultValue = null }),
                    ) { entry -> CommandScreen(nav, entry.arguments?.getString("q")) }
                    composable(Routes.DEVICE) { DeviceScreen(nav) }
                    composable(Routes.SETTINGS) { SettingsScreen(nav) }
                    composable(Routes.EDITOR, arguments = listOf(navArgument("id") { type = NavType.StringType })) { entry ->
                        AutomationEditorScreen(nav, entry.arguments?.getString("id")?.takeIf { it != "new" })
                    }
                    composable(Routes.HISTORY) { HistoryScreen(nav) }
                    composable(Routes.APPS) { AppsScreen(nav) }
                    composable(Routes.NOTIFICATIONS) { NotificationsScreen(nav) }
                    composable(Routes.PERMISSIONS) { PermissionsScreen(nav) }
                    composable(Routes.INSPECTOR) { InspectorScreen(nav) }
                    composable(Routes.LOGS) { LogsScreen(nav) }
                    composable(Routes.AI) { AiSettingsScreen(nav) }
                    composable(Routes.LAYOUT) { LayoutScreen(nav) }
                }
                AnimatedVisibility(
                    visible = active != null,
                    modifier = Modifier.align(Alignment.BottomCenter),
                    enter = slideInVertically { it } + fadeIn(),
                    exit = slideOutVertically { it } + fadeOut(),
                ) {
                    active?.let { RunBanner(it, showBottom) }
                }
            }
        }
    }
}

@Composable
private fun RunBanner(run: ActiveRun, bottomBarVisible: Boolean) {
    val container = LocalContainer.current
    val insets = if (bottomBarVisible) 0.dp else WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    NeonCard(
        Modifier.fillMaxWidth().padding(start = Space.md, end = Space.md, bottom = Space.md + insets),
        accent = Nx.Cyan,
        glow = true,
        contentPadding = PaddingValues(horizontal = Space.md, vertical = Space.sm),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            ScanLoader(size = 34.dp)
            Spacer(Modifier.width(Space.md))
            Column(Modifier.weight(1f)) {
                Text(run.name, style = MaterialTheme.typography.titleSmall, color = Nx.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    (if (run.paused) stringResource(R.string.paused) + " · " else "") + "${run.index}/${run.total} · ${run.label}",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (run.paused) Nx.Orange else Nx.Cyan,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            IconButton(onClick = { if (run.paused) container.runner.resume() else container.runner.pause() }) {
                Icon(if (run.paused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause, stringResource(if (run.paused) R.string.resume else R.string.pause), tint = Nx.Text)
            }
            Box(Modifier.size(40.dp).background(Nx.Red.copy(alpha = 0.15f), androidx.compose.foundation.shape.CircleShape), contentAlignment = Alignment.Center) {
                IconButton(onClick = { container.runner.stop() }) {
                    Icon(Icons.Rounded.Stop, stringResource(R.string.action_stop), tint = Nx.Red)
                }
            }
        }
    }
}
