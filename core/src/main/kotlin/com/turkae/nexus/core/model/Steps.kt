package com.turkae.nexus.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class VolumeStream { MEDIA, RING, NOTIFICATION, ALARM, CALL }

@Serializable
enum class RingerMode { NORMAL, VIBRATE, SILENT }

@Serializable
enum class DndMode { OFF, PRIORITY, ALARMS, TOTAL_SILENCE }

@Serializable
enum class ScrollDirection { UP, DOWN, LEFT, RIGHT }

@Serializable
enum class GlobalNav { BACK, HOME, RECENTS, NOTIFICATIONS, QUICK_SETTINGS, LOCK_SCREEN, SCREENSHOT, POWER_DIALOG }

/** Sistem ayar ekranları. Android'in uygulamalara doğrudan değiştirtmediği ayarlar için kullanılır. */
@Serializable
enum class SettingsPanel {
    WIFI, BLUETOOTH, AIRPLANE, MOBILE_DATA, INTERNET_PANEL, VOLUME_PANEL, NFC,
    DISPLAY, DARK_THEME, BATTERY_SAVER, BATTERY_USAGE, LOCATION, DEFAULT_APPS,
    STORAGE, SOUND, DND, ACCESSIBILITY, APPS, DATE_TIME, SETTINGS_HOME
}

/**
 * Bir otomasyon adımının yaptığı iş. JSON'da "type" alanıyla ayırt edilir;
 * dışa/içe aktarma ve yapay zekâ planları aynı biçimi kullanır.
 */
@Serializable
sealed interface Step {
    @Serializable @SerialName("set_volume")
    data class SetVolume(val stream: VolumeStream = VolumeStream.MEDIA, val percent: Int) : Step

    @Serializable @SerialName("adjust_volume")
    data class AdjustVolume(val stream: VolumeStream = VolumeStream.MEDIA, val deltaPercent: Int) : Step

    @Serializable @SerialName("set_ringer_mode")
    data class SetRingerMode(val mode: RingerMode) : Step

    @Serializable @SerialName("set_brightness")
    data class SetBrightness(val percent: Int) : Step

    @Serializable @SerialName("set_auto_brightness")
    data class SetAutoBrightness(val enabled: Boolean) : Step

    @Serializable @SerialName("set_screen_timeout")
    data class SetScreenTimeout(val seconds: Int) : Step

    @Serializable @SerialName("set_auto_rotate")
    data class SetAutoRotate(val enabled: Boolean) : Step

    @Serializable @SerialName("set_dnd")
    data class SetDnd(val mode: DndMode) : Step

    @Serializable @SerialName("set_torch")
    data class SetTorch(val enabled: Boolean) : Step

    /** packageName yoksa label ile cihazdaki uygulamalar arasında eşleştirilir. */
    @Serializable @SerialName("open_app")
    data class OpenApp(val packageName: String? = null, val label: String? = null) : Step

    @Serializable @SerialName("open_url")
    /** packageName verilirse bağlantı o tarayıcıda açılır. */
    data class OpenUrl(val url: String, val packageName: String? = null) : Step

    @Serializable @SerialName("open_settings")
    data class OpenSettings(val panel: SettingsPanel) : Step

    @Serializable @SerialName("open_app_settings")
    data class OpenAppSettings(val packageName: String? = null, val label: String? = null) : Step

    @Serializable @SerialName("global_action")
    data class GlobalAction(val action: GlobalNav) : Step

    @Serializable @SerialName("tap_text")
    data class TapText(val text: String, val exact: Boolean = false) : Step

    @Serializable @SerialName("tap_view_id")
    data class TapViewId(val viewId: String) : Step

    /** fieldHint boşsa odaklı (yoksa ilk) yazı alanı kullanılır. Parola alanlarına asla yazılmaz. */
    @Serializable @SerialName("input_text")
    data class InputText(val text: String, val fieldHint: String? = null) : Step

    @Serializable @SerialName("scroll")
    data class Scroll(val direction: ScrollDirection = ScrollDirection.DOWN) : Step

    @Serializable @SerialName("wait_for_text")
    data class WaitForText(val text: String, val timeoutMs: Long = 8_000) : Step

    @Serializable @SerialName("wait_for_app")
    data class WaitForApp(val packageName: String, val timeoutMs: Long = 8_000) : Step

    @Serializable @SerialName("wait")
    data class Wait(val millis: Long) : Step

    @Serializable @SerialName("capture_screen")
    data object CaptureScreen : Step

    @Serializable @SerialName("status_report")
    data object StatusReport : Step

    /** Cihazın konumunu (ve mümkünse adresini) okur; sonuç yalnızca cihazda gösterilir. */
    @Serializable @SerialName("get_location")
    data object GetLocation : Step

    @Serializable @SerialName("show_message")
    data class ShowMessage(val text: String) : Step

    @Serializable @SerialName("run_automation")
    data class RunAutomation(val automationId: String) : Step
}

@Serializable
enum class FailurePolicy { STOP, CONTINUE, FALLBACK }

/** Otomasyon içindeki tek bir adım ve onu çevreleyen akış kontrolü. */
@Serializable
data class StepNode(
    val id: String,
    val step: Step,
    val condition: Condition? = null,
    val repeat: Int = 1,
    val delayAfterMs: Long = 0,
    val onFailure: FailurePolicy = FailurePolicy.STOP,
    val fallback: List<StepNode> = emptyList(),
    val timeoutMs: Long = DEFAULT_TIMEOUT_MS,
    val enabled: Boolean = true,
) {
    companion object {
        const val DEFAULT_TIMEOUT_MS = 15_000L
    }
}

@Serializable
sealed interface Condition {
    @Serializable @SerialName("battery_below")
    data class BatteryBelow(val percent: Int) : Condition

    @Serializable @SerialName("battery_above")
    data class BatteryAbove(val percent: Int) : Condition

    @Serializable @SerialName("charging")
    data class Charging(val charging: Boolean) : Condition

    @Serializable @SerialName("network_connected")
    data class NetworkConnected(val connected: Boolean) : Condition

    @Serializable @SerialName("wifi_connected")
    data class WifiConnected(val connected: Boolean) : Condition

    /** Gün içindeki dakika (0..1439). start > end ise gece yarısını aşar. */
    @Serializable @SerialName("time_between")
    data class TimeBetween(val startMinute: Int, val endMinute: Int) : Condition

    @Serializable @SerialName("app_in_foreground")
    data class AppInForeground(val packageName: String) : Condition

    @Serializable @SerialName("text_on_screen")
    data class TextOnScreen(val text: String) : Condition

    @Serializable @SerialName("not")
    data class Not(val condition: Condition) : Condition
}
