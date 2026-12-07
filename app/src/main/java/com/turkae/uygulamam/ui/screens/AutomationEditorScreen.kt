package com.turkae.uygulamam.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.navigation.NavHostController
import com.turkae.nexus.core.engine.PlanValidator
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.engine.ValidationIssue
import com.turkae.nexus.core.model.AccentColor
import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.FailurePolicy
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode
import com.turkae.nexus.core.model.Trigger
import com.turkae.nexus.core.model.TriggerSpec
import com.turkae.uygulamam.AppContainer
import com.turkae.uygulamam.R
import com.turkae.uygulamam.automation.StepTexts
import com.turkae.uygulamam.automation.StepType
import com.turkae.uygulamam.data.newId
import com.turkae.uygulamam.permissions.NexusPermission
import com.turkae.uygulamam.ui.LocalContainer
import com.turkae.uygulamam.ui.Routes
import com.turkae.uygulamam.ui.bottomInsetPadding
import com.turkae.uygulamam.ui.components.AccentIcon
import com.turkae.uygulamam.ui.components.AutomationIcons
import com.turkae.uygulamam.ui.components.ConfirmDialog
import com.turkae.uygulamam.ui.components.NeonButton
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.NexusSwitch
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.components.SectionTitle
import com.turkae.uygulamam.ui.containerViewModel
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space
import com.turkae.uygulamam.ui.theme.color
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

class EditorViewModel(private val c: AppContainer, private val id: String?) : ViewModel() {
    private val _draft = MutableStateFlow<Automation?>(null)
    val draft: StateFlow<Automation?> = _draft
    private val _issues = MutableStateFlow<List<ValidationIssue>>(emptyList())
    val issues: StateFlow<List<ValidationIssue>> = _issues
    val automations = c.automations.automations
    val permissions = c.permissions.state
    private var original: Automation? = null
    val isNew get() = original == null

    init {
        viewModelScope.launch {
            val loaded = id?.takeIf { it != "new" }?.let { c.automations.get(it) }
            original = loaded
            _draft.value = loaded ?: Automation(id = newId(), name = "")
        }
    }

    val dirty: Boolean get() = _draft.value != null && _draft.value != (original ?: Automation(_draft.value!!.id, ""))

    fun update(f: (Automation) -> Automation) { _draft.value = _draft.value?.let(f); _issues.value = emptyList() }

    fun validate(): Boolean {
        val d = _draft.value ?: return false
        val ids = c.automations.automations.value.map { it.id }.toSet()
        val list = buildList {
            if (d.name.isBlank()) add(ValidationIssue("-", c.context.getString(R.string.err_name_required)))
            if (d.steps.isEmpty()) add(ValidationIssue("-", c.context.getString(R.string.err_no_steps)))
            addAll(PlanValidator(ids + d.id).validate(d.steps))
            d.steps.forEach { n -> (n.step as? Step.RunAutomation)?.let { if (it.automationId == d.id) add(ValidationIssue("-", c.context.getString(R.string.err_self_reference))) } }
            d.triggers.forEach { t ->
                val pkg = when (val tr = t.trigger) { is Trigger.AppOpened -> tr.packageName; is Trigger.NotificationReceived -> tr.packageName; else -> null }
                if (pkg != null && pkg.isBlank()) add(ValidationIssue("-", c.context.getString(R.string.err_trigger_app_missing)))
            }
        }
        _issues.value = list
        return list.isEmpty()
    }

    suspend fun save(): Automation? {
        if (!validate()) return null
        val saved = c.automations.save(_draft.value!!.copy(name = _draft.value!!.name.trim()))
        original = saved
        _draft.value = saved
        return saved
    }

    fun saveAndRun() = viewModelScope.launch { save()?.let { c.runner.launch(it, RunSource.MANUAL) } }

    fun requiredPermissions(a: Automation): Set<NexusPermission> =
        a.steps.flatMap { n -> StepTexts.requiredPermissions(n.step) + (n.condition?.let { StepTexts.requiredPermissions(it) } ?: emptySet()) + n.fallback.flatMap { StepTexts.requiredPermissions(it.step) } }.toSet() +
            a.triggers.filter { it.enabled }.flatMap { StepTexts.requiredPermissions(it.trigger) } +
            (if (a.triggers.any { it.enabled && it.trigger is Trigger.TimeOfDay }) setOf(NexusPermission.EXACT_ALARM) else emptySet())
}

