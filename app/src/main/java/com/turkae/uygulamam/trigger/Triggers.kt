package com.turkae.uygulamam.trigger

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.turkae.nexus.core.command.TurkishText
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.Trigger
import com.turkae.nexus.core.schedule.Schedule
import com.turkae.uygulamam.NexusApp
import com.turkae.uygulamam.automation.RunAutomationWorker
import com.turkae.uygulamam.data.AutomationRepository
import com.turkae.uygulamam.data.SettingsStore
import com.turkae.uygulamam.device.DeviceStatusRepository
import com.turkae.uygulamam.logging.NexusLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import java.time.ZonedDateTime
import java.util.concurrent.TimeUnit

/**
 * Olayları otomasyonlarla eşleştirir ve tetiklenen otomasyonu WorkManager ile çalıştırır.
 * Aynı otomasyon 30 sn içinde ikinci kez tetiklenmez.
 */
class TriggerDispatcher(
    private val context: Context,
    private val automations: AutomationRepository,
    private val settings: SettingsStore,
    private val scope: CoroutineScope,
) {
    private val lastFired = mutableMapOf<String, Long>()

    private fun fire(automation: Automation, reason: String) {
        val now = System.currentTimeMillis()
        synchronized(lastFired) {
            if (now - (lastFired[automation.id] ?: 0) < DEBOUNCE_MS) return
            lastFired[automation.id] = now
        }
        NexusLog.i("Trigger", "\"${automation.name}\" tetiklendi: $reason")
        RunAutomationWorker.enqueue(context, automation, RunSource.TRIGGER)
    }

    private fun dispatch(reason: String, match: (Trigger) -> Boolean) {
        scope.launch(Dispatchers.Default) {
            if (settings.current().triggersSuspended) return@launch
            val list = automations.automations.value.ifEmpty { automations.getAll() }
            list.filter { a -> a.triggers.any { it.enabled && match(it.trigger) } }.forEach { fire(it, reason) }
        }
    }

    fun onAppOpened(packageName: String) = dispatch("uygulama açıldı") { it is Trigger.AppOpened && it.packageName == packageName }

    fun onNotification(packageName: String, title: String?, text: String?) {
        val content = TurkishText.normalize("${title.orEmpty()} ${text.orEmpty()}")
        dispatch("bildirim") { t ->
            t is Trigger.NotificationReceived && t.packageName == packageName &&
                (t.keyword.isNullOrBlank() || content.contains(TurkishText.normalize(t.keyword!!)))
        }
    }

    fun onTime(automationId: String, triggerId: String) {
        scope.launch(Dispatchers.Default) {
            if (settings.current().triggersSuspended) return@launch
            val a = automations.get(automationId) ?: return@launch
            if (a.triggers.any { it.id == triggerId && it.enabled }) fire(a, "zaman")
        }
    }

    fun onStateChange(previous: StateSnapshot?, current: StateSnapshot) {
        if (previous == null) return
        dispatch("cihaz durumu") { t ->
            when (t) {
                is Trigger.BatteryLevel -> Schedule.batteryCrossed(previous.battery, current.battery, t.threshold, t.below)
                is Trigger.ChargingChanged -> previous.charging != current.charging && current.charging == t.connected
                is Trigger.NetworkChanged -> previous.connected != current.connected && current.connected == t.connected
                else -> false
            }
        }
    }

    companion object { private const val DEBOUNCE_MS = 30_000L }
}

data class StateSnapshot(val battery: Int, val charging: Boolean, val connected: Boolean)

/**
 * Pil / şarj / ağ değişimlerini izler. Süreç açıkken (ör. erişilebilirlik veya bildirim hizmeti etkinse)
 * anlık çalışır; süreç kapalıyken 15 dakikalık WorkManager kontrolü devreye girer.
 */
