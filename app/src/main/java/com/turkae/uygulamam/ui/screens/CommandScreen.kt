package com.turkae.uygulamam.ui.screens

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Done
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material3.TextButton
import androidx.compose.ui.draw.clip
import com.turkae.nexus.core.engine.EntryStatus
import com.turkae.nexus.core.engine.RunReport
import com.turkae.nexus.core.engine.RunStatus
import com.turkae.uygulamam.permissions.LOCATION_PERMISSIONS
import com.turkae.uygulamam.permissions.NexusPermission
import com.turkae.uygulamam.permissions.hasLocation
import kotlinx.coroutines.flow.update
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.Error
import androidx.compose.material.icons.rounded.HelpOutline
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavHostController
import com.turkae.nexus.core.engine.PlanValidator
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.model.Automation
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.ai.CommandAnalysis
import com.turkae.uygulamam.ai.PlanSource
import com.turkae.uygulamam.automation.StepType
import com.turkae.uygulamam.data.newId
import com.turkae.uygulamam.logging.NexusLog
import com.turkae.uygulamam.ui.LocalContainer
import com.turkae.uygulamam.ui.Routes
import com.turkae.uygulamam.ui.components.AccentIcon
import com.turkae.uygulamam.ui.components.ConfirmDialog
import com.turkae.uygulamam.ui.components.NeonButton
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScanLoader
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.components.SectionTitle
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** Sohbetteki bir komut: kullanıcının yazdığı, NEXUS'un yanıtı/planı ve çalıştırma sonucu. */
data class ChatTurn(
    val id: String,
    val command: String,
    val loading: Boolean = true,
    val analysis: CommandAnalysis? = null,
    val running: Boolean = false,
    val report: RunReport? = null,
    val stopped: Boolean = false,
)

data class CommandUiState(
    val turns: List<ChatTurn> = emptyList(),
    val aiAvailable: Boolean = false,
) {
    val busy: Boolean get() = turns.any { it.loading || it.running }
}

class CommandViewModel(private val c: AppContainer) : ViewModel() {
    private val _state = MutableStateFlow(CommandUiState())
    val state: StateFlow<CommandUiState> = _state
    private var lastQuery: String? = null

    init { refreshAi() }

    fun refreshAi() = viewModelScope.launch { _state.update { it.copy(aiAvailable = c.commands.aiAvailable()) } }

    private fun update(id: String, f: (ChatTurn) -> ChatTurn) =
        _state.update { st -> st.copy(turns = st.turns.map { if (it.id == id) f(it) else it }) }

    private fun turn(id: String): ChatTurn? = _state.value.turns.firstOrNull { it.id == id }

    fun send(command: String, forceAi: Boolean = false) {
        val text = command.trim()
        if (text.isBlank() || _state.value.turns.any { it.loading }) return
        lastQuery = text
        // Takip soruları için önceki komutlar ve yanıtlar (cihazdan okunan sonuçlar, ör. konum, yapay zekâya gönderilmez).
        val history = _state.value.turns.mapNotNull { t -> t.analysis?.let { a -> t.command to a.answer.ifBlank { a.explanation } } }
        val id = newId()
        _state.update { it.copy(turns = (it.turns + ChatTurn(id, text)).takeLast(MAX_TURNS)) }
        viewModelScope.launch {
            val result = runCatching { c.commands.analyze(text, forceAi, history) }
                .onFailure { NexusLog.e("Command", "Analiz hatası", it) }
                .getOrNull()
            update(id) { it.copy(loading = false, analysis = result) }
            // Yalnızca bilgi okuyan planlar (durum, konum) doğrudan çalıştırılır; sonuç bu ekranda görünür.
            if (result != null && result.autoRunnable) run(id)
        }
    }

    fun analyzeOnce(command: String) { if (command != lastQuery) send(command) }

    fun clear() { if (!_state.value.busy) _state.update { it.copy(turns = emptyList()) } }

    /** Plan geçici (kaydedilmemiş) bir otomasyon olarak çalışır; her adımın sonucu bu sohbette gösterilir ve geçmişe yazılır. */
    fun run(id: String) {
        val t = turn(id) ?: return
        val a = t.analysis ?: return
        if (!a.runnable || t.running) return
        update(id) { it.copy(running = true, report = null, stopped = false) }
        val job = c.runner.launchForResult(Automation(id = "cmd-" + newId(), name = a.command.take(60), steps = a.nodes), RunSource.COMMAND)
        viewModelScope.launch {
            val report = runCatching { job.await() }.getOrNull()
            update(id) { it.copy(running = false, report = report, stopped = report == null) }
        }
    }

