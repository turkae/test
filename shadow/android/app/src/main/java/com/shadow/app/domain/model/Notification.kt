package com.shadow.app.domain.model

enum class NotificationType { SYSTEM, MODERATION, PREMIUM;
    companion object { fun parse(v: String?): NotificationType = entries.firstOrNull { it.name.equals(v, ignoreCase = true) } ?: SYSTEM }
}

data class AppNotification(val id: String, val type: NotificationType, val title: String, val body: String, val read: Boolean, val createdAtMillis: Long?)

/** Okunmamış sayısı: rozet için tek kaynak. */
fun unreadCount(list: List<AppNotification>): Int = list.count { !it.read }
