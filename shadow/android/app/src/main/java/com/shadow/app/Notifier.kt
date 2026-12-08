package com.shadow.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** Sesli "yeni mesaj" bildirimi. Kanal bir kez oluşturulur; izin verilmemişse sessizce hiçbir şey yapmaz. */
object Notifier {
    private const val CHANNEL = "messages"
    private const val ID = 4101

    private fun ensureChannel(ctx: Context) {
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL) != null) return
        val ch = NotificationChannel(CHANNEL, "Yeni mesajlar", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Anonim mesaj geldiğinde sesli bildirim"
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            enableVibration(true)
        }
        nm.createNotificationChannel(ch)
    }

    fun allowed(ctx: Context): Boolean = NotificationManagerCompat.from(ctx).areNotificationsEnabled()

    const val SERVICE_CHANNEL = "listener"
    const val SERVICE_ID = 4100

    /** Arka plan dinleyicinin sessiz, kalıcı bildirimi (Android bunu zorunlu tutar; kapalı uygulamada mesaj yakalamanın bedeli). */
    fun serviceNotification(ctx: Context): android.app.Notification {
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(SERVICE_CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(SERVICE_CHANNEL, "Mesaj dinleme", NotificationManager.IMPORTANCE_MIN).apply {
                description = "Uygulama kapalıyken yeni mesajları yakalar (sessiz)"; setShowBadge(false)
            })
        }
        val open = Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.BASE_URL + "/app/inbox")).setPackage(ctx.packageName)
        val pi = PendingIntent.getActivity(ctx, 1, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        return NotificationCompat.Builder(ctx, SERVICE_CHANNEL)
            .setSmallIcon(android.R.drawable.stat_notify_chat).setContentTitle("SHADOW mesajları dinleniyor")
            .setContentText("Yeni mesaj gelince bildirim alırsın").setPriority(NotificationCompat.PRIORITY_MIN)
            .setOngoing(true).setSilent(true).setContentIntent(pi).build()
    }

    fun show(ctx: Context, title: String, body: String, id: Int = ID, path: String = "/app/inbox") {
        if (!allowed(ctx)) return
        ensureChannel(ctx)
        val open = Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.BASE_URL + path)).setPackage(ctx.packageName)
        val pi = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle(title.take(60))
            .setContentText(body.take(160))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        try { NotificationManagerCompat.from(ctx).notify(id, n) } catch (_: SecurityException) { /* izin yok */ }
    }
}