@Composable
fun AutomationEditorScreen(nav: NavHostController, id: String?) {
    val vm = containerViewModel(key = "editor-$id") { EditorViewModel(it, id) }
    val draft by vm.draft.collectAsStateWithLifecycle()
    val issues by vm.issues.collectAsStateWithLifecycle()
    val all by vm.automations.collectAsStateWithLifecycle()
    val perms by vm.permissions.collectAsStateWithLifecycle()
    val container = LocalContainer.current
    val context = LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()

    var picking by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<StepNode?>(null) }
    var editingTrigger by remember { mutableStateOf<TriggerSpec?>(null) }
    var confirmLeave by remember { mutableStateOf(false) }
    var savedToast by remember { mutableStateOf(false) }

    val leave: () -> Unit = { if (vm.dirty) { confirmLeave = true } else { nav.popBackStack() } }
    BackHandler(onBack = { leave() })

    val a = draft ?: return
    LaunchedEffect(savedToast) {
        if (savedToast) { android.widget.Toast.makeText(context, R.string.saved, android.widget.Toast.LENGTH_SHORT).show(); savedToast = false }
    }

    LazyColumn(contentPadding = bottomInsetPadding(32), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item {
            ScreenHeader(
                if (vm.isNew) stringResource(R.string.new_automation) else a.name.ifBlank { stringResource(R.string.automation) },
                subtitle = stringResource(R.string.editor),
                onBack = { leave() },
            ) {
                IconButton(onClick = { vm.update { it.copy(favorite = !it.favorite) } }) {
                    Icon(if (a.favorite) Icons.Rounded.Star else Icons.Rounded.StarBorder, stringResource(R.string.favorite), tint = if (a.favorite) Nx.Orange else Nx.TextDim)
                }
                IconButton(onClick = { scope.launch { if (vm.save() != null) savedToast = true } }) { Icon(Icons.Rounded.Check, stringResource(R.string.save), tint = Nx.Cyan) }
            }
        }
        item {
            NexusField(a.name, { v -> vm.update { it.copy(name = v.take(60)) } }, stringResource(R.string.name))
            NexusField(a.description, { v -> vm.update { it.copy(description = v.take(200)) } }, stringResource(R.string.description), singleLine = false)
            var kw by remember(a.id) { mutableStateOf(a.keywords.joinToString(", ")) }
            NexusField(
                kw,
                { v -> kw = v; vm.update { it.copy(keywords = v.split(',').map(String::trim).filter(String::isNotBlank).distinct().take(10)) } },
                stringResource(R.string.keywords), supporting = stringResource(R.string.keywords_hint),
            )
        }
        item {
            FormLabel(stringResource(R.string.icon))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                items(AutomationIcons.entries.toList(), key = { it.key }) { (key, icon) ->
                    val selected = key == a.icon
                    Box(
                        Modifier.size(44.dp).clip(RoundedCornerShape(12.dp))
                            .background(if (selected) a.color.color().copy(alpha = 0.2f) else Nx.Panel)
                            .border(1.dp, if (selected) a.color.color() else Nx.Line, RoundedCornerShape(12.dp))
                            .clickable { vm.update { it.copy(icon = key) } },
                        contentAlignment = Alignment.Center,
                    ) { Icon(icon, key, tint = if (selected) a.color.color() else Nx.TextDim) }
                }
            }
            FormLabel(stringResource(R.string.color))
            Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                AccentColor.entries.forEach { col ->
                    Box(
                        Modifier.size(34.dp).clip(CircleShape).background(col.color())
                            .border(3.dp, if (col == a.color) Nx.Text else Nx.Void, CircleShape)
                            .clickable { vm.update { it.copy(color = col) } },
                    )
                }
            }
        }

        item {
            SectionTitle(stringResource(R.string.steps_title, a.steps.size)) {
                TextButton(onClick = { picking = true }) { Icon(Icons.Rounded.Add, null, tint = Nx.Cyan); Text(stringResource(R.string.add_step), color = Nx.Cyan) }
            }
            if (a.steps.isEmpty()) {
                NeonCard(accent = Nx.Line, onClick = { picking = true }) {
                    Text(stringResource(R.string.no_steps_hint), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                }
            }
        }
        itemsIndexed(a.steps, key = { _, n -> n.id }) { i, n ->
            StepRow(
                index = i, node = n, last = i == a.steps.lastIndex,
                describe = { container.texts.describe(it) },
                describeCondition = { container.texts.describe(it) },
                onClick = { editing = n },
                onToggle = { en -> vm.update { d -> d.copy(steps = d.steps.map { if (it.id == n.id) it.copy(enabled = en) else it }) } },
                onMove = { up -> vm.update { d -> d.copy(steps = d.steps.toMutableList().apply { val t = if (up) i - 1 else i + 1; if (t in indices) add(t, removeAt(i)) }) } },
                onDelete = { vm.update { d -> d.copy(steps = d.steps.filter { it.id != n.id }) } },
            )
        }

        item {
            SectionTitle(stringResource(R.string.triggers_title), accent = Nx.Violet) {
                TextButton(onClick = { editingTrigger = TriggerSpec(newId(), Trigger.TimeOfDay(8, 0)) }) {
                    Icon(Icons.Rounded.Add, null, tint = Nx.Violet); Text(stringResource(R.string.add_trigger), color = Nx.Violet)
                }
            }
            if (a.triggers.isEmpty()) Text(stringResource(R.string.no_triggers_hint), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
        }
        items(a.triggers, key = { it.id }) { t ->
            NeonCard(accent = if (t.enabled) Nx.Violet else Nx.Line, onClick = { editingTrigger = t }, contentPadding = androidx.compose.foundation.layout.PaddingValues(Space.md)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Schedule, null, tint = if (t.enabled) Nx.Violet else Nx.TextFaint)
                    Spacer(Modifier.width(Space.md))
                    Text(container.texts.describe(t.trigger), style = MaterialTheme.typography.bodyMedium, color = Nx.Text, modifier = Modifier.weight(1f))
                    NexusSwitch(t.enabled, { en -> vm.update { d -> d.copy(triggers = d.triggers.map { if (it.id == t.id) it.copy(enabled = en) else it }) } })
                    IconButton(onClick = { vm.update { d -> d.copy(triggers = d.triggers.filter { it.id != t.id }) } }) { Icon(Icons.Rounded.Delete, null, tint = Nx.Red) }
                }
            }
        }

        item {
            val missing = vm.requiredPermissions(a).filter { perms[it] != true }
            if (missing.isNotEmpty()) {
                NeonCard(accent = Nx.Orange, onClick = { nav.navigate(Routes.PERMISSIONS) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.Security, null, tint = Nx.Orange)
                        Spacer(Modifier.width(Space.sm))
                        Column {
                            Text(stringResource(R.string.missing_permissions), style = MaterialTheme.typography.titleSmall, color = Nx.Orange)
                            Text(missing.joinToString(", ") { context.getString(it.title) }, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
                        }
                    }
                }
            }
            if (issues.isNotEmpty()) {
                Spacer(Modifier.height(Space.sm))
                NeonCard(accent = Nx.Red) {
                    Text(stringResource(R.string.fix_before_save), style = MaterialTheme.typography.titleSmall, color = Nx.Red)
                    issues.forEach { Text("• ${if (it.path == "-") "" else "[${it.path}] "}${it.message}", style = MaterialTheme.typography.bodySmall, color = Nx.TextDim) }
                }
            }
            Spacer(Modifier.height(Space.md))
            Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                NeonButton(stringResource(R.string.save), { scope.launch { if (vm.save() != null) savedToast = true } }, Modifier.weight(1f), icon = Icons.Rounded.Check)
                NeonButton(stringResource(R.string.save_and_test), { vm.saveAndRun() }, Modifier.weight(1f), icon = Icons.Rounded.PlayArrow, accent = Nx.Green)
            }
        }
    }

    if (picking) {
        StepPickerDialog(onPick = { s ->
            val node = StepNode(newId(), s)
            vm.update { it.copy(steps = it.steps + node) }
            editing = node
        }, onDismiss = { picking = false })
    }
    editing?.let { n ->
        StepEditDialog(
            initial = n, automations = all, selfId = a.id,
            onSave = { updated -> vm.update { d -> d.copy(steps = d.steps.map { if (it.id == updated.id) updated else it }) } },
            onDismiss = { editing = null },
        )
    }
    editingTrigger?.let { t ->
        TriggerEditDialog(t, onSave = { updated ->
            vm.update { d -> d.copy(triggers = if (d.triggers.any { it.id == updated.id }) d.triggers.map { if (it.id == updated.id) updated else it } else d.triggers + updated) }
        }, onDismiss = { editingTrigger = null })
    }
    if (confirmLeave) {
        ConfirmDialog(
            stringResource(R.string.discard_title), stringResource(R.string.discard_body), stringResource(R.string.discard),
            onConfirm = { nav.popBackStack() }, onDismiss = { confirmLeave = false }, danger = true,
        )
    }
}

