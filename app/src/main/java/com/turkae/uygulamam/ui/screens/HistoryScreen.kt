package com.turkae.uygulamam.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.History
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavHostController
import com.turkae.nexus.core.engine.EntryStatus
import com.turkae.nexus.core.engine.RunReport
import com.turkae.nexus.core.engine.RunSource
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.ui.bottomInsetPadding
import com.turkae.uygulamam.ui.components.ConfirmDialog
import com.turkae.uygulamam.ui.components.EmptyState
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.components.StatusDot
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.statusColor
import com.turkae.uygulamam.ui.statusLabel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class HistoryViewModel(private val c: AppContainer) : ViewModel() {
    val runs = c.history.observe(200).stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())
    fun clear() = viewModelScope.launch { c.history.clear() }
}

@Composable
fun entryColor(s: EntryStatus): Color = when (s) {
    EntryStatus.SUCCESS -> Nx.Green
    EntryStatus.UNVERIFIED -> Nx.Cyan
    EntryStatus.FAILED -> Nx.Red
    EntryStatus.SKIPPED -> Nx.TextFaint
    EntryStatus.CANCELLED -> Nx.Orange
}

@Composable
fun entryLabel(s: EntryStatus): String = stringResource(
    when (s) {
        EntryStatus.SUCCESS -> R.string.entry_success
        EntryStatus.UNVERIFIED -> R.string.entry_unverified
        EntryStatus.FAILED -> R.string.entry_failed
        EntryStatus.SKIPPED -> R.string.entry_skipped
        EntryStatus.CANCELLED -> R.string.entry_cancelled
    },
)

@Composable
fun sourceLabel(s: RunSource): String = stringResource(
    when (s) {
        RunSource.MANUAL -> R.string.source_manual
        RunSource.COMMAND -> R.string.source_command
        RunSource.TRIGGER -> R.string.source_trigger
        RunSource.SHORTCUT -> R.string.source_shortcut
        RunSource.TILE -> R.string.source_tile
    },
)

@Composable
fun HistoryScreen(nav: NavHostController) {
    val vm = containerViewModel { HistoryViewModel(it) }
    val runs by vm.runs.collectAsStateWithLifecycle()
    var confirmClear by remember { mutableStateOf(false) }

    LazyColumn(contentPadding = bottomInsetPadding(24), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item {
            ScreenHeader(stringResource(R.string.history), subtitle = stringResource(R.string.history_subtitle), onBack = { nav.popBackStack() }) {
                if (runs.isNotEmpty()) IconButton(onClick = { confirmClear = true }) { Icon(Icons.Rounded.DeleteSweep, stringResource(R.string.clear), tint = Nx.TextDim) }
            }
        }
        if (runs.isEmpty()) item { EmptyState(Icons.Rounded.History, stringResource(R.string.no_runs_yet), stringResource(R.string.no_runs_body)) }
        items(runs, key = { it.runId }) { RunCard(it) }
    }

    if (confirmClear) {
        ConfirmDialog(
            stringResource(R.string.clear_history_title), stringResource(R.string.clear_history_body), stringResource(R.string.clear),
            onConfirm = { vm.clear() }, onDismiss = { confirmClear = false }, danger = true,
        )
    }
}

@Composable
fun RunCard(r: RunReport, initiallyExpanded: Boolean = false) {
    var expanded by rememberSaveable(r.runId) { mutableStateOf(initiallyExpanded) }
    NeonCard(accent = statusColor(r.status), onClick = { expanded = !expanded }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            StatusDot(statusColor(r.status))
            Spacer(Modifier.width(Space.sm))
            Column(Modifier.weight(1f)) {
                Text(r.automationName, style = MaterialTheme.typography.titleSmall, color = Nx.Text)
                Text(
                    "${formatTime(r.startedAt, "d MMM HH:mm:ss")} · ${sourceLabel(r.source)} · ${((r.finishedAt - r.startedAt) / 100) / 10.0} sn",
                    style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint,
                )
            }
            Pill(statusLabel(r.status), statusColor(r.status))
        }
        if (expanded) {
            Spacer(Modifier.padding(top = Space.sm))
            if (r.entries.isEmpty()) Text(stringResource(R.string.no_steps_ran), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            r.entries.forEach { e ->
                Row(Modifier.padding(vertical = 4.dp), verticalAlignment = Alignment.Top) {
                    Text(e.path, style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint, modifier = Modifier.width(44.dp))
                    Column(Modifier.weight(1f)) {
                        Text(e.label, style = MaterialTheme.typography.bodySmall, color = Nx.Text)
                        if (e.detail.isNotBlank()) Text(e.detail, style = MaterialTheme.typography.bodySmall, color = entryColor(e.status).copy(alpha = 0.85f))
                    }
                    Text(entryLabel(e.status), style = MaterialTheme.typography.labelSmall, color = entryColor(e.status))
                }
            }
        }
    }
}
