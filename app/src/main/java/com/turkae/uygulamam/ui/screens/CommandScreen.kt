package com.turkae.uygulamam.ui.screens

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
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

data class CommandUiState(
    val loading: Boolean = false,
    val analysis: CommandAnalysis? = null,
    val aiAvailable: Boolean = false,
)

class CommandViewModel(private val c: AppContainer) : ViewModel() {
    private val _state = MutableStateFlow(CommandUiState())
    val state: StateFlow<CommandUiState> = _state
    private var lastQuery: String? = null

    init { refreshAi() }

    fun refreshAi() = viewModelScope.launch { _state.value = _state.value.copy(aiAvailable = c.commands.aiAvailable()) }

    fun analyze(command: String, forceAi: Boolean = false) {
        if (command.isBlank() || _state.value.loading) return
        lastQuery = command
        _state.value = _state.value.copy(loading = true)
        viewModelScope.launch {
            val result = runCatching { c.commands.analyze(command, forceAi) }
                .onFailure { NexusLog.e("Command", "Analiz hatası", it) }
                .getOrNull()
            _state.value = _state.value.copy(loading = false, analysis = result)
        }
    }

    fun analyzeOnce(command: String) { if (command != lastQuery) analyze(command) }

    fun clear() { _state.value = _state.value.copy(analysis = null) }

    /** Plan, geçici (kaydedilmemiş) bir otomasyon olarak çalıştırılır ve geçmişe yazılır. */
    fun run(a: CommandAnalysis) {
        if (!a.runnable) return
        c.runner.launch(Automation(id = "cmd-" + newId(), name = a.command.take(60), steps = a.nodes), RunSource.COMMAND)
        _state.value = _state.value.copy(analysis = null)
    }

    suspend fun saveAsAutomation(a: CommandAnalysis): Automation =
        c.automations.save(Automation(id = newId(), name = a.command.replaceFirstChar { it.uppercase() }.take(60), steps = a.nodes, keywords = listOf(a.command.take(40))))
}

