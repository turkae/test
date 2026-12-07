package com.turkae.uygulamam.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.turkae.nexus.core.engine.PlanValidator
import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.DndMode
import com.turkae.nexus.core.model.FailurePolicy
import com.turkae.nexus.core.model.GlobalNav
import com.turkae.nexus.core.model.RingerMode
import com.turkae.nexus.core.model.ScrollDirection
import com.turkae.nexus.core.model.SettingsPanel
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode
import com.turkae.nexus.core.model.VolumeStream
import com.turkae.uygulamam.R
import com.turkae.uygulamam.automation.StepCategory
import com.turkae.uygulamam.automation.StepType
import com.turkae.uygulamam.data.newId
import com.turkae.uygulamam.ui.LocalContainer
import com.turkae.uygulamam.ui.components.AccentIcon
import com.turkae.uygulamam.ui.components.NeonButton
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.NexusSwitch
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space

/** Adım türü kataloğu. */
@Composable
fun StepPickerDialog(onPick: (Step) -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Nx.PanelHigh,
        title = { Text(stringResource(R.string.add_step)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                StepCategory.entries.forEach { cat ->
                    FormLabel(stringResource(cat.title))
                    StepType.entries.filter { it.category == cat }.forEach { t ->
                        Row(
                            Modifier.fillMaxWidth().clickable { onPick(t.create()); onDismiss() }.padding(vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            AccentIcon(t.icon, Nx.Cyan, size = 32.dp)
                            Spacer(Modifier.width(Space.md))
                            Text(stringResource(t.title), style = MaterialTheme.typography.bodyMedium, color = Nx.Text)
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel), color = Nx.TextDim) } },
    )
}

/** Bir adımın tüm ayarlarını düzenleyen tam ekran pencere. */
@Composable
fun StepEditDialog(
    initial: StepNode,
    automations: List<Automation>,
    selfId: String?,
    onSave: (StepNode) -> Unit,
    onDismiss: () -> Unit,
    allowFallback: Boolean = true,
) {
    var node by remember { mutableStateOf(initial) }
    var addingFallback by remember { mutableStateOf(false) }
    var editingFallback by remember { mutableStateOf<StepNode?>(null) }
    val issues = remember(node) { PlanValidator(automations.map { it.id }.toSet()).validate(listOf(node)) }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.fillMaxSize().background(Nx.Void).statusBarsPadding().navigationBarsPadding().imePadding()) {
            ScreenHeader(stringResource(StepType.of(node.step).title), subtitle = stringResource(R.string.edit_step), onBack = onDismiss)
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = Space.screen),
            ) {
                StepForm(node.step, automations.filter { it.id != selfId }) { node = node.copy(step = it) }

                FormLabel(stringResource(R.string.condition))
                ConditionEditor(node.condition) { node = node.copy(condition = it) }

                FormLabel(stringResource(R.string.flow))
                Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                    NumberField(node.repeat.toLong(), { node = node.copy(repeat = it.toInt()) }, stringResource(R.string.repeat), 1L..50L, Modifier.weight(1f))
                    NumberField(node.delayAfterMs / 1000, { node = node.copy(delayAfterMs = it * 1000) }, stringResource(R.string.delay_after), 0L..600L, Modifier.weight(1f), suffix = "sn")
                }
                NumberField(node.timeoutMs / 1000, { node = node.copy(timeoutMs = it * 1000) }, stringResource(R.string.timeout), 1L..120L, suffix = "sn")

                FormLabel(stringResource(R.string.on_failure))
                val policies = if (allowFallback) FailurePolicy.entries else listOf(FailurePolicy.STOP, FailurePolicy.CONTINUE)
                ChoiceChips(policies, node.onFailure, { failureLabel(it) }, { node = node.copy(onFailure = it) }, accent = Nx.Orange)

                if (node.onFailure == FailurePolicy.FALLBACK && allowFallback) {
                    FormLabel(stringResource(R.string.fallback_steps))
                    val texts = LocalContainer.current.texts
                    node.fallback.forEachIndexed { i, f ->
                        Row(Modifier.fillMaxWidth().clickable { editingFallback = f }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("${i + 1}.", color = Nx.TextFaint, style = MaterialTheme.typography.labelMedium)
                            Spacer(Modifier.width(Space.sm))
                            Text(texts.describe(f.step), color = Nx.Text, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                            IconButton(onClick = { node = node.copy(fallback = node.fallback - f) }) { Icon(Icons.Rounded.Delete, null, tint = Nx.Red) }
                        }
                    }
                    TextButton(onClick = { addingFallback = true }) {
                        Icon(Icons.Rounded.Add, null, tint = Nx.Cyan)
                        Text(stringResource(R.string.add_fallback), color = Nx.Cyan)
                    }
                }

                if (PlanValidator.isSensitive(node.step)) {
                    Spacer(Modifier.height(Space.md))
                    NeonCard(accent = Nx.Orange) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.Warning, null, tint = Nx.Orange)
                            Spacer(Modifier.width(Space.sm))
                            Text(stringResource(R.string.sensitive_step_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                        }
                    }
                }
                issues.forEach { Text("• ${it.message}", color = Nx.Red, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = Space.xs)) }
                Spacer(Modifier.height(Space.xl))
            }
            Row(Modifier.fillMaxWidth().padding(Space.screen), horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                NeonButton(stringResource(R.string.cancel), onDismiss, Modifier.weight(1f), accent = Nx.TextDim, filled = false)
                NeonButton(stringResource(R.string.apply), { onSave(node); onDismiss() }, Modifier.weight(1f), enabled = issues.isEmpty())
            }
        }
    }

    if (addingFallback) {
        StepPickerDialog(onPick = { node = node.copy(fallback = node.fallback + StepNode(newId(), it)) }, onDismiss = { addingFallback = false })
    }
    editingFallback?.let { f ->
        StepEditDialog(
            initial = f, automations = automations, selfId = selfId, allowFallback = false,
            onSave = { updated -> node = node.copy(fallback = node.fallback.map { if (it.id == updated.id) updated else it }) },
            onDismiss = { editingFallback = null },
        )
    }
}