    fun stop() = c.runner.stop()

    /** İzin verildikten sonra eksik izin listesini yeniler; plan artık hazırsa ve yalnızca bilgi okuyorsa çalıştırır. */
    fun permissionsChanged(id: String) {
        val granted = c.permissions.refresh()
        val a = turn(id)?.analysis ?: return
        val updated = a.copy(missingPermissions = a.missingPermissions.filter { granted[it] != true }.toSet())
        update(id) { it.copy(analysis = updated) }
        if (updated.autoRunnable && turn(id)?.report == null) run(id)
    }

    suspend fun saveAsAutomation(a: CommandAnalysis): Automation =
        c.automations.save(Automation(id = newId(), name = a.command.replaceFirstChar { it.uppercase() }.take(60), steps = a.nodes, keywords = listOf(a.command.take(40))))

    companion object { const val MAX_TURNS = 40 }
}

@Composable
fun CommandScreen(nav: NavHostController, query: String?) {
    val vm = containerViewModel { CommandViewModel(it) }
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var text by rememberSaveable { mutableStateOf("") }
    var confirmRun by remember { mutableStateOf<String?>(null) }
    var locationFor by remember { mutableStateOf<String?>(null) }
    val listState = rememberLazyListState()
    val permCenter = LocalContainer.current.permissions

    LaunchedEffect(query) { if (!query.isNullOrBlank()) vm.analyzeOnce(query) }
    LaunchedEffect(Unit) { vm.refreshAi() }
    // Yeni mesajda veya sonuç geldiğinde en alta kaydır.
    val lastKey = state.turns.lastOrNull()?.let { "${it.id}:${it.loading}:${it.running}:${it.report != null}" }
    LaunchedEffect(lastKey) { if (state.turns.isNotEmpty()) listState.animateScrollToItem(state.turns.size) }

    val speech = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == Activity.RESULT_OK) {
            val spoken = r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            if (!spoken.isNullOrBlank()) { text = ""; vm.send(spoken) }
        }
    }
    val locationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        val id = locationFor
        locationFor = null
        if (r.values.none { it }) {
            // Pencere gösterilmediyse (kalıcı ret) uygulama izin ekranı açılır.
            if (!hasLocation(context)) permCenter.open(NexusPermission.LOCATION)
        }
        if (id != null) vm.permissionsChanged(id)
    }
    val startSpeech = {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "tr-TR")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, context.getString(R.string.speak_now))
        try { speech.launch(intent) } catch (_: ActivityNotFoundException) {
            Toast.makeText(context, R.string.speech_unavailable, Toast.LENGTH_LONG).show()
        }
    }
    val submit = { if (text.isNotBlank()) { vm.send(text.trim()); text = "" } }

    Column(Modifier.fillMaxSize().imePadding()) {
        LazyColumn(
            Modifier.weight(1f),
            state = listState,
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = Space.screen, vertical = Space.sm),
            verticalArrangement = Arrangement.spacedBy(Space.sm),
        ) {
            item(key = "header") {
                ScreenHeader(stringResource(R.string.tab_command), subtitle = stringResource(if (state.aiAvailable) R.string.command_mode_ai else R.string.command_mode_local)) {
                    if (state.turns.isNotEmpty() && !state.busy) {
                        IconButton(onClick = vm::clear) { Icon(Icons.Rounded.DeleteSweep, stringResource(R.string.clear_chat), tint = Nx.TextDim) }
                    }
                    Pill(stringResource(if (state.aiAvailable) R.string.ai_on else R.string.ai_off), if (state.aiAvailable) Nx.Violet else Nx.TextFaint, icon = Icons.Rounded.AutoAwesome)
                }
                if (state.turns.isEmpty()) Suggestions { s -> vm.send(s) }
            }
            items(state.turns, key = { it.id }) { t ->
                TurnView(
                    t, aiAvailable = state.aiAvailable,
                    onRun = { if (t.analysis?.hasSensitiveSteps == true) confirmRun = t.id else vm.run(t.id) },
                    onStop = vm::stop,
                    onSave = { a -> scope.launch { val saved = vm.saveAsAutomation(a); nav.navigate(Routes.editor(saved.id)) } },
                    onAi = { vm.send(t.command, forceAi = true) },
                    onPermissions = { a ->
                        if (NexusPermission.LOCATION in a.missingPermissions) {
                            locationFor = t.id
                            locationPermission.launch(LOCATION_PERMISSIONS)
                        } else nav.navigate(Routes.PERMISSIONS)
                    },
                    onAiSettings = { nav.navigate(Routes.AI) },
                )
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = Space.screen, end = Space.sm, bottom = 96.dp, top = Space.xs), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = text,
                onValueChange = { text = it },
                modifier = Modifier.weight(1f),
                placeholder = { Text(stringResource(R.string.command_placeholder), color = Nx.TextFaint) },
                maxLines = 4,
                shape = RoundedCornerShape(18.dp),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { submit() }),
                colors = nexusFieldColors(),
            )
            IconButton(onClick = startSpeech) { Icon(Icons.Rounded.Mic, stringResource(R.string.voice_command), tint = Nx.Violet) }
            IconButton(onClick = submit, enabled = state.turns.none { it.loading }) { Icon(Icons.AutoMirrored.Rounded.Send, stringResource(R.string.send), tint = Nx.Cyan) }
        }
    }

    confirmRun?.let { id ->
        ConfirmDialog(
            title = stringResource(R.string.confirm_run_title),
            text = stringResource(R.string.confirm_run_sensitive_body),
            confirm = stringResource(R.string.run),
            onConfirm = { vm.run(id); confirmRun = null },
            onDismiss = { confirmRun = null },
        )
    }
}



