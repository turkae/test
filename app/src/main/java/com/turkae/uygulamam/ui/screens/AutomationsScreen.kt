package com.turkae.uygulamam.ui.screens

import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.Upload
import androidx.compose.material.icons.rounded.Widgets
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FloatingActionButton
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
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.model.Automation
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.logging.NexusLog
import com.turkae.uygulamam.ui.Routes
import com.turkae.uygulamam.ui.components.AccentIcon
import com.turkae.uygulamam.ui.components.ConfirmDialog
import com.turkae.uygulamam.ui.components.EmptyState
import com.turkae.uygulamam.ui.components.NeonButton
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.components.automationIcon
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import com.turkae.uygulamam.ui.theme.color
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AutomationsViewModel(private val c: AppContainer) : ViewModel() {
    val automations = c.automations.automations
    val active = c.runner.active

    fun run(a: Automation) = c.runner.launch(a, RunSource.MANUAL)
    fun favorite(a: Automation) = viewModelScope.launch { c.automations.setFavorite(a.id, !a.favorite) }
    fun duplicate(a: Automation, suffix: String) = viewModelScope.launch { c.automations.duplicate(a.id, suffix) }
    fun move(a: Automation, up: Boolean) = viewModelScope.launch { c.automations.move(a.id, up) }
    fun delete(a: Automation) = viewModelScope.launch { c.automations.delete(a.id) }

    suspend fun exportJson(): String = c.automations.exportAll()

    /** İçe aktarılan otomasyonların tetikleyicileri güvenlik için kapalı gelir. */
    suspend fun importJson(text: String): Result<Int> = runCatching { c.automations.importAll(text) }
        .onFailure { NexusLog.w("Import", "İçe aktarma başarısız: ${it.message}") }
}

@Composable
fun AutomationsScreen(nav: NavHostController) {
    val vm = containerViewModel { AutomationsViewModel(it) }
    val list by vm.automations.collectAsStateWithLifecycle()
    val active by vm.active.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var menu by remember { mutableStateOf(false) }
    var toDelete by remember { mutableStateOf<Automation?>(null) }
    val copySuffix = stringResource(R.string.copy_suffix)

    val exportLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) scope.launch {
            val ok = runCatching {
                val json = vm.exportJson()
                withContext(Dispatchers.IO) {
                    context.contentResolver.openOutputStream(uri)?.use { it.write(json.toByteArray()) } ?: error("stream")
                }
            }.isSuccess
            Toast.makeText(context, if (ok) R.string.export_done else R.string.export_failed, Toast.LENGTH_SHORT).show()
        }
    }
    val importLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            val text = withContext(Dispatchers.IO) {
                runCatching { context.contentResolver.openInputStream(uri)?.use { it.readBytes().decodeToString() } }.getOrNull()
            }
            val result = if (text == null) Result.failure(IllegalStateException()) else vm.importJson(text)
            val msg = result.fold(
                onSuccess = { context.getString(R.string.import_done, it) },
                onFailure = { context.getString(R.string.import_failed) },
            )
            Toast.makeText(context, msg, Toast.LENGTH_LONG).show()
        }
    }

    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(start = Space.screen, end = Space.screen, bottom = 160.dp),
            verticalArrangement = Arrangement.spacedBy(Space.sm),
        ) {
            item {
                ScreenHeader(stringResource(R.string.tab_automations), subtitle = stringResource(R.string.automations_count, list.size)) {
                    IconButton(onClick = { nav.navigate(Routes.HISTORY) }) { Icon(Icons.Rounded.History, stringResource(R.string.history), tint = Nx.TextDim) }
                    Box {
                        IconButton(onClick = { menu = true }) { Icon(Icons.Rounded.MoreVert, null, tint = Nx.TextDim) }
                        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = Nx.PanelHigh) {
                            DropdownMenuItem(
                                text = { Text(stringResource(R.string.export_all)) },
                                leadingIcon = { Icon(Icons.Rounded.Upload, null, tint = Nx.Cyan) },
                                onClick = { menu = false; exportLauncher.launch("nexus-otomasyonlar.json") },
                            )
                            DropdownMenuItem(
                                text = { Text(stringResource(R.string.import_file)) },
                                leadingIcon = { Icon(Icons.Rounded.Download, null, tint = Nx.Cyan) },
                                onClick = { menu = false; importLauncher.launch(arrayOf("application/json", "text/plain", "*/*")) },
                            )
                        }
                    }
                }
            }
            if (list.isEmpty()) {
                item {
                    EmptyState(Icons.Rounded.Widgets, stringResource(R.string.no_automations), stringResource(R.string.no_automations_body)) {
                        NeonButton(stringResource(R.string.new_automation), { nav.navigate(Routes.editor(null)) }, icon = Icons.Rounded.Add)
                    }
                }
            }
            items(list, key = { it.id }) { a ->
                AutomationRow(
                    a = a,
                    running = active?.automationId == a.id,
                    isFirst = a == list.first(),
                    isLast = a == list.last(),
                    onRun = { vm.run(a) },
                    onEdit = { nav.navigate(Routes.editor(a.id)) },
                    onFavorite = { vm.favorite(a) },
                    onDuplicate = { vm.duplicate(a, copySuffix) },
                    onMove = { up -> vm.move(a, up) },
                    onDelete = { toDelete = a },
                )
            }
        }
        FloatingActionButton(
            onClick = { nav.navigate(Routes.editor(null)) },
            containerColor = Nx.Cyan,
            contentColor = Nx.Void,
            modifier = Modifier.align(Alignment.BottomEnd).padding(end = Space.lg, bottom = 104.dp),
        ) { Icon(Icons.Rounded.Add, stringResource(R.string.new_automation)) }
    }

    toDelete?.let { a ->
        ConfirmDialog(
            title = stringResource(R.string.delete_automation_title),
            text = stringResource(R.string.delete_automation_body, a.name),
            confirm = stringResource(R.string.delete),
            onConfirm = { vm.delete(a) },
            onDismiss = { toDelete = null },
            danger = true,
        )
    }
}

