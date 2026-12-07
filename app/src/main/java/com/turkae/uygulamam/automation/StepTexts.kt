package com.turkae.uygulamam.automation

import android.content.Context
import androidx.annotation.StringRes
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountTree
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.BrightnessAuto
import androidx.compose.material.icons.rounded.BrightnessMedium
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.DoNotDisturbOn
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.FlashlightOn
import androidx.compose.material.icons.rounded.HourglassBottom
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Monitor
import androidx.compose.material.icons.rounded.ScreenRotation
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.SettingsApplications
import androidx.compose.material.icons.rounded.Swipe
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.TouchApp
import androidx.compose.material.icons.rounded.Vibration
import androidx.compose.material.icons.rounded.ViewQuilt
import androidx.compose.material.icons.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Wallpaper
import androidx.compose.ui.graphics.vector.ImageVector
import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.DndMode
import com.turkae.nexus.core.model.GlobalNav
import com.turkae.nexus.core.model.RingerMode
import com.turkae.nexus.core.model.ScrollDirection
import com.turkae.nexus.core.model.SettingsPanel
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.Trigger
import com.turkae.nexus.core.model.VolumeStream
import com.turkae.uygulamam.R
import com.turkae.uygulamam.permissions.NexusPermission

/** Adım, koşul ve tetikleyicilerin Türkçe açıklamaları (strings.xml üzerinden; çoklu dile hazır). */
class StepTexts(
    private val context: Context,
    private val automationName: (String) -> String?,
    private val appLabel: (String) -> String,
) {
    private fun s(@StringRes id: Int, vararg args: Any): String = context.getString(id, *args)

    fun stream(v: VolumeStream) = s(
        when (v) {
            VolumeStream.MEDIA -> R.string.stream_media
            VolumeStream.RING -> R.string.stream_ring
            VolumeStream.NOTIFICATION -> R.string.stream_notification
            VolumeStream.ALARM -> R.string.stream_alarm
            VolumeStream.CALL -> R.string.stream_call
        },
    )

    fun ringer(m: RingerMode) = s(
        when (m) {
            RingerMode.NORMAL -> R.string.ringer_normal
            RingerMode.VIBRATE -> R.string.ringer_vibrate
            RingerMode.SILENT -> R.string.ringer_silent
        },
    )

    fun dnd(m: DndMode) = s(
        when (m) {
            DndMode.OFF -> R.string.dnd_off
            DndMode.PRIORITY -> R.string.dnd_priority
            DndMode.ALARMS -> R.string.dnd_alarms
            DndMode.TOTAL_SILENCE -> R.string.dnd_total
        },
    )

    fun nav(n: GlobalNav) = s(
        when (n) {
            GlobalNav.BACK -> R.string.nav_back
            GlobalNav.HOME -> R.string.nav_home
            GlobalNav.RECENTS -> R.string.nav_recents
            GlobalNav.NOTIFICATIONS -> R.string.nav_notifications
            GlobalNav.QUICK_SETTINGS -> R.string.nav_quick
            GlobalNav.LOCK_SCREEN -> R.string.nav_lock
            GlobalNav.SCREENSHOT -> R.string.nav_screenshot
            GlobalNav.POWER_DIALOG -> R.string.nav_power
        },
    )

    fun direction(d: ScrollDirection) = s(
        when (d) {
            ScrollDirection.UP -> R.string.dir_up
            ScrollDirection.DOWN -> R.string.dir_down
            ScrollDirection.LEFT -> R.string.dir_left
            ScrollDirection.RIGHT -> R.string.dir_right
        },
    )

    fun panel(p: SettingsPanel) = s(
        when (p) {
            SettingsPanel.WIFI -> R.string.panel_wifi
            SettingsPanel.BLUETOOTH -> R.string.panel_bluetooth
            SettingsPanel.AIRPLANE -> R.string.panel_airplane
            SettingsPanel.MOBILE_DATA -> R.string.panel_mobile_data
            SettingsPanel.INTERNET_PANEL -> R.string.panel_internet
            SettingsPanel.VOLUME_PANEL -> R.string.panel_volume
            SettingsPanel.NFC -> R.string.panel_nfc
            SettingsPanel.DISPLAY -> R.string.panel_display
            SettingsPanel.DARK_THEME -> R.string.panel_dark_theme
            SettingsPanel.BATTERY_SAVER -> R.string.panel_battery_saver
            SettingsPanel.BATTERY_USAGE -> R.string.panel_battery_usage
            SettingsPanel.LOCATION -> R.string.panel_location
            SettingsPanel.DEFAULT_APPS -> R.string.panel_default_apps
            SettingsPanel.STORAGE -> R.string.panel_storage
            SettingsPanel.SOUND -> R.string.panel_sound
            SettingsPanel.DND -> R.string.panel_dnd
            SettingsPanel.ACCESSIBILITY -> R.string.panel_accessibility
            SettingsPanel.APPS -> R.string.panel_apps
            SettingsPanel.DATE_TIME -> R.string.panel_date_time
            SettingsPanel.SETTINGS_HOME -> R.string.panel_settings_home
        },
    )

    fun duration(ms: Long): String = when {
        ms >= 60_000 && ms % 60_000 == 0L -> s(R.string.dur_min, (ms / 60_000).toInt())
        ms >= 1_000 -> s(R.string.dur_sec, if (ms % 1000 == 0L) (ms / 1000).toString() else "%.1f".format(ms / 1000.0))
        else -> s(R.string.dur_ms, ms.toInt())
    }

    private fun app(pkg: String?, label: String?): String = label ?: pkg?.let(appLabel) ?: "?"

    fun describe(step: Step): String = when (step) {
        is Step.SetVolume -> s(R.string.step_set_volume, stream(step.stream), step.percent)
        is Step.AdjustVolume -> if (step.deltaPercent >= 0) s(R.string.step_volume_up, stream(step.stream), step.deltaPercent)
            else s(R.string.step_volume_down, stream(step.stream), -step.deltaPercent)
        is Step.SetRingerMode -> s(R.string.step_ringer, ringer(step.mode))
        is Step.SetBrightness -> s(R.string.step_brightness, step.percent)
        is Step.SetAutoBrightness -> s(if (step.enabled) R.string.step_auto_brightness_on else R.string.step_auto_brightness_off)
        is Step.SetScreenTimeout -> s(R.string.step_timeout, duration(step.seconds * 1000L))
        is Step.SetAutoRotate -> s(if (step.enabled) R.string.step_rotate_on else R.string.step_rotate_off)
        is Step.SetDnd -> s(R.string.step_dnd, dnd(step.mode))
        is Step.SetTorch -> s(if (step.enabled) R.string.step_torch_on else R.string.step_torch_off)
        is Step.OpenApp -> s(R.string.step_open_app, app(step.packageName, step.label))
        is Step.OpenUrl -> s(R.string.step_open_url, step.url.removePrefix("https://").removePrefix("http://").take(60))
        is Step.OpenSettings -> s(R.string.step_open_settings, panel(step.panel))
        is Step.OpenAppSettings -> s(R.string.step_open_app_settings, app(step.packageName, step.label))
        is Step.GlobalAction -> nav(step.action)
        is Step.TapText -> s(R.string.step_tap_text, step.text)
        is Step.TapViewId -> s(R.string.step_tap_view, step.viewId.substringAfter(":id/"))
        is Step.InputText -> if (step.fieldHint.isNullOrBlank()) s(R.string.step_input, step.text.take(40))
            else s(R.string.step_input_hint, step.text.take(40), step.fieldHint!!)
        is Step.Scroll -> s(R.string.step_scroll, direction(step.direction))
        is Step.WaitForText -> s(R.string.step_wait_text, step.text)
        is Step.WaitForApp -> s(R.string.step_wait_app, appLabel(step.packageName))
        is Step.Wait -> s(R.string.step_wait, duration(step.millis))
        Step.CaptureScreen -> s(R.string.step_capture)
        Step.StatusReport -> s(R.string.step_status)
        Step.GetLocation -> s(R.string.step_location)
        is Step.ShowMessage -> s(R.string.step_message, step.text.take(40))
        is Step.RunAutomation -> s(R.string.step_run_automation, automationName(step.automationId) ?: s(R.string.unknown_automation))
    }

    private fun minute(m: Int) = "%02d:%02d".format(m / 60, m % 60)

    fun describe(c: Condition): String = when (c) {
        is Condition.BatteryBelow -> s(R.string.cond_battery_below, c.percent)
        is Condition.BatteryAbove -> s(R.string.cond_battery_above, c.percent)
        is Condition.Charging -> s(if (c.charging) R.string.cond_charging else R.string.cond_not_charging)
        is Condition.NetworkConnected -> s(if (c.connected) R.string.cond_net else R.string.cond_no_net)
        is Condition.WifiConnected -> s(if (c.connected) R.string.cond_wifi else R.string.cond_no_wifi)
        is Condition.TimeBetween -> s(R.string.cond_time, minute(c.startMinute), minute(c.endMinute))
        is Condition.AppInForeground -> s(R.string.cond_app, appLabel(c.packageName))
        is Condition.TextOnScreen -> s(R.string.cond_text, c.text)
        is Condition.Not -> s(R.string.cond_not, describe(c.condition))
    }

    fun days(days: Set<Int>): String =
        if (days.isEmpty() || days.size == 7) s(R.string.every_day)
        else days.sorted().joinToString(" ") { context.resources.getStringArray(R.array.day_short)[it - 1] }

    fun describe(t: Trigger): String = when (t) {
        is Trigger.TimeOfDay -> s(R.string.trig_time, days(t.days), "%02d:%02d".format(t.hour, t.minute))
        is Trigger.BatteryLevel -> s(if (t.below) R.string.trig_battery_below else R.string.trig_battery_above, t.threshold)
        is Trigger.ChargingChanged -> s(if (t.connected) R.string.trig_charging_on else R.string.trig_charging_off)
        is Trigger.NetworkChanged -> s(if (t.connected) R.string.trig_net_on else R.string.trig_net_off)
        is Trigger.AppOpened -> s(R.string.trig_app, appLabel(t.packageName))
        is Trigger.NotificationReceived -> if (t.keyword.isNullOrBlank()) s(R.string.trig_notif, appLabel(t.packageName))
            else s(R.string.trig_notif_kw, appLabel(t.packageName), t.keyword!!)
    }

    companion object {
        /** Adımın çalışması için gereken izinler. */
        fun requiredPermissions(step: Step): Set<NexusPermission> = when (step) {
            is Step.SetRingerMode -> if (step.mode == RingerMode.SILENT) setOf(NexusPermission.DND_ACCESS) else emptySet()
            is Step.SetBrightness, is Step.SetAutoBrightness, is Step.SetScreenTimeout, is Step.SetAutoRotate ->
                setOf(NexusPermission.WRITE_SETTINGS)
            is Step.SetDnd -> setOf(NexusPermission.DND_ACCESS)
            is Step.GlobalAction, is Step.TapText, is Step.TapViewId, is Step.InputText, is Step.Scroll,
            is Step.WaitForText, is Step.WaitForApp, Step.CaptureScreen -> setOf(NexusPermission.ACCESSIBILITY)
            Step.GetLocation -> setOf(NexusPermission.LOCATION)
            else -> emptySet()
        }

        fun requiredPermissions(c: Condition): Set<NexusPermission> = when (c) {
            is Condition.AppInForeground, is Condition.TextOnScreen -> setOf(NexusPermission.ACCESSIBILITY)
            is Condition.Not -> requiredPermissions(c.condition)
            else -> emptySet()
        }

        fun requiredPermissions(t: Trigger): Set<NexusPermission> = when (t) {
            is Trigger.AppOpened -> setOf(NexusPermission.ACCESSIBILITY)
            is Trigger.NotificationReceived -> setOf(NexusPermission.NOTIFICATION_LISTENER)
            else -> emptySet()
        }
    }
}