@Composable
private fun Suggestions(onPick: (String) -> Unit) {
    val examples = listOf(
        R.string.ex_1, R.string.ex_2, R.string.ex_3, R.string.ex_4, R.string.ex_5, R.string.ex_6, R.string.ex_7, R.string.ex_8,
    ).map { stringResource(it) }
    Column {
        NeonCard(accent = Nx.Violet, glow = true) {
            Text(stringResource(R.string.command_intro_title), style = MaterialTheme.typography.titleMedium, color = Nx.Text)
            Spacer(Modifier.height(Space.xs))
            Text(stringResource(R.string.command_intro_body), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
        }
        SectionTitle(stringResource(R.string.try_these), accent = Nx.Violet)
        examples.chunked(2).forEach { row ->
            LazyRow(horizontalArrangement = Arrangement.spacedBy(Space.sm), modifier = Modifier.padding(bottom = Space.xs)) {
                items(row) { s ->
                    AssistChip(
                        onClick = { onPick(s) },
                        label = { Text(s, style = MaterialTheme.typography.bodySmall) },
                        colors = AssistChipDefaults.assistChipColors(containerColor = Nx.Panel, labelColor = Nx.Text),
                        border = AssistChipDefaults.assistChipBorder(enabled = true, borderColor = Nx.Line),
                    )
                }
            }
        }
    }
}

@Composable
private fun UserBubble(text: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
        Box(
            Modifier
                .widthIn(max = 320.dp)
                .clip(RoundedCornerShape(topStart = 18.dp, topEnd = 4.dp, bottomStart = 18.dp, bottomEnd = 18.dp))
                .background(Nx.Cyan.copy(alpha = 0.12f))
                .border(1.dp, Nx.Cyan.copy(alpha = 0.4f), RoundedCornerShape(topStart = 18.dp, topEnd = 4.dp, bottomStart = 18.dp, bottomEnd = 18.dp))
                .padding(horizontal = Space.md, vertical = Space.sm),
        ) {
            SelectionContainer { Text(text, style = MaterialTheme.typography.bodyMedium, color = Nx.Text) }
        }
    }
}

private val COORDS = Regex("""(-?\d{1,3}\.\d{3,}), (-?\d{1,3}\.\d{3,})""")