@Composable
private fun StepRow(
    index: Int,
    node: StepNode,
    last: Boolean,
    describe: (Step) -> String,
    describeCondition: (com.turkae.nexus.core.model.Condition) -> String,
    onClick: () -> Unit,
    onToggle: (Boolean) -> Unit,
    onMove: (Boolean) -> Unit,
    onDelete: () -> Unit,
) {
    val type = StepType.of(node.step)
    val accent = if (node.enabled) Nx.Cyan else Nx.TextFaint
    NeonCard(accent = if (node.enabled) Nx.Line else Nx.Void, onClick = onClick, contentPadding = androidx.compose.foundation.layout.PaddingValues(Space.md)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("%02d".format(index + 1), style = MaterialTheme.typography.labelLarge, color = accent)
            Spacer(Modifier.width(Space.sm))
            AccentIcon(type.icon, accent, size = 34.dp)
            Spacer(Modifier.width(Space.md))
            Column(Modifier.weight(1f)) {
                Text(describe(node.step), style = MaterialTheme.typography.bodyMedium, color = if (node.enabled) Nx.Text else Nx.TextFaint, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(stringResource(type.title), style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint)
            }
            NexusSwitch(node.enabled, onToggle)
        }
        val extras = buildList {
            node.condition?.let { add(stringResource(R.string.pill_if, describeCondition(it))) }
            if (node.repeat > 1) add(stringResource(R.string.pill_repeat, node.repeat))
            if (node.delayAfterMs > 0) add(stringResource(R.string.pill_delay, node.delayAfterMs / 1000))
            if (node.onFailure != FailurePolicy.STOP) add(failureLabel(node.onFailure))
            if (node.fallback.isNotEmpty() && node.onFailure == FailurePolicy.FALLBACK) add(stringResource(R.string.pill_fallback, node.fallback.size))
        }
        if (extras.isNotEmpty()) {
            Spacer(Modifier.height(Space.xs))
            Row(horizontalArrangement = Arrangement.spacedBy(Space.xs)) { extras.take(3).forEach { Pill(it, Nx.Violet) } }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            if (index > 0) IconButton(onClick = { onMove(true) }) { Icon(Icons.Rounded.ArrowUpward, stringResource(R.string.move_up), tint = Nx.TextDim) }
            if (!last) IconButton(onClick = { onMove(false) }) { Icon(Icons.Rounded.ArrowDownward, stringResource(R.string.move_down), tint = Nx.TextDim) }
            IconButton(onClick = onDelete) { Icon(Icons.Rounded.Delete, stringResource(R.string.delete), tint = Nx.Red) }
        }
    }
}

