package com.turkae.nexus.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class AccentColor { CYAN, BLUE, VIOLET, GREEN, ORANGE, RED, PINK }

@Serializable
data class Automation(
    val id: String,
    val name: String,
    val description: String = "",
    val icon: String = "bolt",
    val color: AccentColor = AccentColor.CYAN,
    val favorite: Boolean = false,
    /** Komut merkezinde bu otomasyonu başlatan kısa komutlar ("ofis", "gece" ...). */
    val keywords: List<String> = emptyList(),
    val steps: List<StepNode> = emptyList(),
    val triggers: List<TriggerSpec> = emptyList(),
    val sortOrder: Int = 0,
    val createdAt: Long = 0,
    val updatedAt: Long = 0,
)

@Serializable
data class TriggerSpec(
    val id: String,
    val trigger: Trigger,
    val enabled: Boolean = true,
)

@Serializable
sealed interface Trigger {
    /** days: 1 = Pazartesi ... 7 = Pazar. Boşsa her gün. */
    @Serializable @SerialName("time_of_day")
    data class TimeOfDay(val hour: Int, val minute: Int, val days: Set<Int> = emptySet()) : Trigger

    /** below = true: seviye eşik değerine düştüğünde; false: eşik değerine çıktığında. */
    @Serializable @SerialName("battery_level")
    data class BatteryLevel(val threshold: Int, val below: Boolean = true) : Trigger

    @Serializable @SerialName("charging_changed")
    data class ChargingChanged(val connected: Boolean) : Trigger

    @Serializable @SerialName("network_changed")
    data class NetworkChanged(val connected: Boolean) : Trigger

    @Serializable @SerialName("app_opened")
    data class AppOpened(val packageName: String) : Trigger

    /** keyword boşsa uygulamadan gelen her bildirim tetikler. */
    @Serializable @SerialName("notification")
    data class NotificationReceived(val packageName: String, val keyword: String? = null) : Trigger
}

/** Dışa/içe aktarma dosyasının biçimi. */
@Serializable
data class ExportBundle(
    val format: String = FORMAT,
    val version: Int = VERSION,
    val exportedAt: Long,
    val automations: List<Automation>,
) {
    companion object {
        const val FORMAT = "nexus-automations"
        const val VERSION = 1
    }
}