@Composable
private fun TurnView(
    t: ChatTurn,
    aiAvailable: Boolean,
    onRun: () -> Unit,
    onStop: () -> Unit,
    onSave: (CommandAnalysis) -> Unit,
    onAi: () -> Unit,
    onPermissions: (CommandAnalysis) -> Unit,
    onAiSettings: () -> Unit,
) {
    val texts = LocalContainer.current.texts
    val context = LocalContext.current
    Column(verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        UserBubble(t.command)
        val a = t.analysis
        if (t.loading) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = Space.xs)) {
                ScanLoader(size = 28.dp)
                Spacer(Modifier.width(Space.sm))
                Text(stringResource(R.string.analyzing), color = Nx.TextDim, style = MaterialTheme.typography.labelMedium)
            }
            return@Column
        }
        if (a == null) {
            InfoCard(Icons.Rounded.Error, Nx.Red, stringResource(R.string.ai_error_title), stringResource(R.string.nothing_to_do))
            return@Column
        }
        val accent = if (a.source == PlanSource.AI) Nx.Violet else Nx.Cyan

        // Doğrudan yanıt
        if (a.answer.isNotBlank()) {
            NeonCard(accent = Nx.Violet, glow = true) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.AutoAwesome, null, tint = Nx.Violet, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(Space.xs))
                    Text(stringResource(R.string.assistant_name), style = MaterialTheme.typography.labelLarge, color = Nx.Violet, modifier = Modifier.weight(1f))
                    IconButton(onClick = { copyToClipboard(context, "NEXUS", a.answer) }, modifier = Modifier.size(32.dp)) {
                        Icon(Icons.Rounded.ContentCopy, stringResource(R.string.copy), tint = Nx.TextDim, modifier = Modifier.size(16.dp))
                    }
                }
                SelectionContainer { Text(a.answer, style = MaterialTheme.typography.bodyMedium, color = Nx.Text) }
            }
        }

        // Plan
        if (a.nodes.isNotEmpty()) {
            NeonCard(accent = accent) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.plan_steps, a.nodes.size), style = MaterialTheme.typography.titleSmall, color = accent, modifier = Modifier.weight(1f))
                    Pill(stringResource(if (a.source == PlanSource.AI) R.string.source_ai else R.string.source_local), accent)
                }
                if (a.explanation.isNotBlank()) {
                    Spacer(Modifier.height(Space.xs))
                    Text(a.explanation, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                }
                Spacer(Modifier.height(Space.xs))
                a.nodes.forEachIndexed { i, n ->
                    val type = StepType.of(n.step)
                    val sensitive = PlanValidator.isSensitive(n.step)
                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("%02d".format(i + 1), style = MaterialTheme.typography.labelLarge, color = accent)
                        Spacer(Modifier.width(Space.sm))
                        AccentIcon(type.icon, if (sensitive) Nx.Orange else accent, size = 28.dp)
                        Spacer(Modifier.width(Space.sm))
                        Text(texts.describe(n.step), style = MaterialTheme.typography.bodyMedium, color = Nx.Text, modifier = Modifier.weight(1f))
                        if (sensitive) Icon(Icons.Rounded.Warning, stringResource(R.string.sensitive), tint = Nx.Orange)
                    }
                }
            }
        } else if (a.explanation.isNotBlank() && a.answer.isBlank()) {
            NeonCard(accent = accent) { Text(a.explanation, style = MaterialTheme.typography.bodyMedium, color = Nx.Text) }
        }

        if (a.missingPermissions.isNotEmpty()) {
            NeonCard(accent = Nx.Orange, onClick = { onPermissions(a) }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(if (NexusPermission.LOCATION in a.missingPermissions) Icons.Rounded.LocationOn else Icons.Rounded.Security, null, tint = Nx.Orange)
                    Spacer(Modifier.width(Space.sm))
                    Column(Modifier.weight(1f)) {
                        Text(
                            stringResource(if (NexusPermission.LOCATION in a.missingPermissions) R.string.grant_location else R.string.missing_permissions),
                            style = MaterialTheme.typography.titleSmall, color = Nx.Orange,
                        )
                        Text(a.missingPermissions.joinToString(", ") { context.getString(it.title) }, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                    }
                }
            }
        }
        if (a.unknown.isNotEmpty()) InfoCard(Icons.Rounded.HelpOutline, Nx.Orange, stringResource(R.string.not_understood), a.unknown.joinToString("\n") { "• $it" })
        if (a.unsupported.isNotEmpty()) InfoCard(Icons.Rounded.Error, Nx.Orange, stringResource(R.string.unsupported_title), a.unsupported.joinToString("\n") { "• $it" })
        if (a.issues.isNotEmpty()) InfoCard(Icons.Rounded.Error, Nx.Red, stringResource(R.string.plan_invalid), a.issues.joinToString("\n") { "• ${it.message}" })
        a.aiError?.let { InfoCard(Icons.Rounded.AutoAwesome, Nx.Red, stringResource(R.string.ai_error_title), it) }
        if (a.nodes.isEmpty() && a.unknown.isEmpty() && a.aiError == null && a.answer.isBlank() && a.explanation.isBlank()) {
            InfoCard(Icons.Rounded.HelpOutline, Nx.Orange, stringResource(R.string.not_understood), stringResource(R.string.nothing_to_do))
        }

        // Çalışma durumu ve sonuç
        if (t.running) {
            NeonCard(accent = Nx.Green) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    ScanLoader(size = 24.dp, color = Nx.Green)
                    Spacer(Modifier.width(Space.sm))
                    Text(stringResource(R.string.running_inline), color = Nx.Text, modifier = Modifier.weight(1f))
                    TextButton(onClick = onStop) { Text(stringResource(R.string.action_stop), color = Nx.Red) }
                }
            }
        }
        t.report?.let { ResultCard(it) }
        if (t.stopped) InfoCard(Icons.Rounded.Error, Nx.Orange, stringResource(R.string.result_title), stringResource(R.string.run_stopped))

        if (a.nodes.isNotEmpty() && !t.running) {
            if (t.report == null && !a.autoRunnable && a.runnable) {
                Text(stringResource(R.string.plan_tap_run), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                NeonButton(
                    stringResource(if (t.report != null || t.stopped) R.string.run_again else R.string.run), onRun, Modifier.weight(1f),
                    icon = if (t.report != null) Icons.Rounded.Replay else Icons.Rounded.PlayArrow, accent = Nx.Green, enabled = a.runnable,
                )
                NeonButton(stringResource(R.string.save), { onSave(a) }, Modifier.weight(1f), icon = Icons.Rounded.BookmarkAdd, enabled = a.runnable, filled = false)
            }
        }
        if (aiAvailable && a.source == PlanSource.LOCAL && t.report == null && !t.running) {
            NeonButton(stringResource(R.string.ask_ai), onAi, Modifier.fillMaxWidth(), icon = Icons.Rounded.AutoAwesome, accent = Nx.Violet, filled = false)
        } else if (!aiAvailable && (a.unknown.isNotEmpty() || a.nodes.isEmpty())) {
            Text(stringResource(R.string.ai_suggest_enable), style = MaterialTheme.typography.bodySmall, color = Nx.Violet, modifier = Modifier.fillMaxWidth())
            NeonButton(stringResource(R.string.ai_settings), onAiSettings, Modifier.fillMaxWidth(), icon = Icons.Rounded.AutoAwesome, accent = Nx.Violet, filled = false)
        }
        Spacer(Modifier.height(Space.xs))
    }
}