private enum class TrigType(val label: Int) {
    TIME(R.string.trig_type_time), BATTERY(R.string.trig_type_battery), CHARGING(R.string.trig_type_charging),
    NETWORK(R.string.trig_type_network), APP(R.string.trig_type_app), NOTIFICATION(R.string.trig_type_notification);

    companion object {
        fun of(t: Trigger) = when (t) {
            is Trigger.TimeOfDay -> TIME
            is Trigger.BatteryLevel -> BATTERY
            is Trigger.ChargingChanged -> CHARGING
            is Trigger.NetworkChanged -> NETWORK
            is Trigger.AppOpened -> APP
            is Trigger.NotificationReceived -> NOTIFICATION
        }
    }

    fun create(): Trigger = when (this) {
        TIME -> Trigger.TimeOfDay(8, 0)
        BATTERY -> Trigger.BatteryLevel(20, true)
        CHARGING -> Trigger.ChargingChanged(true)
        NETWORK -> Trigger.NetworkChanged(false)
        APP -> Trigger.AppOpened("")
        NOTIFICATION -> Trigger.NotificationReceived("")
    }
}

@Composable
fun TriggerEditDialog(initial: TriggerSpec, onSave: (TriggerSpec) -> Unit, onDismiss: () -> Unit) {
    var spec by remember { mutableStateOf(initial) }
    val t = spec.trigger
    fun set(tr: Trigger) { spec = spec.copy(trigger = tr) }
    val dayNames = stringArrayResource(R.array.day_short)
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Nx.PanelHigh,
        title = { Text(stringResource(R.string.trigger)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                ChoiceChips(TrigType.entries, TrigType.of(t), { stringResource(it.label) }, { set(it.create()) }, accent = Nx.Violet)
                when (t) {
                    is Trigger.TimeOfDay -> {
                        Row(horizontalArrangement = Arrangement.spacedBy(Space.sm)) {
                            NumberField(t.hour.toLong(), { set(t.copy(hour = it.toInt())) }, stringResource(R.string.hour), 0L..23L, Modifier.weight(1f))
                            NumberField(t.minute.toLong(), { set(t.copy(minute = it.toInt())) }, stringResource(R.string.minute), 0L..59L, Modifier.weight(1f))
                        }
                        FormLabel(stringResource(R.string.days_hint))
                        ChoiceChips((1..7).toList(), null, { dayNames[it - 1] + if (it in t.days) " ✓" else "" }, { d ->
                            set(t.copy(days = if (d in t.days) t.days - d else t.days + d))
                        }, accent = Nx.Violet)
                        Text(stringResource(R.string.exact_alarm_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
                    }
                    is Trigger.BatteryLevel -> {
                        NumberField(t.threshold.toLong(), { set(t.copy(threshold = it.toInt())) }, stringResource(R.string.battery_level), 1L..100L, suffix = "%")
                        ChoiceChips(listOf(true, false), t.below, { stringResource(if (it) R.string.falls_below else R.string.rises_above) }, { set(t.copy(below = it)) }, accent = Nx.Violet)
                        Text(stringResource(R.string.periodic_check_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
                    }
                    is Trigger.ChargingChanged -> ChoiceChips(listOf(true, false), t.connected, { stringResource(if (it) R.string.trig_charging_on else R.string.trig_charging_off) }, { set(Trigger.ChargingChanged(it)) }, accent = Nx.Violet)
                    is Trigger.NetworkChanged -> ChoiceChips(listOf(true, false), t.connected, { stringResource(if (it) R.string.trig_net_on else R.string.trig_net_off) }, { set(Trigger.NetworkChanged(it)) }, accent = Nx.Violet)
                    is Trigger.AppOpened -> {
                        AppSelector(t.packageName.ifBlank { null }, null, { p, _ -> set(Trigger.AppOpened(p)) })
                        Text(stringResource(R.string.app_trigger_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
                    }
                    is Trigger.NotificationReceived -> {
                        AppSelector(t.packageName.ifBlank { null }, null, { p, _ -> set(t.copy(packageName = p)) })
                        NexusField(t.keyword.orEmpty(), { set(t.copy(keyword = it.ifBlank { null })) }, stringResource(R.string.keyword_optional))
                        Text(stringResource(R.string.notif_trigger_note), style = MaterialTheme.typography.bodySmall, color = Nx.TextFaint)
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { onSave(spec); onDismiss() }) { Text(stringResource(R.string.apply), color = Nx.Violet) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel), color = Nx.TextDim) } },
    )
}
