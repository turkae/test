package com.shadow.app.domain.model

import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

/**
 * Ziyaret kaydı (visits). TÜM alanlar İSTEMCİ BEYANIDIR (trust = client_reported); sunucu doğrulamaz.
 * Ziyaretçi kimliği/IP/konum alanı YOKTUR. `visitorSession` yalnızca farklı oturum sayımı için kullanılır, arayüzde gösterilmez.
 */
data class VisitRecord(
    val visitorSession: String, val dayKey: Int, val count: Int,
    val deviceCat: String, val osCat: String, val browserCat: String, val source: String,
)

data class DistributionItem(val key: String, val n: Int)

data class VisitStats(
    val total: Int, val today: Int, val last7: Int, val last30: Int,
    /** Farklı ziyaretçi oturumu (kimlik DEĞİL; yeni anonim oturumla şişirilebilir). */
    val uniqueSessions: Int,
    val device: List<DistributionItem>, val os: List<DistributionItem>,
    val browser: List<DistributionItem>, val source: List<DistributionItem>,
)

sealed interface VisitLoad {
    data class Ok(val records: List<VisitRecord>, val truncated: Boolean) : VisitLoad
    /** Premium değil (firestore.rules sorguyu reddetti). */
    data object Locked : VisitLoad
}

sealed interface VisitStatsResult {
    data class Ok(val stats: VisitStats, val truncated: Boolean) : VisitStatsResult
    data object Locked : VisitStatsResult
}

private val DAY_KEY: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC)
fun dayKeyOf(at: Instant): Int = DAY_KEY.format(at).toInt()

/** Saf toplulaştırma (UTC gün anahtarları, web ile aynı pencereler: bugün / son 7 / son 30 gün). */
fun aggregateVisits(rows: List<VisitRecord>, now: Instant): VisitStats {
    val today = dayKeyOf(now)
    val k7 = dayKeyOf(now.minusSeconds(6 * 86_400L))
    val k30 = dayKeyOf(now.minusSeconds(29 * 86_400L))
    fun sum(f: (VisitRecord) -> Boolean) = rows.filter(f).sumOf { it.count }
    fun dist(pick: (VisitRecord) -> String) = rows.groupBy(pick).map { (k, v) -> DistributionItem(k, v.sumOf { it.count }) }
        .sortedWith(compareByDescending<DistributionItem> { it.n }.thenBy { it.key })
    return VisitStats(
        total = sum { true }, today = sum { it.dayKey == today },
        last7 = sum { it.dayKey in k7..today }, last30 = sum { it.dayKey in k30..today },
        uniqueSessions = rows.map { it.visitorSession }.toSet().size,
        device = dist { it.deviceCat }, os = dist { it.osCat }, browser = dist { it.browserCat }, source = dist { it.source },
    )
}
