package com.turkae.uygulamam.automation

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.ForegroundInfo
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.turkae.nexus.core.engine.AutomationEngine
import com.turkae.nexus.core.engine.RunControl
import com.turkae.nexus.core.engine.RunEvent
import com.turkae.nexus.core.engine.RunReport
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.engine.RunStatus
import com.turkae.nexus.core.model.Automation
import com.turkae.uygulamam.MainActivity
import com.turkae.uygulamam.NexusApp
import com.turkae.uygulamam.R
import com.turkae.uygulamam.data.HistoryRepository
import com.turkae.uygulamam.logging.NexusLog
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

data class ActiveRun(
    val automationId: String,
    val name: String,
    val label: String,
    val index: Int,
    val total: Int,
    val paused: Boolean,
    val source: RunSource,
)

/**
 * Otomasyonları sırayla (aynı anda tek otomasyon) çalıştırır; durdurma, duraklatma ve
 * geçmiş kaydını yönetir.
 */
class AutomationRunner(
    private val scope: CoroutineScope,
    private val engine: AutomationEngine,
    private val history: HistoryRepository,
    private val notifier: RunNotifier,
) {
    private val mutex = Mutex()
    private val _active = MutableStateFlow<ActiveRun?>(null)
    val active: StateFlow<ActiveRun?> = _active

    private val _reports = MutableSharedFlow<RunReport>(extraBufferCapacity = 8)
    val reports: SharedFlow<RunReport> = _reports

    @Volatile private var currentJob: Job? = null
    @Volatile private var control: RunControl? = null

    fun launch(automation: Automation, source: RunSource): Job = scope.launch { execute(automation, source) }

    /** Uygulama kapsamında çalıştırır (ekrandan çıkılsa da sürer) ve raporu döndürür; komut ekranı sonucu bunu bekleyerek gösterir. */
    fun launchForResult(automation: Automation, source: RunSource): kotlinx.coroutines.Deferred<RunReport?> =
        scope.async { execute(automation, source) }

    /** Otomasyonu çalıştırır ve bitmesini bekler. Durdurulursa null döner. */
    suspend fun execute(automation: Automation, source: RunSource): RunReport? = mutex.withLock {
        val ctl = RunControl()
        control = ctl
        try {
            coroutineScope {
                val deferred = async(Dispatchers.Default) {
                    engine.run(automation, source, ctl) { event -> onEvent(event, automation, source) }
                }
                currentJob = deferred
                deferred.await()
            }
        } catch (e: CancellationException) {
            if (currentJob?.isCancelled != true) throw e
            null
        } finally {
            _active.value = null
            control = null
            currentJob = null
            notifier.cancelOngoing()
        }
    }

    private suspend fun onEvent(event: RunEvent, automation: Automation, source: RunSource) {
        val background = source == RunSource.TRIGGER || source == RunSource.TILE
        when (event) {
            is RunEvent.Started -> _active.value = ActiveRun(automation.id, automation.name, "", 0, event.totalSteps, false, source)
            is RunEvent.StepStarted -> {
                _active.update { it?.copy(label = event.label, index = maxOf(it.index, event.index)) }
                if (background) notifier.ongoing(automation.name, event.label, event.index, event.total)
            }
            is RunEvent.StepFinished -> Unit
            is RunEvent.PausedChanged -> Unit
            is RunEvent.Finished -> {
                val r = event.report
                runCatching { withContext(Dispatchers.IO) { history.record(r) } }
                    .onFailure { NexusLog.e("Runner", "Geçmiş kaydedilemedi", it) }
                NexusLog.i("Runner", "\"${r.automationName}\" ${r.status} (${r.successCount} başarılı, ${r.failedCount} hatalı, kaynak ${r.source})")
                _reports.tryEmit(r)
                if (background || r.source == RunSource.SHORTCUT) notifier.result(r)
            }
        }
    }

    fun pause() {
        control?.pause()
        _active.update { it?.copy(paused = true) }
    }

    fun resume() {
        control?.resume()
        _active.update { it?.copy(paused = false) }
    }

    fun stop() {
        currentJob?.cancel()
    }

    val isRunning: Boolean get() = _active.value != null
}

class RunNotifier(private val context: Context) {
    private val manager = NotificationManagerCompat.from(context)