@Composable
private fun AutomationRow(
    a: Automation,
    running: Boolean,
    isFirst: Boolean,
    isLast: Boolean,
    onRun: () -> Unit,
    onEdit: () -> Unit,
    onFavorite: () -> Unit,
    onDuplicate: () -> Unit,
    onMove: (Boolean) -> Unit,
    onDelete: () -> Unit,
) {
    val c = a.color.color()
    var menu by remember { mutableStateOf(false) }
    NeonCard(accent = c, glow = running, onClick = onEdit, onLongClick = { menu = true }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AccentIcon(automationIcon(a.icon), c)
            Spacer(Modifier.width(Space.md))
            Column(Modifier.weight(1f)) {
                Text(a.name, style = MaterialTheme.typography.titleMedium, color = Nx.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (a.description.isNotBlank()) {
                    Text(a.description, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
            IconButton(onClick = onFavorite) {
                Icon(if (a.favorite) Icons.Rounded.Star else Icons.Rounded.StarBorder, stringResource(R.string.favorite), tint = if (a.favorite) Nx.Orange else Nx.TextFaint)
            }
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Rounded.MoreVert, null, tint = Nx.TextDim) }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = Nx.PanelHigh) {
                    DropdownMenuItem(text = { Text(stringResource(R.string.edit)) }, leadingIcon = { Icon(Icons.Rounded.Edit, null) }, onClick = { menu = false; onEdit() })
                    DropdownMenuItem(text = { Text(stringResource(R.string.duplicate)) }, leadingIcon = { Icon(Icons.Rounded.ContentCopy, null) }, onClick = { menu = false; onDuplicate() })
                    if (!isFirst) DropdownMenuItem(text = { Text(stringResource(R.string.move_up)) }, leadingIcon = { Icon(Icons.Rounded.ArrowUpward, null) }, onClick = { menu = false; onMove(true) })
                    if (!isLast) DropdownMenuItem(text = { Text(stringResource(R.string.move_down)) }, leadingIcon = { Icon(Icons.Rounded.ArrowDownward, null) }, onClick = { menu = false; onMove(false) })
                    DropdownMenuItem(text = { Text(stringResource(R.string.delete), color = Nx.Red) }, leadingIcon = { Icon(Icons.Rounded.Delete, null, tint = Nx.Red) }, onClick = { menu = false; onDelete() })
                }
            }
        }
        Spacer(Modifier.height(Space.sm))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
            Pill(stringResource(R.string.steps_count, a.steps.count { it.enabled }), Nx.TextDim)
            val activeTriggers = a.triggers.count { it.enabled }
            if (activeTriggers > 0) Pill(stringResource(R.string.triggers_count, activeTriggers), Nx.Violet, icon = Icons.Rounded.Schedule)
            if (running) Pill(stringResource(R.string.running), Nx.Green)
            Spacer(Modifier.weight(1f))
            NeonButton(stringResource(R.string.run), onRun, icon = Icons.Rounded.PlayArrow, accent = c, enabled = !running)
        }
    }
}

@Composable
fun formatTime(millis: Long, pattern: String = "d MMM HH:mm"): String {
    val fmt = remember(pattern) { SimpleDateFormat(pattern, Locale.forLanguageTag("tr")) }
    return fmt.format(Date(millis))
}
