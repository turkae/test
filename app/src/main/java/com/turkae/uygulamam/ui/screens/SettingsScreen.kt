package com.turkae.uygulamam.ui.screens

import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.PauseCircle
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.turkae.uygulamam.BuildConfig
import com.turkae.uygulamam.R
import com.turkae.uygulamam.data.AiProviderId
import com.turkae.uygulamam.data.NexusSettings
import com.turkae.uygulamam.data.SecretStore
import com.turkae.uygulamam.ui.LocalContainer
import com.turkae.uygulamam.ui.Routes
import com.turkae.uygulamam.ui.bottomInsetPadding
import com.turkae.uygulamam.ui.components.ConfirmDialog
import com.turkae.uygulamam.ui.components.InfoRow
import com.turkae.uygulamam.ui.components.NeonButton
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.NexusSwitch
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScanLoader
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.components.SectionTitle
import com.turkae.uygulamam.ui.components.SettingRow
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(nav: NavHostController) {
    val c = LocalContainer.current
    val settings by c.settings.settings.collectAsStateWithLifecycle()
    val active by c.runner.active.collectAsStateWithLifecycle()
    val hasClaude by c.secrets.hasAnthropicKey.collectAsStateWithLifecycle()
    val hasGemini by c.secrets.hasGeminiKey.collectAsStateWithLifecycle()
    val hasKey = if (settings.aiProvider == AiProviderId.GEMINI) hasGemini else hasClaude
    val scope = rememberCoroutineScope()
    var confirmClear by remember { mutableStateOf(false) }
    val arrow: @Composable () -> Unit = { Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = Nx.TextFaint) }
    val group = PaddingValues(horizontal = Space.md, vertical = Space.xs)

    LazyColumn(contentPadding = bottomInsetPadding(), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item { ScreenHeader(stringResource(R.string.tab_settings), subtitle = stringResource(R.string.settings_subtitle)) }
        item {
            SectionTitle(stringResource(R.string.automation_control), accent = Nx.Red)
            NeonCard(accent = if (settings.triggersSuspended) Nx.Red else Nx.Line, contentPadding = group) {
                SettingRow(stringResource(R.string.suspend_triggers), subtitle = stringResource(R.string.suspend_triggers_desc), icon = Icons.Rounded.PauseCircle, accent = Nx.Red) {
                    NexusSwitch(settings.triggersSuspended, { v -> scope.launch { c.settings.setTriggersSuspended(v) } })
                }
                if (active != null) {
                    SettingRow(stringResource(R.string.stop_running, active!!.name), icon = Icons.Rounded.Stop, accent = Nx.Red, onClick = { c.runner.stop() })
                }
            }
        }
        item {
            SectionTitle(stringResource(R.string.general))
            NeonCard(accent = Nx.Line, contentPadding = group) {
                SettingRow(stringResource(R.string.ai_settings), subtitle = stringResource(if (settings.aiEnabled && hasKey) R.string.ai_on else R.string.ai_off), icon = Icons.Rounded.AutoAwesome, accent = Nx.Violet, onClick = { nav.navigate(Routes.AI) }, trailing = arrow)
                SettingRow(stringResource(R.string.customize_dashboard), icon = Icons.Rounded.Dashboard, onClick = { nav.navigate(Routes.LAYOUT) }, trailing = arrow)
                SettingRow(stringResource(R.string.permissions_title), subtitle = stringResource(R.string.permissions_subtitle), icon = Icons.Rounded.Security, accent = Nx.Orange, onClick = { nav.navigate(Routes.PERMISSIONS) }, trailing = arrow)
                SettingRow(stringResource(R.string.notifications_title), subtitle = stringResource(R.string.notifications_subtitle), icon = Icons.Rounded.Notifications, accent = Nx.Pink, onClick = { nav.navigate(Routes.NOTIFICATIONS) }, trailing = arrow)
            }
        }
        item {
            SectionTitle(stringResource(R.string.data), accent = Nx.Violet)
            NeonCard(accent = Nx.Line, contentPadding = group) {
                SettingRow(stringResource(R.string.history), subtitle = stringResource(R.string.history_subtitle), icon = Icons.Rounded.History, onClick = { nav.navigate(Routes.HISTORY) }, trailing = arrow)
                SettingRow(stringResource(R.string.logs_title), subtitle = stringResource(R.string.logs_subtitle), icon = Icons.Rounded.Terminal, onClick = { nav.navigate(Routes.LOGS) }, trailing = arrow)
                SettingRow(stringResource(R.string.clear_history_title), icon = Icons.Rounded.Delete, accent = Nx.Red, onClick = { confirmClear = true })
            }
        }
        item {
            SectionTitle(stringResource(R.string.about), accent = Nx.TextDim)
            NeonCard(accent = Nx.Line) {
                InfoRow(stringResource(R.string.version), "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
                InfoRow(stringResource(R.string.package_name), BuildConfig.APPLICATION_ID)
                Spacer(Modifier.height(Space.sm))
                Row(verticalAlignment = Alignment.Top) {
                    Icon(Icons.Rounded.Info, null, tint = Nx.Cyan)
                    Spacer(Modifier.width(Space.sm))
                    Text(stringResource(R.string.android_limits_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                }
            }
        }
    }

    if (confirmClear) {
        ConfirmDialog(
            stringResource(R.string.clear_history_title), stringResource(R.string.clear_history_body), stringResource(R.string.clear),
            onConfirm = { scope.launch { c.history.clear() } }, onDismiss = { confirmClear = false }, danger = true,
        )
    }
}

private val claudeModels = listOf("claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5")

@Composable
fun AiSettingsScreen(nav: NavHostController) {
    val c = LocalContainer.current
    val settings by c.settings.settings.collectAsStateWithLifecycle()
    val hasClaudeKey by c.secrets.hasAnthropicKey.collectAsStateWithLifecycle()
    val hasGeminiKey by c.secrets.hasGeminiKey.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val gemini = settings.aiProvider == AiProviderId.GEMINI
    val hasKey = if (gemini) hasGeminiKey else hasClaudeKey
    val secretName = if (gemini) SecretStore.GEMINI_KEY else SecretStore.ANTHROPIC_KEY
    var key by remember(settings.aiProvider) { mutableStateOf("") }
    var showKey by remember { mutableStateOf(false) }
    var testing by remember { mutableStateOf(false) }
    var testResult by remember(settings.aiProvider) { mutableStateOf<String?>(null) }
    var testOk by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var geminiModels by remember { mutableStateOf<List<String>?>(null) }
    var modelsError by remember { mutableStateOf<String?>(null) }
    var loadingModels by remember { mutableStateOf(false) }

    LazyColumn(contentPadding = bottomInsetPadding(24), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item { ScreenHeader(stringResource(R.string.ai_settings), subtitle = stringResource(R.string.ai_settings_subtitle), onBack = { nav.popBackStack() }) }
        item {
            NeonCard(accent = Nx.Violet, glow = settings.aiEnabled && hasKey) {
                SettingRow(stringResource(R.string.ai_enable), subtitle = stringResource(R.string.ai_enable_desc), icon = Icons.Rounded.AutoAwesome, accent = Nx.Violet) {
                    NexusSwitch(settings.aiEnabled, { v -> scope.launch { c.settings.setAiEnabled(v) } })
                }
            }
        }
        item {
            SectionTitle(stringResource(R.string.ai_provider), accent = Nx.Violet)
            NeonCard(accent = Nx.Line) {
                ChoiceChips(
                    AiProviderId.entries.toList(), settings.aiProvider,
                    { stringResource(if (it == AiProviderId.GEMINI) R.string.provider_gemini else R.string.provider_claude) },
                    { p -> scope.launch { c.settings.setAiProvider(p) } }, accent = Nx.Violet,
                )
                Text(stringResource(if (gemini) R.string.provider_gemini_note else R.string.provider_claude_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
        }
        item {
            SectionTitle(stringResource(if (gemini) R.string.api_key_gemini else R.string.api_key), accent = Nx.Violet)
            NeonCard(accent = Nx.Line) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Key, null, tint = if (hasKey) Nx.Green else Nx.TextFaint)
                    Spacer(Modifier.width(Space.sm))
                    Text(stringResource(if (hasKey) R.string.key_saved else R.string.key_missing), style = MaterialTheme.typography.bodyMedium, color = if (hasKey) Nx.Green else Nx.TextDim, modifier = Modifier.weight(1f))
                    if (hasKey) IconButton(onClick = { confirmDelete = true }) { Icon(Icons.Rounded.Delete, stringResource(R.string.delete), tint = Nx.Red) }
                }
                OutlinedTextField(
                    value = key,
                    onValueChange = { key = it.trim() },
                    label = { Text(stringResource(if (hasKey) R.string.replace_key else R.string.enter_key)) },
                    singleLine = true,
                    visualTransformation = if (showKey) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false),
                    trailingIcon = { IconButton(onClick = { showKey = !showKey }) { Icon(if (showKey) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, null, tint = Nx.TextDim) } },
                    modifier = Modifier.fillMaxWidth(),
                    colors = nexusFieldColors(),
                )
                Spacer(Modifier.height(Space.sm))
                NeonButton(stringResource(if (hasKey) R.string.change_key else R.string.save_key), {
                    scope.launch {
                        c.secrets.put(secretName, key)
                        key = ""
                        testResult = null
                        geminiModels = null
                        Toast.makeText(context, R.string.key_saved, Toast.LENGTH_SHORT).show()
                    }
                }, Modifier.fillMaxWidth(), accent = Nx.Violet, enabled = key.length >= 20)
                Spacer(Modifier.height(Space.sm))
                Text(stringResource(if (gemini) R.string.key_storage_note_gemini else R.string.key_storage_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
            }
        }
        item {
            SectionTitle(stringResource(R.string.model), accent = Nx.Violet)
            NeonCard(accent = Nx.Line) {
                if (gemini) {
                    val choices = (listOf(NexusSettings.DEFAULT_GEMINI_MODEL) + geminiModels.orEmpty() + settings.geminiModel).distinct()
                    ChoiceChips(
                        choices, settings.geminiModel,
                        { if (it == NexusSettings.DEFAULT_GEMINI_MODEL) stringResource(R.string.model_auto) else if (it == geminiModels?.firstOrNull()) "$it ★" else it },
                        { m -> scope.launch { c.settings.setGeminiModel(m) } }, accent = Nx.Violet,
                    )
                    Text(stringResource(R.string.model_auto_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
                    NeonButton(stringResource(R.string.fetch_models), {
                        loadingModels = true; modelsError = null
                        scope.launch {
                            c.commands.listGeminiModels().fold(
                                onSuccess = { geminiModels = it; if (it.isEmpty()) modelsError = context.getString(R.string.no_models) },
                                onFailure = { modelsError = it.message },
                            )
                            loadingModels = false
                        }
                    }, Modifier.fillMaxWidth(), accent = Nx.Violet, filled = false, enabled = hasGeminiKey && !loadingModels)
                    modelsError?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = Nx.Red) }
                    var custom by remember(settings.geminiModel) { mutableStateOf(settings.geminiModel) }
                    NexusField(custom, { custom = it }, stringResource(R.string.model_id))
                    if (custom.isNotBlank() && custom != settings.geminiModel) {
                        NeonButton(stringResource(R.string.apply), { scope.launch { c.settings.setGeminiModel(custom) } }, Modifier.fillMaxWidth(), accent = Nx.Violet, filled = false)
                    }
                    TextLink(stringResource(R.string.reset_default)) { scope.launch { c.settings.setGeminiModel(NexusSettings.DEFAULT_GEMINI_MODEL) } }
                } else {
                    ChoiceChips(claudeModels, settings.aiModel, { it }, { m -> scope.launch { c.settings.setAiModel(m) } }, accent = Nx.Violet)
                    var custom by remember(settings.aiModel) { mutableStateOf(settings.aiModel) }
                    NexusField(custom, { custom = it }, stringResource(R.string.model_id))
                    if (custom.isNotBlank() && custom != settings.aiModel) {
                        NeonButton(stringResource(R.string.apply), { scope.launch { c.settings.setAiModel(custom) } }, Modifier.fillMaxWidth(), accent = Nx.Violet, filled = false)
                    }
                    TextLink(stringResource(R.string.reset_default)) { scope.launch { c.settings.setAiModel(NexusSettings.DEFAULT_MODEL) } }
                }
            }
        }
        item {
            NeonCard(accent = Nx.Line) {
                NeonButton(stringResource(R.string.test_connection), {
                    testing = true; testResult = null
                    scope.launch {
                        val err = c.commands.testConnection()
                        testOk = err == null
                        testResult = err ?: context.getString(R.string.connection_ok)
                        testing = false
                    }
                }, Modifier.fillMaxWidth(), accent = Nx.Violet, enabled = !testing && hasKey && settings.aiEnabled)
                if (!settings.aiEnabled) Text(stringResource(R.string.enable_ai_first), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
                if (testing) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { ScanLoader(size = 40.dp, color = Nx.Violet) }
                testResult?.let {
                    Spacer(Modifier.height(Space.sm))
                    Pill(it, if (testOk) Nx.Green else Nx.Red)
                }
            }
        }
        item {
            InfoCard(Icons.Rounded.Security, Nx.Cyan, stringResource(R.string.privacy_title), stringResource(if (gemini) R.string.ai_privacy_body_gemini else R.string.ai_privacy_body))
        }
        item {
            InfoCard(Icons.Rounded.Info, Nx.Violet, stringResource(R.string.ai_safety_title), stringResource(if (gemini) R.string.ai_safety_body_gemini else R.string.ai_safety_body))
        }
    }

    if (confirmDelete) {
        ConfirmDialog(
            stringResource(R.string.delete_key_title), stringResource(R.string.delete_key_body), stringResource(R.string.delete),
            onConfirm = { scope.launch { c.secrets.put(secretName, null) } }, onDismiss = { confirmDelete = false }, danger = true,
        )
    }
}

@Composable
fun TextLink(text: String, onClick: () -> Unit) {
    androidx.compose.material3.TextButton(onClick = onClick) { Text(text, color = Nx.Cyan, style = MaterialTheme.typography.labelMedium) }
}