enum class StepCategory(@StringRes val title: Int) {
    SOUND(R.string.cat_sound),
    DISPLAY(R.string.cat_display),
    APPS(R.string.cat_apps),
    SCREEN(R.string.cat_screen),
    FLOW(R.string.cat_flow),
}

/** Düzenleyicide "Adım ekle" listesinde görünen adım türleri ve varsayılan değerleri. */
enum class StepType(@StringRes val title: Int, val icon: ImageVector, val category: StepCategory, val create: () -> Step) {
    SET_VOLUME(R.string.type_set_volume, Icons.Rounded.VolumeUp, StepCategory.SOUND, { Step.SetVolume(VolumeStream.MEDIA, 50) }),
    ADJUST_VOLUME(R.string.type_adjust_volume, Icons.Rounded.VolumeUp, StepCategory.SOUND, { Step.AdjustVolume(VolumeStream.MEDIA, -20) }),
    RINGER(R.string.type_ringer, Icons.Rounded.Vibration, StepCategory.SOUND, { Step.SetRingerMode(RingerMode.VIBRATE) }),
    DND(R.string.type_dnd, Icons.Rounded.DoNotDisturbOn, StepCategory.SOUND, { Step.SetDnd(DndMode.PRIORITY) }),
    BRIGHTNESS(R.string.type_brightness, Icons.Rounded.BrightnessMedium, StepCategory.DISPLAY, { Step.SetBrightness(40) }),
    AUTO_BRIGHTNESS(R.string.type_auto_brightness, Icons.Rounded.BrightnessAuto, StepCategory.DISPLAY, { Step.SetAutoBrightness(true) }),
    TIMEOUT(R.string.type_timeout, Icons.Rounded.Timer, StepCategory.DISPLAY, { Step.SetScreenTimeout(60) }),
    ROTATE(R.string.type_rotate, Icons.Rounded.ScreenRotation, StepCategory.DISPLAY, { Step.SetAutoRotate(true) }),
    TORCH(R.string.type_torch, Icons.Rounded.FlashlightOn, StepCategory.DISPLAY, { Step.SetTorch(true) }),
    OPEN_APP(R.string.type_open_app, Icons.Rounded.Apps, StepCategory.APPS, { Step.OpenApp() }),
    OPEN_URL(R.string.type_open_url, Icons.Rounded.Language, StepCategory.APPS, { Step.OpenUrl("https://") }),
    OPEN_SETTINGS(R.string.type_open_settings, Icons.Rounded.Settings, StepCategory.APPS, { Step.OpenSettings(SettingsPanel.WIFI) }),
    APP_SETTINGS(R.string.type_app_settings, Icons.Rounded.SettingsApplications, StepCategory.APPS, { Step.OpenAppSettings() }),
    GLOBAL(R.string.type_global, Icons.Rounded.ArrowBack, StepCategory.SCREEN, { Step.GlobalAction(GlobalNav.BACK) }),
    TAP_TEXT(R.string.type_tap_text, Icons.Rounded.TouchApp, StepCategory.SCREEN, { Step.TapText("") }),
    TAP_VIEW(R.string.type_tap_view, Icons.Rounded.ViewQuilt, StepCategory.SCREEN, { Step.TapViewId("") }),
    INPUT(R.string.type_input, Icons.Rounded.Edit, StepCategory.SCREEN, { Step.InputText("") }),
    SCROLL(R.string.type_scroll, Icons.Rounded.Swipe, StepCategory.SCREEN, { Step.Scroll(ScrollDirection.DOWN) }),
    WAIT_TEXT(R.string.type_wait_text, Icons.Rounded.Search, StepCategory.SCREEN, { Step.WaitForText("") }),
    WAIT_APP(R.string.type_wait_app, Icons.Rounded.Monitor, StepCategory.SCREEN, { Step.WaitForApp("com.android.settings") }),
    CAPTURE(R.string.type_capture, Icons.Rounded.Wallpaper, StepCategory.SCREEN, { Step.CaptureScreen }),
    WAIT(R.string.type_wait, Icons.Rounded.HourglassBottom, StepCategory.FLOW, { Step.Wait(2_000) }),
    STATUS(R.string.type_status, Icons.Rounded.Info, StepCategory.FLOW, { Step.StatusReport }),
    LOCATION(R.string.type_location, Icons.Rounded.LocationOn, StepCategory.FLOW, { Step.GetLocation }),
    MESSAGE(R.string.type_message, Icons.Rounded.Campaign, StepCategory.FLOW, { Step.ShowMessage("") }),
    RUN_AUTOMATION(R.string.type_run_automation, Icons.Rounded.AccountTree, StepCategory.FLOW, { Step.RunAutomation("") }),
    ;

