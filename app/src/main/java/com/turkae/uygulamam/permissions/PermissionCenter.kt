package com.turkae.uygulamam.permissions

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.annotation.StringRes
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.turkae.uygulamam.R
import com.turkae.uygulamam.accessibility.NexusAccessibilityService
import com.turkae.uygulamam.device.AppCatalog
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

enum class NexusPermission(
    @StringRes val title: Int,
    @StringRes val purpose: Int,
    @StringRes val features: Int,
    @StringRes val howTo: Int,
    val essential: Boolean,
) {
    ACCESSIBILITY(R.string.perm_a11y_title, R.string.perm_a11y_purpose, R.string.perm_a11y_features, R.string.perm_a11y_how, true),
    WRITE_SETTINGS(R.string.perm_write_title, R.string.perm_write_purpose, R.string.perm_write_features, R.string.perm_write_how, true),
    DND_ACCESS(R.string.perm_dnd_title, R.string.perm_dnd_purpose, R.string.perm_dnd_features, R.string.perm_dnd_how, true),
    POST_NOTIFICATIONS(R.string.perm_post_title, R.string.perm_post_purpose, R.string.perm_post_features, R.string.perm_post_how, true),
    NOTIFICATION_LISTENER(R.string.perm_listener_title, R.string.perm_listener_purpose, R.string.perm_listener_features, R.string.perm_listener_how, false),
    USAGE_ACCESS(R.string.perm_usage_title, R.string.perm_usage_purpose, R.string.perm_usage_features, R.string.perm_usage_how, false),
    EXACT_ALARM(R.string.perm_alarm_title, R.string.perm_alarm_purpose, R.string.perm_alarm_features, R.string.perm_alarm_how, false),
    BATTERY_OPTIMIZATION(R.string.perm_battery_title, R.string.perm_battery_purpose, R.string.perm_battery_features, R.string.perm_battery_how, false),
    OVERLAY(R.string.perm_overlay_title, R.string.perm_overlay_purpose, R.string.perm_overlay_features, R.string.perm_overlay_how, false),
    LOCATION(R.string.perm_location_title, R.string.perm_location_purpose, R.string.perm_location_features, R.string.perm_location_how, false),
}

/**
 * Tüm özel erişim ve izinlerin tek merkezi. Durum her ekran dönüşünde yeniden okunur;
 * böylece kullanıcı bir izni kaldırırsa uygulama bunu fark eder.
 */
class PermissionCenter(private val context: Context, private val apps: AppCatalog) {
    private val _state = MutableStateFlow(read())
    val state: StateFlow<Map<NexusPermission, Boolean>> = _state

    fun refresh(): Map<NexusPermission, Boolean> = read().also { _state.value = it }

    fun isGranted(p: NexusPermission): Boolean = check(p)

    private fun read(): Map<NexusPermission, Boolean> = NexusPermission.entries.associateWith(::check)

    private fun check(p: NexusPermission): Boolean = runCatching {
        when (p) {
            NexusPermission.ACCESSIBILITY -> accessibilityEnabled()
            NexusPermission.WRITE_SETTINGS -> Settings.System.canWrite(context)
            NexusPermission.DND_ACCESS -> context.getSystemService(NotificationManager::class.java).isNotificationPolicyAccessGranted
            NexusPermission.POST_NOTIFICATIONS -> if (Build.VERSION.SDK_INT >= 33) {
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            } else NotificationManagerCompat.from(context).areNotificationsEnabled()
            NexusPermission.NOTIFICATION_LISTENER -> NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
            NexusPermission.USAGE_ACCESS -> apps.hasUsageAccess()
            NexusPermission.EXACT_ALARM -> if (Build.VERSION.SDK_INT >= 31) context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms() else true
            NexusPermission.BATTERY_OPTIMIZATION -> context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)
            NexusPermission.OVERLAY -> Settings.canDrawOverlays(context)
            NexusPermission.LOCATION -> hasLocation(context)
        }
    }.getOrDefault(false)

    private fun accessibilityEnabled(): Boolean {
        val expected = ComponentName(context, NexusAccessibilityService::class.java)
        val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
        return enabled.split(':').any { ComponentName.unflattenFromString(it) == expected }
    }

    /** POST_NOTIFICATIONS (Android 13+) ve konum çalışma zamanı izniyle istenir; diğerleri sistem ekranında verilir. */
    fun needsRuntimeRequest(p: NexusPermission): Boolean =
        (p == NexusPermission.POST_NOTIFICATIONS && Build.VERSION.SDK_INT >= 33) || p == NexusPermission.LOCATION

    fun settingsIntent(p: NexusPermission): Intent {
        val pkgUri = Uri.parse("package:${context.packageName}")
        return when (p) {
            NexusPermission.ACCESSIBILITY -> Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
            NexusPermission.WRITE_SETTINGS -> Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, pkgUri)
            NexusPermission.DND_ACCESS -> Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
            NexusPermission.POST_NOTIFICATIONS -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            NexusPermission.NOTIFICATION_LISTENER -> Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            NexusPermission.USAGE_ACCESS -> Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
            NexusPermission.EXACT_ALARM -> if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkgUri)
                else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri)
            NexusPermission.BATTERY_OPTIMIZATION -> Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            NexusPermission.OVERLAY -> Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkgUri)
            NexusPermission.LOCATION -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri)
        }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }

    /** Ayar ekranını açar; özel ekran yoksa uygulama bilgi ekranına düşer. */
    fun open(p: NexusPermission): Boolean = try {
        context.startActivity(settingsIntent(p))
        true
    } catch (e: Exception) {
        runCatching {
            context.startActivity(
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            )
        }.isSuccess
    }
}

/** Yaklaşık veya hassas konum izinlerinden biri verilmişse true. */
fun hasLocation(context: Context): Boolean =
    LOCATION_PERMISSIONS.any { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED }

val LOCATION_PERMISSIONS = arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
