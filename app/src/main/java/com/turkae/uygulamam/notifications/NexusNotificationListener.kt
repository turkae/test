package com.turkae.uygulamam.notifications

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.turkae.uygulamam.NexusApp
import com.turkae.uygulamam.logging.NexusLog
import kotlinx.coroutines.launch

/**
 * Kullanıcı izniyle bildirimleri dinler. Varsayılan olarak yalnızca uygulama ve zaman kaydedilir;
 * başlık/metin saklama ayarlardan açılırsa (gizli bildirimler hariç) kaydedilir.
 * Tetikleyici anahtar kelime eşleşmesi bellekte yapılır, içerik kaydedilmez.
 */
class NexusNotificationListener : NotificationListenerService() {

    override fun onListenerConnected() {
        NexusLog.i("Notif", "Bildirim dinleyici bağlandı")
    }

    override fun onListenerDisconnected() {
        NexusLog.w("Notif", "Bildirim dinleyici bağlantısı kesildi")
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return
        if (sbn.packageName == packageName) return
        val n = sbn.notification ?: return
        if (n.flags and Notification.FLAG_ONGOING_EVENT != 0) return
        if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return

        val title = n.extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val text = n.extras?.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        val allowContent = n.visibility != Notification.VISIBILITY_SECRET
        val container = (application as NexusApp).container
        container.triggers.onNotification(sbn.packageName, title, text)
        container.appScope.launch {
            runCatching {
                container.notificationsRepo.record(sbn.packageName, container.apps.label(sbn.packageName), title, text, allowContent)
            }.onFailure { NexusLog.e("Notif", "Bildirim kaydedilemedi", it) }
        }
    }
}
