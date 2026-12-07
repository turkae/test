package com.turkae.uygulamam.device

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.turkae.nexus.core.model.SettingsPanel
import com.turkae.uygulamam.accessibility.AccessibilityBridge

/**
 * Etkinlik başlatma. Erişilebilirlik hizmeti bağlıysa onun bağlamı kullanılır; Android bu durumda
 * arka plandan uygulama açılmasına izin verir. Aksi halde uygulama bağlamı kullanılır.
 */
class Launcher(private val context: Context) {

    fun start(intent: Intent): Boolean {
        val ctx: Context = AccessibilityBridge.service.value ?: context
        return try {
            ctx.startActivity(Intent(intent).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        } catch (e: ActivityNotFoundException) {
            false
        } catch (e: SecurityException) {
            false
        }
    }

    fun startFirst(intents: List<Intent>): Boolean = intents.any { start(it) }

    fun openSettings(panel: SettingsPanel): Boolean = startFirst(settingsIntents(panel))

    fun openAppDetails(packageName: String): Boolean =
        start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))

    companion object {
        fun settingsIntents(panel: SettingsPanel): List<Intent> {
            val q = Build.VERSION.SDK_INT >= 29
            fun i(action: String) = Intent(action)
            return when (panel) {
                SettingsPanel.WIFI -> listOfNotNull(if (q) i(Settings.Panel.ACTION_WIFI) else null, i(Settings.ACTION_WIFI_SETTINGS))
                SettingsPanel.BLUETOOTH -> listOf(i(Settings.ACTION_BLUETOOTH_SETTINGS))
                SettingsPanel.AIRPLANE -> listOf(i(Settings.ACTION_AIRPLANE_MODE_SETTINGS), i(Settings.ACTION_WIRELESS_SETTINGS))
                SettingsPanel.MOBILE_DATA -> listOfNotNull(
                    if (q) i(Settings.Panel.ACTION_INTERNET_CONNECTIVITY) else null,
                    i(Settings.ACTION_DATA_ROAMING_SETTINGS),
                    i(Settings.ACTION_WIRELESS_SETTINGS),
                )
                SettingsPanel.INTERNET_PANEL -> listOfNotNull(if (q) i(Settings.Panel.ACTION_INTERNET_CONNECTIVITY) else null, i(Settings.ACTION_WIRELESS_SETTINGS))
                SettingsPanel.VOLUME_PANEL -> listOfNotNull(if (q) i(Settings.Panel.ACTION_VOLUME) else null, i(Settings.ACTION_SOUND_SETTINGS))
                SettingsPanel.NFC -> listOfNotNull(if (q) i(Settings.Panel.ACTION_NFC) else null, i(Settings.ACTION_NFC_SETTINGS))
                SettingsPanel.DISPLAY -> listOf(i(Settings.ACTION_DISPLAY_SETTINGS))
                SettingsPanel.DARK_THEME -> listOf(i("android.settings.DARK_THEME_SETTINGS"), i(Settings.ACTION_DISPLAY_SETTINGS))
                SettingsPanel.BATTERY_SAVER -> listOf(i(Settings.ACTION_BATTERY_SAVER_SETTINGS))
                SettingsPanel.BATTERY_USAGE -> listOf(i(Intent.ACTION_POWER_USAGE_SUMMARY), i(Settings.ACTION_BATTERY_SAVER_SETTINGS))
                SettingsPanel.LOCATION -> listOf(i(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
                SettingsPanel.DEFAULT_APPS -> listOf(i(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
                SettingsPanel.STORAGE -> listOf(i(Settings.ACTION_INTERNAL_STORAGE_SETTINGS))
                SettingsPanel.SOUND -> listOf(i(Settings.ACTION_SOUND_SETTINGS))
                SettingsPanel.DND -> listOf(i("android.settings.ZEN_MODE_SETTINGS"), i(Settings.ACTION_SOUND_SETTINGS))
                SettingsPanel.ACCESSIBILITY -> listOf(i(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                SettingsPanel.APPS -> listOf(i(Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS))
                SettingsPanel.DATE_TIME -> listOf(i(Settings.ACTION_DATE_SETTINGS))
                SettingsPanel.SETTINGS_HOME -> listOf(i(Settings.ACTION_SETTINGS))
            }
        }
    }
}