class StateTriggerMonitor(
    private val context: Context,
    private val device: DeviceStatusRepository,
    private val automations: AutomationRepository,
    private val dispatcher: TriggerDispatcher,
    private val scope: CoroutineScope,
) {
    private val prefs = context.getSharedPreferences("trigger_state", Context.MODE_PRIVATE)
    private var job: Job? = null

    fun start() {
        scope.launch {
            automations.automations
                .map { list -> list.any { a -> a.triggers.any { it.enabled && it.trigger.isStateTrigger() } } }
                .distinctUntilChanged()
                .collect { needed -> if (needed) begin() else end() }
        }
    }

    private fun begin() {
        if (job != null) return
        job = scope.launch {
            combine(device.battery, device.network) { b, n -> StateSnapshot(b?.level ?: 0, b?.charging == true, n.connected) }
                .distinctUntilChanged()
                .collect { evaluate(it) }
        }
        StateCheckWorker.schedule(context)
    }

    private fun end() {
        job?.cancel()
        job = null
        StateCheckWorker.cancel(context)
    }

    @Synchronized
    fun evaluate(current: StateSnapshot) {
        val previous = if (prefs.contains("battery")) {
            StateSnapshot(prefs.getInt("battery", 0), prefs.getBoolean("charging", false), prefs.getBoolean("connected", false))
        } else null
        prefs.edit().putInt("battery", current.battery).putBoolean("charging", current.charging).putBoolean("connected", current.connected).apply()
        if (previous != null && previous != current) dispatcher.onStateChange(previous, current)
    }

    private fun Trigger.isStateTrigger() = this is Trigger.BatteryLevel || this is Trigger.ChargingChanged || this is Trigger.NetworkChanged
}

class StateCheckWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val c = (applicationContext as NexusApp).container
        val b = c.device.batteryNow() ?: return Result.success()
        c.stateMonitor.evaluate(StateSnapshot(b.level, b.charging, c.device.networkNow().connected))
        return Result.success()
    }

    companion object {
        private const val NAME = "state-trigger-check"
        fun schedule(context: Context) {
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                NAME, ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<StateCheckWorker>(15, TimeUnit.MINUTES).build(),
            )
        }
        fun cancel(context: Context) = WorkManager.getInstance(context).cancelUniqueWork(NAME)
    }
}

/** Zamanlı tetikleyiciler için AlarmManager. Kesin alarm izni yoksa yaklaşık zamanlama kullanılır. */
class TriggerScheduler(private val context: Context) {
    private val alarms = context.getSystemService(AlarmManager::class.java)
    private val prefs = context.getSharedPreferences("trigger_alarms", Context.MODE_PRIVATE)

    fun canExact(): Boolean = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()

    @Synchronized
    fun rescheduleAll(list: List<Automation>, suspended: Boolean) {
        prefs.getStringSet(KEY, emptySet()).orEmpty().forEach { code ->
            code.toIntOrNull()?.let { alarms.cancel(pending(it, null, null)) }
        }
        val scheduled = mutableSetOf<String>()
        if (!suspended) {
            val now = ZonedDateTime.now()
            list.forEach { a ->
                a.triggers.filter { it.enabled }.forEach { spec ->
                    val t = spec.trigger as? Trigger.TimeOfDay ?: return@forEach
                    val at = Schedule.nextOccurrence(now, t).toInstant().toEpochMilli()
                    val code = (a.id + spec.id).hashCode()
                    val pi = pending(code, a.id, spec.id)
                    try {
                        if (canExact()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
                        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
                        scheduled += code.toString()
                    } catch (e: SecurityException) {
                        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
                        scheduled += code.toString()
                    }
                }
            }
        }
        prefs.edit().putStringSet(KEY, scheduled).apply()
    }

    private fun pending(code: Int, automationId: String?, triggerId: String?): PendingIntent {
        val intent = Intent(context, AlarmReceiver::class.java).setAction(ACTION)
        if (automationId != null) intent.putExtra(EXTRA_AUTOMATION, automationId).putExtra(EXTRA_TRIGGER, triggerId)
        return PendingIntent.getBroadcast(context, code, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    companion object {
        private const val KEY = "codes"
        const val ACTION = "com.turkae.uygulamam.TRIGGER_ALARM"
        const val EXTRA_AUTOMATION = "automation_id"
        const val EXTRA_TRIGGER = "trigger_id"
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val container = (context.applicationContext as NexusApp).container
        val automationId = intent.getStringExtra(TriggerScheduler.EXTRA_AUTOMATION) ?: return
        val triggerId = intent.getStringExtra(TriggerScheduler.EXTRA_TRIGGER) ?: return
        val pending = goAsync()
        container.appScope.launch {
            try {
                container.triggers.onTime(automationId, triggerId)
                container.scheduler.rescheduleAll(container.automations.getAll(), container.settings.current().triggersSuspended)
            } finally {
                pending.finish()
            }
        }
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val container = (context.applicationContext as NexusApp).container
        val pending = goAsync()
        container.appScope.launch {
            try {
                container.scheduler.rescheduleAll(container.automations.getAll(), container.settings.current().triggersSuspended)
                NexusLog.i("Trigger", "Zamanlayıcılar yeniden kuruldu (${intent.action})")
            } finally {
                pending.finish()
            }
        }
    }
}