    init {
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_RUNS, context.getString(R.string.channel_runs), NotificationManager.IMPORTANCE_LOW),
        )
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL_MESSAGES, context.getString(R.string.channel_messages), NotificationManager.IMPORTANCE_DEFAULT),
        )
    }

    private fun canPost(): Boolean =
        (Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            manager.areNotificationsEnabled()

    private fun post(id: Int, notification: Notification): Boolean {
        if (!canPost()) return false
        return try {
            manager.notify(id, notification)
            true
        } catch (e: SecurityException) {
            false
        }
    }

    private fun openApp(): PendingIntent = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun stopAction(): PendingIntent = PendingIntent.getBroadcast(
        context, 1, Intent(context, StopRunReceiver::class.java),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    fun foreground(name: String): Notification = NotificationCompat.Builder(context, CHANNEL_RUNS)
        .setSmallIcon(R.drawable.ic_nexus_bolt)
        .setContentTitle(context.getString(R.string.notif_running, name))
        .setOngoing(true)
        .setContentIntent(openApp())
        .addAction(0, context.getString(R.string.action_stop), stopAction())
        .build()

    fun ongoing(name: String, label: String, index: Int, total: Int) {
        post(
            ID_ONGOING,
            NotificationCompat.Builder(context, CHANNEL_RUNS)
                .setSmallIcon(R.drawable.ic_nexus_bolt)
                .setContentTitle(context.getString(R.string.notif_running, name))
                .setContentText(label)
                .setProgress(total.coerceAtLeast(1), index.coerceAtMost(total), false)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(openApp())
                .addAction(0, context.getString(R.string.action_stop), stopAction())
                .build(),
        )
    }

    fun cancelOngoing() = manager.cancel(ID_ONGOING)

    fun result(report: RunReport) {
        val statusText = context.getString(
            when (report.status) {
                RunStatus.SUCCESS -> R.string.status_success
                RunStatus.PARTIAL -> R.string.status_partial
                RunStatus.FAILED -> R.string.status_failed
                RunStatus.CANCELLED -> R.string.status_cancelled
            },
        )
        val failed = report.entries.firstOrNull { it.status == com.turkae.nexus.core.engine.EntryStatus.FAILED }
        post(
            ID_RESULT,
            NotificationCompat.Builder(context, CHANNEL_RUNS)
                .setSmallIcon(R.drawable.ic_nexus_bolt)
                .setContentTitle("${report.automationName} · $statusText")
                .setContentText(failed?.let { "${it.label}: ${it.detail}" } ?: context.getString(R.string.notif_steps_done, report.successCount))
                .setStyle(NotificationCompat.BigTextStyle().bigText(failed?.let { "${it.label}: ${it.detail}" } ?: context.getString(R.string.notif_steps_done, report.successCount)))
                .setContentIntent(openApp())
                .setAutoCancel(true)
                .build(),
        )
    }

    /** Otomasyon "Mesaj göster" adımı. Bildirim izni yoksa kısa ekran mesajı gösterir. */
    suspend fun message(text: String): Boolean {
        val posted = post(
            (System.currentTimeMillis() % 100_000).toInt() + 1_000,
            NotificationCompat.Builder(context, CHANNEL_MESSAGES)
                .setSmallIcon(R.drawable.ic_nexus_bolt)
                .setContentTitle(context.getString(R.string.app_name))
                .setContentText(text)
                .setStyle(NotificationCompat.BigTextStyle().bigText(text))
                .setAutoCancel(true)
                .build(),
        )
        if (!posted) withContext(Dispatchers.Main) { Toast.makeText(context, text, Toast.LENGTH_LONG).show() }
        return posted
    }

    companion object {
        const val CHANNEL_RUNS = "nexus_runs"
        const val CHANNEL_MESSAGES = "nexus_messages"
        const val ID_ONGOING = 41
        const val ID_RESULT = 42
        const val ID_FOREGROUND = 43
    }
}

/** Bildirimdeki "Durdur" düğmesi. */
class StopRunReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        (context.applicationContext as NexusApp).container.runner.stop()
    }
}

/** Tetikleyicilerden gelen çalıştırmalar; süreç arka plandayken de tamamlanabilmesi için WorkManager ile. */
class RunAutomationWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as NexusApp).container
        val id = inputData.getString(KEY_ID) ?: return Result.failure()
        val source = runCatching { RunSource.valueOf(inputData.getString(KEY_SOURCE).orEmpty()) }.getOrDefault(RunSource.TRIGGER)
        val automation = container.automations.get(id) ?: return Result.failure()
        container.runner.execute(automation, source)
        return Result.success()
    }

    override suspend fun getForegroundInfo(): ForegroundInfo {
        val container = (applicationContext as NexusApp).container
        val notification = container.notifier.foreground(inputData.getString(KEY_NAME).orEmpty())
        return if (Build.VERSION.SDK_INT >= 29) {
            ForegroundInfo(RunNotifier.ID_FOREGROUND, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            ForegroundInfo(RunNotifier.ID_FOREGROUND, notification)
        }
    }

    companion object {
        private const val KEY_ID = "automation_id"
        private const val KEY_SOURCE = "source"
        private const val KEY_NAME = "name"

        fun enqueue(context: Context, automation: Automation, source: RunSource) {
            val request = OneTimeWorkRequestBuilder<RunAutomationWorker>()
                .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
                .setInputData(workDataOf(KEY_ID to automation.id, KEY_SOURCE to source.name, KEY_NAME to automation.name))
                .addTag("run")
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("run-${automation.id}", ExistingWorkPolicy.KEEP, request)
        }
    }
}
