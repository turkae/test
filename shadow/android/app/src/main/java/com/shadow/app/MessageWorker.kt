package com.shadow.app

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/** Arka planda yaklaşık 15 dakikada bir yeni mesajları denetler (Android'in WorkManager alt sınırı). */
class MessageWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result = try {
        if (MessagePoller.enabled(applicationContext)) MessagePoller.poll(applicationContext)
        Result.success()
    } catch (_: java.io.IOException) { Result.retry() }
    catch (_: Exception) { Result.success() }

    companion object {
        private const val NAME = "shadow-messages"
        fun schedule(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<MessageWorker>(15, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.UPDATE, req)
        }
        fun cancel(ctx: Context) { WorkManager.getInstance(ctx).cancelUniqueWork(NAME) }
    }
}
