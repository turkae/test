package com.shadow.app

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Uygulama KAPALIYKEN bile yeni mesajı yakalayan ön plan servisi: ~30 sn'de bir Firestore'u (yalnızca yeni kayıtlar) sorgular.
 * Sunucu push'u (FCM) Cloud Functions/Blaze ister; Spark planında bu, mümkün olan en hızlı yoldur. Sessiz kalıcı bildirim zorunludur.
 */
class MessageService : Service() {
    @Volatile private var running = false
    private var thread: Thread? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!MessagePoller.enabled(this)) { stopSelf(); return START_NOT_STICKY }
        try {
            ServiceCompat.startForeground(this, Notifier.SERVICE_ID, Notifier.serviceNotification(this),
                when {
                    android.os.Build.VERSION.SDK_INT >= 34 -> ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                    android.os.Build.VERSION.SDK_INT >= 29 -> ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST
                    else -> 0
                })
        } catch (_: Exception) { stopSelf(); return START_NOT_STICKY }
        if (!running) {
            running = true
            thread = Thread {
                var failures = 0
                while (running && MessagePoller.enabled(applicationContext)) {
                    try { MessagePoller.poll(applicationContext); failures = 0 } catch (_: Exception) { failures++ }
                    // hata sürerse aralık uzar (en çok 5 dk): pil ve kota korunur
                    try { Thread.sleep(if (failures == 0) 30_000L else minOf(300_000L, 30_000L * (failures + 1))) } catch (_: InterruptedException) { break }
                }
                running = false
                stopSelf()
            }.also { it.isDaemon = true; it.start() }
        }
        return START_STICKY
    }

    override fun onDestroy() { running = false; thread?.interrupt(); super.onDestroy() }

    companion object {
        fun start(ctx: Context) { try { ContextCompat.startForegroundService(ctx, Intent(ctx, MessageService::class.java)) } catch (_: Exception) { /* arka plandan başlatılamadı: WorkManager devralır */ } }
        fun stop(ctx: Context) { ctx.stopService(Intent(ctx, MessageService::class.java)) }
    }
}