@Composable
fun CommandScreen(nav: NavHostController, query: String?) {
    val vm = containerViewModel { CommandViewModel(it) }
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var text by rememberSaveable { mutableStateOf("") }
    var confirmRun by remember { mutableStateOf<CommandAnalysis?>(null) }

    LaunchedEffect(query) { if (!query.isNullOrBlank()) { text = query; vm.analyzeOnce(query) } }
    LaunchedEffect(Unit) { vm.refreshAi() }

    val speech = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == Activity.RESULT_OK) {
            val spoken = r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            if (!spoken.isNullOrBlank()) { text = spoken; vm.analyze(spoken) }
        }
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
    val submit = { if (text.isNotBlank()) vm.analyze(text.trim()) }

    Column(Modifier.fillMaxSize().imePadding()) {
        LazyColumn(
            Modifier.weight(1f),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = Space.screen, vertical = Space.sm),
            verticalArrangement = Arrangement.spacedBy(Space.sm),
        ) {
            item {
                ScreenHeader(stringResource(R.string.tab_command), subtitle = stringResource(if (state.aiAvailable) R.string.command_mode_ai else R.string.command_mode_local)) {
                    Pill(stringResource(if (state.aiAvailable) R.string.ai_on else R.string.ai_off), if (state.aiAvailable) Nx.Violet else Nx.TextFaint, icon = Icons.Rounded.AutoAwesome)
                }
            }
            val a = state.analysis
            when {
                state.loading -> item {
                    Column(Modifier.fillMaxWidth().padding(Space.xl), horizontalAlignment = Alignment.CenterHorizontally) {
                        ScanLoader(size = 64.dp)
                        Spacer(Modifier.height(Space.md))
                        Text(stringResource(R.string.analyzing), color = Nx.TextDim, style = MaterialTheme.typography.labelMedium)
                    }
                }
                a == null -> item { Suggestions { s -> text = s; vm.analyze(s) } }
                else -> item {
                    AnalysisView(
                        a, aiAvailable = state.aiAvailable,
                        onRun = { if (a.source == PlanSource.AI || a.hasSensitiveSteps) confirmRun = a else vm.run(a) },
                        onSave = { scope.launch { val saved = vm.saveAsAutomation(a); vm.clear(); nav.navigate(Routes.editor(saved.id)) } },
                        onAi = { vm.analyze(a.command, forceAi = true) },
                        onPermissions = { nav.navigate(Routes.PERMISSIONS) },
                        onAiSettings = { nav.navigate(Routes.AI) },
                    )
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = Space.screen, end = Space.sm, bottom = 96.dp, top = Space.xs), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = text,
                onValueChange = { text = it },
                modifier = Modifier.weight(1f),
                placeholder = { Text(stringResource(R.string.command_placeholder), color = Nx.TextFaint) },
                maxLines = 3,
                shape = RoundedCornerShape(18.dp),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { submit() }),
                colors = nexusFieldColors(),
            )
            IconButton(onClick = startSpeech) { Icon(Icons.Rounded.Mic, stringResource(R.string.voice_command), tint = Nx.Violet) }
            IconButton(onClick = submit, enabled = !state.loading) { Icon(Icons.AutoMirrored.Rounded.Send, stringResource(R.string.send), tint = Nx.Cyan) }
        }
    }

    confirmRun?.let { a ->
        ConfirmDialog(
            title = stringResource(R.string.confirm_run_title),
            text = stringResource(if (a.source == PlanSource.AI) R.string.confirm_run_ai_body else R.string.confirm_run_sensitive_body),
            confirm = stringResource(R.string.run),
            onConfirm = { vm.run(a) },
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
private fun AnalysisView(
    a: CommandAnalysis,
    aiAvailable: Boolean,
    onRun: () -> Unit,
    onSave: () -> Unit,
    onAi: () -> Unit,
    onPermissions: () -> Unit,
    onAiSettings: () -> Unit,
) {
    val texts = LocalContainer.current.texts
    val context = LocalContext.current
    Column(verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        NeonCard(accent = if (a.source == PlanSource.AI) Nx.Violet else Nx.Cyan, glow = true) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("“${a.command}”", style = MaterialTheme.typography.titleMedium, color = Nx.Text, modifier = Modifier.weight(1f))
                Pill(
                    stringResource(if (a.source == PlanSource.AI) R.string.source_ai else R.string.source_local),
                    if (a.source == PlanSource.AI) Nx.Violet else Nx.Cyan,
                )
            }
            if (a.explanation.isNotBlank()) {
                Spacer(Modifier.height(Space.xs))
                Text(a.explanation, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
        }

        if (a.nodes.isNotEmpty()) {
            SectionTitle(stringResource(R.string.plan_steps, a.nodes.size))
            a.nodes.forEachIndexed { i, n ->
                val t = StepType.of(n.step)
                val sensitive = PlanValidator.isSensitive(n.step)
                Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("%02d".format(i + 1), style = MaterialTheme.typography.labelLarge, color = Nx.Cyan)
                    Spacer(Modifier.width(Space.sm))
                    AccentIcon(t.icon, if (sensitive) Nx.Orange else Nx.Cyan, size = 32.dp)
                    Spacer(Modifier.width(Space.md))
                    Text(texts.describe(n.step), style = MaterialTheme.typography.bodyMedium, color = Nx.Text, modifier = Modifier.weight(1f))
                    if (sensitive) Icon(Icons.Rounded.Warning, stringResource(R.string.sensitive), tint = Nx.Orange)
                }
            }
        }

        if (a.missingPermissions.isNotEmpty()) {
            NeonCard(accent = Nx.Orange, onClick = onPermissions) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Security, null, tint = Nx.Orange)
                    Spacer(Modifier.width(Space.sm))
                    Column {
                        Text(stringResource(R.string.missing_permissions), style = MaterialTheme.typography.titleSmall, color = Nx.Orange)
                        Text(a.missingPermissions.joinToString(", ") { context.getString(it.title) }, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                    }
                }
            }
        }
        if (a.unknown.isNotEmpty()) InfoCard(Icons.Rounded.HelpOutline, Nx.Orange, stringResource(R.string.not_understood), a.unknown.joinToString("\n") { "• $it" })
        if (a.unsupported.isNotEmpty()) InfoCard(Icons.Rounded.Error, Nx.Orange, stringResource(R.string.unsupported_title), a.unsupported.joinToString("\n") { "• $it" })
        if (a.issues.isNotEmpty()) InfoCard(Icons.Rounded.Error, Nx.Red, stringResource(R.string.plan_invalid), a.issues.joinToString("\n") { "• ${it.message}" })
        a.aiError?.let { InfoCard(Icons.Rounded.AutoAwesome, Nx.Red, stringResource(R.string.ai_error_title), it) }
        if (a.nodes.isEmpty() && a.unknown.isEmpty() && a.aiError == null) {
            InfoCard(Icons.Rounded.HelpOutline, Nx.Orange, stringResource(R.string.not_understood), stringResource(R.string.nothing_to_do))
        }

        Spacer(Modifier.height(Space.xs))
        Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
            NeonButton(stringResource(R.string.run), onRun, Modifier.weight(1f), icon = Icons.Rounded.PlayArrow, accent = Nx.Green, enabled = a.runnable)
            NeonButton(stringResource(R.string.save), onSave, Modifier.weight(1f), icon = Icons.Rounded.BookmarkAdd, enabled = a.runnable, filled = false)
        }
        if (aiAvailable && a.source == PlanSource.LOCAL) {
            NeonButton(stringResource(R.string.ask_ai), onAi, Modifier.fillMaxWidth(), icon = Icons.Rounded.AutoAwesome, accent = Nx.Violet, filled = false)
        } else if (!aiAvailable && (a.unknown.isNotEmpty() || a.nodes.isEmpty())) {
            Text(
                stringResource(R.string.ai_suggest_enable), style = MaterialTheme.typography.bodySmall, color = Nx.Violet,
                modifier = Modifier.padding(vertical = Space.xs).let { m -> m.then(Modifier.fillMaxWidth()) },
            )
            NeonButton(stringResource(R.string.ai_settings), onAiSettings, Modifier.fillMaxWidth(), icon = Icons.Rounded.AutoAwesome, accent = Nx.Violet, filled = false)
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
