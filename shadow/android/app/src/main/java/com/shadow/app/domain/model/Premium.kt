package com.shadow.app.domain.model

/**
 * Tek Premium yetki katmanı (web `shared/premium/premium.ts` ile aynı mantık). GERÇEK yetki firestore.rules `isPremium(uid)`'dir:
 * userActive && (entitlementActive || devPremium). Bu sınıf yalnızca arayüzün durumunu hesaplar; istemci değiştirse de kurallar
 * Premium'a bağlı okuma/yazmaları reddeder. Geliştirme modu YALNIZCA environment == "development" iken etkilidir.
 * Ödeme/sahte ödeme yoktur; Google Play Billing ileride sunucu doğrulamalı olarak aynı entitlement belgesini yazacaktır.
 */
enum class PremiumSource { NONE, ENTITLEMENT, DEV_MODE }

data class PremiumStatus(val active: Boolean, val source: PremiumSource) {
    companion object { val NONE = PremiumStatus(false, PremiumSource.NONE) }
}

/** premium_entitlements/{uid}; expiresAtMillis == null → süresiz. */
data class EntitlementSnapshot(val active: Boolean, val expiresAtMillis: Long?)
/** admin_settings/public */
data class PublicSettingsSnapshot(val environment: String?, val premiumDevMode: Boolean?)

object PremiumPolicy {
    fun evaluate(status: AccountStatus, entitlement: EntitlementSnapshot?, settings: PublicSettingsSnapshot?, nowMillis: Long): PremiumStatus {
        if (status != AccountStatus.ACTIVE) return PremiumStatus.NONE
        if (entitlement != null && entitlement.active && (entitlement.expiresAtMillis == null || entitlement.expiresAtMillis > nowMillis))
            return PremiumStatus(true, PremiumSource.ENTITLEMENT)
        if (settings != null && settings.premiumDevMode == true && settings.environment == "development")
            return PremiumStatus(true, PremiumSource.DEV_MODE)
        return PremiumStatus.NONE
    }
}

/** Premium'a bağlı özellikler (tek kaynak). `rules` = kural düzeyinde zorlanır. */
enum class PremiumFeature(val enforcedByRules: Boolean) {
    VISITORS(true), SENDER_HINTS(true), THEMES(true), INBOX_FILTERS(false), PREMIUM_GAMES(true), PREMIUM_PACKS(true)
}

/**
 * Gönderen ipucu: YALNIZCA kaba kategoriler + gönderim zamanı; hepsi gönderenin tarayıcı beyanıdır (client_reported).
 * `senderSession`/IP/kimlik/konum alanı YOKTUR.
 */
data class SenderHint(
    val messageId: String, val deviceCat: String, val osCat: String, val browserCat: String, val screenCat: String,
    val source: String, val sentAtMillis: Long?,
)

sealed interface HintsLoad {
    data class Data(val byMessageId: Map<String, SenderHint>) : HintsLoad
    /** Premium değil (kurallar sorguyu reddetti). */
    data object Locked : HintsLoad
}

enum class StatusFilter { ALL, UNREAD, REPLIED }

/** Premium filtreleri: durum + cihaz + kaynak. İpucu filtreleri ipucu yoksa (ör. kilitli) eşleşmez. */
fun applyInboxFilters(
    messages: List<InboxMessage>, hints: Map<String, SenderHint>, status: StatusFilter, device: String?, source: String?,
): List<InboxMessage> = messages
    .filter { m -> when (status) { StatusFilter.ALL -> true; StatusFilter.UNREAD -> !m.read; StatusFilter.REPLIED -> m.reply != null } }
    .filter { m -> device == null || hints[m.id]?.deviceCat == device }
    .filter { m -> source == null || hints[m.id]?.source == source }

/** Gönderim anının yerel saatine göre kaba zaman dilimi. */
enum class DayPart { NIGHT, MORNING, AFTERNOON, EVENING }
fun dayPartOf(hour: Int): DayPart = when { hour < 6 -> DayPart.NIGHT; hour < 12 -> DayPart.MORNING; hour < 18 -> DayPart.AFTERNOON; else -> DayPart.EVENING }
