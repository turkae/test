package com.turkae.uygulamam

import android.content.Context
import com.turkae.nexus.core.engine.AutomationEngine
import com.turkae.uygulamam.accessibility.AccessibilityBridge
import com.turkae.uygulamam.ai.CommandCenter
import com.turkae.uygulamam.automation.AndroidConditionEvaluator
import com.turkae.uygulamam.automation.AndroidStepExecutor
import com.turkae.uygulamam.automation.AutomationRunner
import com.turkae.uygulamam.automation.DefaultAutomations
import com.turkae.uygulamam.automation.RunNotifier
import com.turkae.uygulamam.automation.StepTexts
import com.turkae.uygulamam.data.AutomationRepository
import com.turkae.uygulamam.data.HistoryRepository
import com.turkae.uygulamam.data.NotificationRepository
import com.turkae.uygulamam.data.SecretStore
import com.turkae.uygulamam.data.SettingsStore
import com.turkae.uygulamam.data.db.NexusDatabase
import com.turkae.uygulamam.device.AppCatalog
import com.turkae.uygulamam.device.DeviceStatusRepository
import com.turkae.uygulamam.device.Launcher
import com.turkae.uygulamam.device.SystemController
import com.turkae.uygulamam.logging.NexusLog
import com.turkae.uygulamam.permissions.PermissionCenter
import com.turkae.uygulamam.shortcuts.ShortcutPublisher
import com.turkae.uygulamam.trigger.StateTriggerMonitor
import com.turkae.uygulamam.trigger.TriggerDispatcher
import com.turkae.uygulamam.trigger.TriggerScheduler
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/** Elle bağımlılık enjeksiyonu: tüm uzun ömürlü nesneler burada tek kez oluşturulur. */
class AppContainer(val context: Context) {
    val appScope = CoroutineScope(
        SupervisorJob() + Dispatchers.Default + CoroutineExceptionHandler { _, e -> NexusLog.e("Scope", "Yakalanmamış hata", e) },
    )

    val db = NexusDatabase.create(context).also { NexusLog.init(it.logs(), appScope) }
    val settings = SettingsStore(context, appScope)
    val secrets = SecretStore(context)
    val automations = AutomationRepository(db.automations(), appScope)
    val history = HistoryRepository(db.history())
    val notificationsRepo = NotificationRepository(db.notifications(), settings)

    val device = DeviceStatusRepository(context, appScope)
    val system = SystemController(context)
    val launcher = Launcher(context)
    val apps = AppCatalog(context)
    val permissions = PermissionCenter(context, apps)
    val notifier = RunNotifier(context)

    val texts = StepTexts(
        context,
        automationName = { id -> automations.automations.value.firstOrNull { it.id == id }?.name },
        appLabel = apps::label,
    )
    val executor = AndroidStepExecutor(context, system, launcher, apps, device, notifier, com.turkae.uygulamam.device.LocationReader(context))
    val engine = AutomationEngine(
        executor = executor,
        conditions = AndroidConditionEvaluator(device),
        resolver = { id -> automations.get(id) },
        describer = { step -> texts.describe(step) },
    )
    val runner = AutomationRunner(appScope, engine, history, notifier)

    val scheduler = TriggerScheduler(context)
    val triggers = TriggerDispatcher(context, automations, settings, appScope)
    val stateMonitor = StateTriggerMonitor(context, device, automations, triggers, appScope)
    val commands = CommandCenter(apps, automations, settings, secrets, permissions)

    fun start() {
        AccessibilityBridge.onAppOpened = { pkg -> triggers.onAppOpened(pkg) }
        appScope.launch { seedIfNeeded() }
        appScope.launch {
            combine(automations.automations.drop(1), settings.settings.map { it.triggersSuspended }.distinctUntilChanged()) { list, suspended ->
                list to suspended
            }.collect { (list, suspended) ->
                runCatching { scheduler.rescheduleAll(list, suspended) }.onFailure { NexusLog.e("Trigger", "Zamanlama kurulamadı", it) }
                ShortcutPublisher.publish(context, list.filter { it.favorite })
            }
        }
        stateMonitor.start()
        system.watchTorch()
    }

    private suspend fun seedIfNeeded() {
        if (settings.current().seeded) return
        if (automations.count() == 0) DefaultAutomations.create(context).forEach { automations.save(it) }
        settings.markSeeded()
        NexusLog.i("App", "Örnek otomasyonlar eklendi")
    }
}
