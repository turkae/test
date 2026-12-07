package com.turkae.uygulamam.device

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.os.Build
import android.os.Process
import android.util.LruCache
import androidx.core.graphics.drawable.toBitmap
import com.turkae.nexus.core.command.AppRef
import com.turkae.nexus.core.command.CommandParser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.text.Collator
import java.util.Calendar
import java.util.Locale

data class InstalledApp(val label: String, val packageName: String, val system: Boolean)

data class AppUsage(val packageName: String, val label: String, val foregroundMs: Long, val lastUsed: Long)

class AppCatalog(private val context: Context) {
    private val pm = context.packageManager
    private val mutex = Mutex()
    private var cache: List<InstalledApp>? = null
    private var cacheTime = 0L
    private val icons = LruCache<String, Bitmap>(120)

    suspend fun launchableApps(force: Boolean = false): List<InstalledApp> = mutex.withLock {
        val now = System.currentTimeMillis()
        cache?.takeIf { !force && now - cacheTime < 60_000 }?.let { return it }
        val list = withContext(Dispatchers.IO) {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
            val collator = Collator.getInstance(Locale.forLanguageTag("tr"))
            pm.queryIntentActivities(intent, 0)
                .map { ri ->
                    InstalledApp(
                        label = ri.loadLabel(pm).toString(),
                        packageName = ri.activityInfo.packageName,
                        system = (ri.activityInfo.applicationInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0,
                    )
                }
                .distinctBy { it.packageName }
                .filter { it.packageName != context.packageName }
                .sortedWith { a, b -> collator.compare(a.label, b.label) }
        }
        cache = list
        cacheTime = now
        list
    }

    suspend fun appRefs(): List<AppRef> = launchableApps().map { AppRef(it.label, it.packageName) }

    suspend fun resolve(packageName: String?, label: String?): InstalledApp? {
        val apps = launchableApps()
        packageName?.let { pkg -> apps.firstOrNull { it.packageName == pkg }?.let { return it } }
        if (label.isNullOrBlank()) return null
        val ref = CommandParser.findBestApp(apps.map { AppRef(it.label, it.packageName) }, label) ?: return null
        return apps.firstOrNull { it.packageName == ref.packageName }
    }

    fun label(packageName: String): String = runCatching {
        pm.getApplicationLabel(pm.getApplicationInfo(packageName, 0)).toString()
    }.getOrDefault(packageName)

    fun launchIntent(packageName: String): Intent? = pm.getLaunchIntentForPackage(packageName)

    suspend fun icon(packageName: String): Bitmap? {
        icons.get(packageName)?.let { return it }
        return withContext(Dispatchers.IO) {
            runCatching { pm.getApplicationIcon(packageName).toBitmap(96, 96) }.getOrNull()?.also { icons.put(packageName, it) }
        }
    }

    fun hasUsageAccess(): Boolean {
        val ops = context.getSystemService(AppOpsManager::class.java)
        val mode = if (Build.VERSION.SDK_INT >= 29) {
            ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        } else {
            @Suppress("DEPRECATION")
            ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    /** Bugünkü ön plan kullanım süreleri. Kullanım erişimi yoksa boş liste. */
    suspend fun usageToday(): List<AppUsage> = withContext(Dispatchers.IO) {
        if (!hasUsageAccess()) return@withContext emptyList()
        val usm = context.getSystemService(UsageStatsManager::class.java)
        val start = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val stats = usm.queryAndAggregateUsageStats(start, System.currentTimeMillis())
        stats.values
            .filter { it.totalTimeInForeground > 30_000 && it.packageName != context.packageName }
            .map { AppUsage(it.packageName, label(it.packageName), it.totalTimeInForeground, it.lastTimeUsed) }
            .sortedByDescending { it.foregroundMs }
    }

    /** Son 24 saatte kullanılan uygulamalar (en yeni önce). */
    suspend fun recentApps(limit: Int = 12): List<AppUsage> = withContext(Dispatchers.IO) {
        if (!hasUsageAccess()) return@withContext emptyList()
        val usm = context.getSystemService(UsageStatsManager::class.java)
        val now = System.currentTimeMillis()
        val launchable = launchableApps().map { it.packageName }.toSet()
        usm.queryAndAggregateUsageStats(now - 24 * 3_600_000L, now).values
            .filter { it.packageName in launchable && it.lastTimeUsed > 0 }
            .sortedByDescending { it.lastTimeUsed }
            .take(limit)
            .map { AppUsage(it.packageName, label(it.packageName), it.totalTimeInForeground, it.lastTimeUsed) }
    }

    fun isInstalled(packageName: String): Boolean = runCatching { pm.getPackageInfo(packageName, 0); true }.getOrDefault(false)
}
