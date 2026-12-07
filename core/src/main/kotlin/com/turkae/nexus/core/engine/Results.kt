package com.turkae.nexus.core.engine

import kotlinx.serialization.Serializable

@Serializable
enum class ErrorCode {
    PERMISSION_MISSING,
    ACCESSIBILITY_OFF,
    NOT_SUPPORTED,
    NOT_FOUND,
    TIMEOUT,
    INVALID,
    VERIFICATION_FAILED,
    RECURSION,
    NESTED_FAILED,
    CANCELLED,
    SYSTEM_ERROR,
}

/** Bir adımın gerçek sonucu. Yapılamayan iş asla başarılı sayılmaz. */
sealed interface StepOutcome {
    /** verified=false: işlem gönderildi ama sonucu okunarak doğrulanamadı. */
    data class Success(val detail: String = "", val verified: Boolean = true) : StepOutcome
    data class Failure(val code: ErrorCode, val detail: String = "") : StepOutcome
}

@Serializable
enum class EntryStatus { SUCCESS, UNVERIFIED, FAILED, SKIPPED, CANCELLED }

@Serializable
data class StepLog(
    val path: String,
    val label: String,
    val status: EntryStatus,
    val detail: String = "",
    val code: ErrorCode? = null,
    val durationMs: Long = 0,
)

@Serializable
enum class RunStatus { SUCCESS, PARTIAL, FAILED, CANCELLED }

@Serializable
enum class RunSource { MANUAL, COMMAND, TRIGGER, SHORTCUT, TILE }

@Serializable
data class RunReport(
    val runId: String,
    val automationId: String,
    val automationName: String,
    val source: RunSource,
    val startedAt: Long,
    val finishedAt: Long,
    val status: RunStatus,
    val entries: List<StepLog>,
) {
    val failedCount: Int get() = entries.count { it.status == EntryStatus.FAILED }
    val successCount: Int get() = entries.count { it.status == EntryStatus.SUCCESS || it.status == EntryStatus.UNVERIFIED }
}

sealed interface RunEvent {
    data class Started(val runId: String, val name: String, val totalSteps: Int) : RunEvent
    data class StepStarted(val path: String, val label: String, val index: Int, val total: Int) : RunEvent
    data class StepFinished(val log: StepLog) : RunEvent
    data class PausedChanged(val paused: Boolean) : RunEvent
    data class Finished(val report: RunReport) : RunEvent
}