    companion object {
        fun of(step: Step): StepType = when (step) {
            is Step.SetVolume -> SET_VOLUME
            is Step.AdjustVolume -> ADJUST_VOLUME
            is Step.SetRingerMode -> RINGER
            is Step.SetDnd -> DND
            is Step.SetBrightness -> BRIGHTNESS
            is Step.SetAutoBrightness -> AUTO_BRIGHTNESS
            is Step.SetScreenTimeout -> TIMEOUT
            is Step.SetAutoRotate -> ROTATE
            is Step.SetTorch -> TORCH
            is Step.OpenApp -> OPEN_APP
            is Step.OpenUrl -> OPEN_URL
            is Step.OpenSettings -> OPEN_SETTINGS
            is Step.OpenAppSettings -> APP_SETTINGS
            is Step.GlobalAction -> GLOBAL
            is Step.TapText -> TAP_TEXT
            is Step.TapViewId -> TAP_VIEW
            is Step.InputText -> INPUT
            is Step.Scroll -> SCROLL
            is Step.WaitForText -> WAIT_TEXT
            is Step.WaitForApp -> WAIT_APP
            Step.CaptureScreen -> CAPTURE
            is Step.Wait -> WAIT
            Step.StatusReport -> STATUS
            Step.GetLocation -> LOCATION
            is Step.ShowMessage -> MESSAGE
            is Step.RunAutomation -> RUN_AUTOMATION
        }
    }
}
