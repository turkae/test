package com.shadow.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Telefon yeniden açılınca ya da uygulama güncellenince, bildirimler açıksa dinleyiciyi yeniden başlatır. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (MessagePoller.enabled(ctx)) { MessageService.start(ctx); MessageWorker.schedule(ctx) }
    }
}