@Composable
fun failureLabel(p: FailurePolicy): String = stringResource(
    when (p) {
        FailurePolicy.STOP -> R.string.policy_stop
        FailurePolicy.CONTINUE -> R.string.policy_continue
        FailurePolicy.FALLBACK -> R.string.policy_fallback
    },
)

/** Adım türüne özel alanlar. */
@Composable
fun StepForm(step: Step, automations: List<Automation>, onChange: (Step) -> Unit) {
    val texts = LocalContainer.current.texts
    when (step) {
        is Step.SetVolume -> {
            FormLabel(stringResource(R.string.stream))
            ChoiceChips(VolumeStream.entries, step.stream, { texts.stream(it) }, { onChange(step.copy(stream = it)) })
            NumberField(step.percent.toLong(), { onChange(step.copy(percent = it.toInt())) }, stringResource(R.string.level), 0L..100L, suffix = "%")
        }
        is Step.AdjustVolume -> {
            FormLabel(stringResource(R.string.stream))
            ChoiceChips(VolumeStream.entries, step.stream, { texts.stream(it) }, { onChange(step.copy(stream = it)) })
            NumberField(step.deltaPercent.toLong(), { onChange(step.copy(deltaPercent = it.toInt())) }, stringResource(R.string.delta), -100L..100L, suffix = "%")
        }
        is Step.SetRingerMode -> {
            FormLabel(stringResource(R.string.mode))
            ChoiceChips(RingerMode.entries, step.mode, { texts.ringer(it) }, { onChange(step.copy(mode = it)) })
        }
        is Step.SetDnd -> {
            FormLabel(stringResource(R.string.mode))
            ChoiceChips(DndMode.entries, step.mode, { texts.dnd(it) }, { onChange(step.copy(mode = it)) }, accent = Nx.Violet)
        }
        is Step.SetBrightness -> NumberField(step.percent.toLong(), { onChange(step.copy(percent = it.toInt())) }, stringResource(R.string.level), 0L..100L, suffix = "%")
        is Step.SetAutoBrightness -> OnOff(step.enabled) { onChange(step.copy(enabled = it)) }
        is Step.SetScreenTimeout -> NumberField(step.seconds.toLong(), { onChange(step.copy(seconds = it.toInt())) }, stringResource(R.string.duration), 5L..1800L, suffix = "sn")
        is Step.SetAutoRotate -> OnOff(step.enabled) { onChange(step.copy(enabled = it)) }
        is Step.SetTorch -> OnOff(step.enabled) { onChange(step.copy(enabled = it)) }
        is Step.OpenApp -> AppSelector(step.packageName, step.label, { p, l -> onChange(Step.OpenApp(p, l)) })
        is Step.OpenAppSettings -> AppSelector(step.packageName, step.label, { p, l -> onChange(Step.OpenAppSettings(p, l)) })
        is Step.OpenUrl -> {
            NexusField(step.url, { onChange(step.copy(url = it.trim())) }, stringResource(R.string.url), placeholder = "https://")
            AppSelector(step.packageName, null, { p, _ -> onChange(step.copy(packageName = p)) }, title = stringResource(R.string.open_with_optional))
            if (step.packageName != null) TextButton(onClick = { onChange(step.copy(packageName = null)) }) { Text(stringResource(R.string.default_browser), color = Nx.Cyan) }
        }
        is Step.OpenSettings -> {
            FormLabel(stringResource(R.string.screen))
            ChoiceChips(SettingsPanel.entries, step.panel, { texts.panel(it) }, { onChange(step.copy(panel = it)) })
        }
        is Step.GlobalAction -> {
            FormLabel(stringResource(R.string.action))
            ChoiceChips(GlobalNav.entries, step.action, { texts.nav(it) }, { onChange(step.copy(action = it)) })
        }
        is Step.TapText -> {
            NexusField(step.text, { onChange(step.copy(text = it)) }, stringResource(R.string.text_on_screen))
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = Space.sm)) {
                Text(stringResource(R.string.exact_match), color = Nx.Text, modifier = Modifier.weight(1f))
                NexusSwitch(step.exact, { onChange(step.copy(exact = it)) })
            }
        }
        is Step.TapViewId -> NexusField(step.viewId, { onChange(step.copy(viewId = it.trim())) }, stringResource(R.string.view_id), supporting = stringResource(R.string.view_id_hint))
        is Step.InputText -> {
            NexusField(step.text, { onChange(step.copy(text = it)) }, stringResource(R.string.text_to_type), singleLine = false)
            NexusField(step.fieldHint.orEmpty(), { onChange(step.copy(fieldHint = it.ifBlank { null })) }, stringResource(R.string.field_hint_optional))
            Text(stringResource(R.string.password_fields_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint, modifier = Modifier.padding(top = Space.xs))
        }
        is Step.Scroll -> {
            FormLabel(stringResource(R.string.direction))
            ChoiceChips(ScrollDirection.entries, step.direction, { texts.direction(it) }, { onChange(step.copy(direction = it)) })
        }
        is Step.WaitForText -> {
            NexusField(step.text, { onChange(step.copy(text = it)) }, stringResource(R.string.text_on_screen))
            NumberField(step.timeoutMs / 1000, { onChange(step.copy(timeoutMs = it * 1000)) }, stringResource(R.string.max_wait), 1L..120L, suffix = "sn")
        }
        is Step.WaitForApp -> {
            AppSelector(step.packageName, null, { p, _ -> onChange(step.copy(packageName = p)) })
            NumberField(step.timeoutMs / 1000, { onChange(step.copy(timeoutMs = it * 1000)) }, stringResource(R.string.max_wait), 1L..120L, suffix = "sn")
        }
        is Step.Wait -> NumberField(step.millis / 1000, { onChange(step.copy(millis = it * 1000)) }, stringResource(R.string.duration), 1L..600L, suffix = "sn")
        Step.CaptureScreen -> Text(stringResource(R.string.capture_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
        Step.StatusReport -> Text(stringResource(R.string.status_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
        Step.GetLocation -> Text(stringResource(R.string.location_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
        is Step.ShowMessage -> NexusField(step.text, { onChange(step.copy(text = it)) }, stringResource(R.string.message), singleLine = false)
        is Step.RunAutomation -> {
            FormLabel(stringResource(R.string.automation))
            if (automations.isEmpty()) Text(stringResource(R.string.no_other_automations), color = Nx.TextDim, style = MaterialTheme.typography.bodySmall)
            ChoiceChips(automations.map { it.id }, step.automationId, { id -> automations.first { it.id == id }.name }, { onChange(step.copy(automationId = it)) }, accent = Nx.Violet)
        }
    }
}

@Composable
private fun OnOff(value: Boolean, onChange: (Boolean) -> Unit) {
    FormLabel(stringResource(R.string.state))
    ChoiceChips(listOf(true, false), value, { stringResource(if (it) R.string.on else R.string.off) }, onChange)
}

private enum class CondType(val label: Int) {
    NONE(R.string.cond_none), BATTERY_BELOW(R.string.cond_type_battery_below), BATTERY_ABOVE(R.string.cond_type_battery_above),
    CHARGING(R.string.cond_type_charging), NETWORK(R.string.cond_type_network), WIFI(R.string.cond_type_wifi),
    TIME(R.string.cond_type_time), APP(R.string.cond_type_app), TEXT(R.string.cond_type_text);

    companion object {
        fun of(c: Condition?): CondType = when (c) {
            null -> NONE
            is Condition.BatteryBelow -> BATTERY_BELOW
            is Condition.BatteryAbove -> BATTERY_ABOVE
            is Condition.Charging -> CHARGING
            is Condition.NetworkConnected -> NETWORK
            is Condition.WifiConnected -> WIFI
            is Condition.TimeBetween -> TIME
            is Condition.AppInForeground -> APP
            is Condition.TextOnScreen -> TEXT
            is Condition.Not -> of(c.condition)
        }
    }

    fun create(): Condition? = when (this) {
        NONE -> null
        BATTERY_BELOW -> Condition.BatteryBelow(20)
        BATTERY_ABOVE -> Condition.BatteryAbove(80)
        CHARGING -> Condition.Charging(true)
        NETWORK -> Condition.NetworkConnected(true)
        WIFI -> Condition.WifiConnected(true)
        TIME -> Condition.TimeBetween(22 * 60, 7 * 60)
        APP -> Condition.AppInForeground("")
        TEXT -> Condition.TextOnScreen("")
    }
}

/** Koşul düzenleyici. "Tersini al" seçeneği koşulu [Condition.Not] ile sarar. */
@Composable
fun ConditionEditor(condition: Condition?, onChange: (Condition?) -> Unit) {
    val negated = condition is Condition.Not
    val inner = if (condition is Condition.Not) condition.condition else condition
    fun emit(c: Condition?, neg: Boolean = negated) = onChange(if (c != null && neg) Condition.Not(c) else c)

    ChoiceChips(CondType.entries, CondType.of(condition), { stringResource(it.label) }, { emit(it.create()) }, accent = Nx.Violet)
    when (inner) {
        null -> Unit
        is Condition.BatteryBelow -> NumberField(inner.percent.toLong(), { emit(Condition.BatteryBelow(it.toInt())) }, stringResource(R.string.battery_level), 1L..100L, suffix = "%")
        is Condition.BatteryAbove -> NumberField(inner.percent.toLong(), { emit(Condition.BatteryAbove(it.toInt())) }, stringResource(R.string.battery_level), 0L..99L, suffix = "%")
        is Condition.Charging -> ChoiceChips(listOf(true, false), inner.charging, { stringResource(if (it) R.string.cond_charging else R.string.cond_not_charging) }, { emit(Condition.Charging(it)) })
        is Condition.NetworkConnected -> ChoiceChips(listOf(true, false), inner.connected, { stringResource(if (it) R.string.cond_net else R.string.cond_no_net) }, { emit(Condition.NetworkConnected(it)) })
        is Condition.WifiConnected -> ChoiceChips(listOf(true, false), inner.connected, { stringResource(if (it) R.string.cond_wifi else R.string.cond_no_wifi) }, { emit(Condition.WifiConnected(it)) })
        is Condition.TimeBetween -> Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
            NumberField(inner.startMinute / 60L, { emit(inner.copy(startMinute = (it * 60 + inner.startMinute % 60).toInt())) }, stringResource(R.string.start_hour), 0L..23L, Modifier.weight(1f))
            NumberField(inner.startMinute % 60L, { emit(inner.copy(startMinute = (inner.startMinute / 60 * 60 + it).toInt())) }, stringResource(R.string.minute), 0L..59L, Modifier.weight(1f))
            NumberField(inner.endMinute / 60L, { emit(inner.copy(endMinute = (it * 60 + inner.endMinute % 60).toInt())) }, stringResource(R.string.end_hour), 0L..23L, Modifier.weight(1f))
            NumberField(inner.endMinute % 60L, { emit(inner.copy(endMinute = (inner.endMinute / 60 * 60 + it).toInt())) }, stringResource(R.string.minute), 0L..59L, Modifier.weight(1f))
        }
        is Condition.AppInForeground -> AppSelector(inner.packageName.ifBlank { null }, null, { p, _ -> emit(Condition.AppInForeground(p)) })
        is Condition.TextOnScreen -> NexusField(inner.text, { emit(Condition.TextOnScreen(it)) }, stringResource(R.string.text_on_screen))
        is Condition.Not -> Unit
    }
    if (inner != null) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = Space.sm)) {
            Text(stringResource(R.string.negate_condition), color = Nx.Text, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
            NexusSwitch(negated, { emit(inner, it) })
        }
    }
}

@Composable
fun CloseIcon(onClick: () -> Unit) = IconButton(onClick = onClick) { Icon(Icons.Rounded.Close, stringResource(R.string.cancel), tint = Nx.TextDim) }
