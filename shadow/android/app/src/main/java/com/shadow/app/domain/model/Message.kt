package com.shadow.app.domain.model

/**
 * Gelen kutusunda gösterilen mesaj. `senderSession` (anonim oturum kimliği) BİLİNÇLİ OLARAK YOKTUR:
 * engelleme/raporlama bu kimliği yalnızca veri katmanında, mesaj kimliği üzerinden kullanır; arayüze çıkmaz.
 */
data class InboxMessage(
    val id: String,
    val body: String,
    val questionId: String?,
    val createdAtMillis: Long?,
    val favorite: Boolean,
    val archived: Boolean,
    val read: Boolean,
    val reply: Reply?,
    val modStatus: String,
    val senderBlocked: Boolean,
) {
    val removed: Boolean get() = modStatus == "removed"
}

data class Reply(val text: String, val atMillis: Long?)

/** Kurallardaki `reason` değerleriyle aynı (firestore.rules → validReportCreate). */
enum class ReportReason(val wire: String) {
    SPAM("spam"), HARASSMENT("harassment"), HATE("hate"), THREAT("threat"), SEXUAL("sexual"), OTHER("other"),
}