/** Her adımın gerçek sonucu ve ayrıntısı (ör. durum özeti, konum, ekrandaki yazılar) tam metin olarak. */
@Composable
private fun ResultCard(r: RunReport) {
    val context = LocalContext.current
    val color = when (r.status) {
        RunStatus.SUCCESS -> Nx.Green
        RunStatus.PARTIAL -> Nx.Orange
        RunStatus.FAILED -> Nx.Red
        RunStatus.CANCELLED -> Nx.TextFaint
    }
    val full = r.entries.joinToString("\n") { e -> e.label + if (e.detail.isNotBlank()) ": " + e.detail else "" }
    NeonCard(accent = color, glow = true) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.Done, null, tint = color, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(Space.xs))
            Text(stringResource(R.string.result_title), style = MaterialTheme.typography.labelLarge, color = color, modifier = Modifier.weight(1f))
            IconButton(onClick = { copyToClipboard(context, "NEXUS", full) }, modifier = Modifier.size(32.dp)) {
                Icon(Icons.Rounded.ContentCopy, stringResource(R.string.copy), tint = Nx.TextDim, modifier = Modifier.size(16.dp))
            }
        }
        r.entries.forEach { e ->
            val c = entryColor(e.status)
            Column(Modifier.fillMaxWidth().padding(vertical = Space.xs)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(e.label, style = MaterialTheme.typography.bodyMedium, color = Nx.Text, modifier = Modifier.weight(1f))
                    Pill(entryLabel(e.status), c)
                }
                if (e.detail.isNotBlank()) {
                    Spacer(Modifier.height(2.dp))
                    SelectionContainer {
                        Text(e.detail.replace(" · ", "\n"), style = MaterialTheme.typography.bodySmall, color = if (e.status == EntryStatus.FAILED) Nx.Red else Nx.TextDim)
                    }
                    COORDS.find(e.detail)?.let { m ->
                        TextButton(onClick = {
                            val uri = Uri.parse("geo:${m.groupValues[1]},${m.groupValues[2]}?q=${m.groupValues[1]},${m.groupValues[2]}")
                            try { context.startActivity(Intent(Intent.ACTION_VIEW, uri)) } catch (_: ActivityNotFoundException) {
                                Toast.makeText(context, context.getString(R.string.err_app_not_found, "Harita"), Toast.LENGTH_SHORT).show()
                            }
                        }) {
                            Icon(Icons.Rounded.Map, null, tint = Nx.Cyan, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(Space.xs))
                            Text(stringResource(R.string.show_on_map), color = Nx.Cyan)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun InfoCard(icon: androidx.compose.ui.graphics.vector.ImageVector, color: androidx.compose.ui.graphics.Color, title: String, body: String) {
    NeonCard(accent = color) {
        Row(verticalAlignment = Alignment.Top) {
            Icon(icon, null, tint = color)
            Spacer(Modifier.width(Space.sm))
            Column {
                Text(title, style = MaterialTheme.typography.titleSmall, color = color)
                Text(body, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
        }
    }
}
