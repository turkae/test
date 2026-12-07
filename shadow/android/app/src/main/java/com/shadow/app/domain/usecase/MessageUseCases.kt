package com.shadow.app.domain.usecase

import com.shadow.app.domain.MessageRepository
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.ReportReason
import javax.inject.Inject

const val MESSAGE_MAX = 500
const val REPORT_NOTE_MAX = 300

private fun codePoints(s: String) = s.codePointCount(0, s.length)

/** Yanıt 1–500 karakter (kurallarla aynı). Gerçek zorlama firestore.rules'tadır. */
class ReplyUseCase @Inject constructor(private val repo: MessageRepository) {
    suspend operator fun invoke(id: String, text: String) {
        if (text.isBlank() || text.length > MESSAGE_MAX || codePoints(text) > MESSAGE_MAX) throw AccountException(AccountErrorCode.INVALID_REPLY)
        repo.reply(id, text)
    }
}

class ReportUseCase @Inject constructor(private val repo: MessageRepository) {
    suspend operator fun invoke(reporterUid: String, id: String, reason: ReportReason, note: String) {
        if (note.length > REPORT_NOTE_MAX) throw AccountException(AccountErrorCode.INVALID_REPORT)
        repo.report(reporterUid, id, reason, note)
    }
}
