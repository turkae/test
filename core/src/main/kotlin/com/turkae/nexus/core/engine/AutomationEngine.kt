package com.turkae.nexus.core.engine

import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.FailurePolicy
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.util.UUID

/** Platforma özgü adım yürütücü (Android tarafında sistem API'leri ve erişilebilirlik hizmeti). */
fun interface StepExecutor {
    suspend fun execute(step: Step): StepOutcome
}

fun interface ConditionEvaluator {
    suspend fun evaluate(condition: Condition): Boolean
}

fun interface AutomationResolver {
    suspend fun find(id: String): Automation?
}

fun interface StepDescriber {
    fun describe(step: Step): String
}

/** Çalışan bir otomasyonu duraklatma/devam ettirme denetimi. İptal, coroutine iptaliyle yapılır. */
class RunControl {
    private val _paused = MutableStateFlow(false)
    val paused: StateFlow<Boolean> = _paused

    fun pause() { _paused.value = true }
    fun resume() { _paused.value = false }

    suspend fun awaitIfPaused() {
        if (_paused.value) _paused.first { !it }
    }
}

class AutomationEngine(
    private val executor: StepExecutor,
    private val conditions: ConditionEvaluator,
    private val resolver: AutomationResolver,
    private val describer: StepDescriber,
    private val clock: () -> Long = System::currentTimeMillis,
    private val idGenerator: () -> String = { UUID.randomUUID().toString() },
) {

    private class RunState(
        val logs: MutableList<StepLog>,
        val control: RunControl,
        val onEvent: suspend (RunEvent) -> Unit,
        val total: Int,
        var index: Int = 0,
    )

    /**
     * Otomasyonu çalıştırır ve raporu döndürür. İptal edilirse rapor yine [RunEvent.Finished]
     * ile bildirilir, ardından CancellationException yeniden fırlatılır.
     */
    suspend fun run(
        automation: Automation,
        source: RunSource,
        control: RunControl = RunControl(),
        onEvent: suspend (RunEvent) -> Unit = {},
    ): RunReport {
        val runId = idGenerator()
        val startedAt = clock()
        val total = automation.steps.count { it.enabled }
        val state = RunState(mutableListOf(), control, onEvent, total)
        onEvent(RunEvent.Started(runId, automation.name, total))

        fun report(status: RunStatus) = RunReport(
            runId = runId,
            automationId = automation.id,
            automationName = automation.name,
            source = source,
            startedAt = startedAt,
            finishedAt = clock(),
            status = status,
            entries = state.logs.toList(),
        )

        try {
            val completed = runNodes(automation.steps, "", depth = 0, top = true, visited = setOf(automation.id), state = state)
            val anySuccess = state.logs.any { it.status == EntryStatus.SUCCESS || it.status == EntryStatus.UNVERIFIED }
            val anyFailed = state.logs.any { it.status == EntryStatus.FAILED }
            val status = when {
                !completed -> if (anySuccess) RunStatus.PARTIAL else RunStatus.FAILED
                anyFailed -> RunStatus.PARTIAL
                else -> RunStatus.SUCCESS
            }
            val result = report(status)
            onEvent(RunEvent.Finished(result))
            return result
        } catch (e: CancellationException) {
            state.logs += StepLog(path = "-", label = "Otomasyon durduruldu", status = EntryStatus.CANCELLED, code = ErrorCode.CANCELLED)
            withContext(NonCancellable) { onEvent(RunEvent.Finished(report(RunStatus.CANCELLED))) }
            throw e
        }
    }

    private suspend fun runNodes(
        nodes: List<StepNode>,
        prefix: String,
        depth: Int,
        top: Boolean,
        visited: Set<String>,
        state: RunState,
    ): Boolean {
        for ((i, node) in nodes.withIndex()) {
            if (!node.enabled) continue
            val path = if (prefix.isEmpty()) "${i + 1}" else "$prefix.${i + 1}"
            state.control.awaitIfPaused()
            val label = safeDescribe(node.step)
            if (top) state.index++
            state.onEvent(RunEvent.StepStarted(path, label, state.index, state.total))
            val started = clock()

            val condition = node.condition
            if (condition != null) {
                val passed: Boolean? = try {
                    conditions.evaluate(condition)
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    log(state, StepLog(path, label, EntryStatus.FAILED, "Koşul okunamadı: ${e.message.orEmpty()}", ErrorCode.SYSTEM_ERROR, clock() - started))
                    null
                }
                if (passed == null) {
                    if (node.onFailure == FailurePolicy.CONTINUE) continue else return false
                }
                if (passed == false) {
                    log(state, StepLog(path, label, EntryStatus.SKIPPED, "Koşul sağlanmadı, adım atlandı", null, clock() - started))
                    continue
                }
            }

            val times = node.repeat.coerceIn(1, MAX_REPEAT)
            var outcome: StepOutcome = StepOutcome.Success()
            for (r in 1..times) {
                state.control.awaitIfPaused()
                outcome = executeOne(node, path, depth, visited, state)
                if (outcome is StepOutcome.Failure) break
                if (r < times && node.delayAfterMs > 0) delay(node.delayAfterMs.coerceAtMost(MAX_WAIT_MS))
            }
            val repeatNote = if (times > 1) " ($times kez)" else ""
            val entry = when (val o = outcome) {
                is StepOutcome.Success -> StepLog(
                    path, label,
                    if (o.verified) EntryStatus.SUCCESS else EntryStatus.UNVERIFIED,
                    o.detail + repeatNote, null, clock() - started,
                )
                is StepOutcome.Failure -> StepLog(path, label, EntryStatus.FAILED, o.detail, o.code, clock() - started)
            }
            log(state, entry)

            if (outcome is StepOutcome.Failure) {
                when (node.onFailure) {
                    FailurePolicy.STOP -> return false
                    FailurePolicy.CONTINUE -> Unit
                    FailurePolicy.FALLBACK -> {
                        if (node.fallback.isEmpty()) return false
                        val ok = runNodes(node.fallback, "$path-alt", depth, top = false, visited = visited, state = state)
                        if (!ok) return false
                    }
                }
            }
            if (node.delayAfterMs > 0) delay(node.delayAfterMs.coerceAtMost(MAX_WAIT_MS))
        }
        return true
    }

    private suspend fun executeOne(
        node: StepNode,
        path: String,
        depth: Int,
        visited: Set<String>,
        state: RunState,
    ): StepOutcome = when (val step = node.step) {
        is Step.Wait -> {
            val ms = step.millis.coerceIn(0, MAX_WAIT_MS)
            delay(ms)
            StepOutcome.Success("${ms / 1000.0} sn beklendi")
        }
        is Step.RunAutomation -> runNested(step, path, depth, visited, state)
        else -> try {
            withTimeoutOrNull(node.timeoutMs.coerceIn(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS)) { executor.execute(step) }
                ?: StepOutcome.Failure(ErrorCode.TIMEOUT, "Adım ${node.timeoutMs / 1000} sn içinde tamamlanmadı")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            StepOutcome.Failure(ErrorCode.SYSTEM_ERROR, e.message ?: e::class.simpleName.orEmpty())
        }
    }

    private suspend fun runNested(
        step: Step.RunAutomation,
        path: String,
        depth: Int,
        visited: Set<String>,
        state: RunState,
    ): StepOutcome {
        if (step.automationId in visited) {
            return StepOutcome.Failure(ErrorCode.RECURSION, "Otomasyon kendini çağırıyor (döngü engellendi)")
        }
        if (depth + 1 > MAX_DEPTH) {
            return StepOutcome.Failure(ErrorCode.RECURSION, "İç içe otomasyon sınırı ($MAX_DEPTH) aşıldı")
        }
        val target = resolver.find(step.automationId)
            ?: return StepOutcome.Failure(ErrorCode.NOT_FOUND, "Çağrılan otomasyon bulunamadı")
        val ok = runNodes(target.steps, "$path>", depth + 1, top = false, visited = visited + target.id, state = state)
        return if (ok) StepOutcome.Success("\"${target.name}\" tamamlandı")
        else StepOutcome.Failure(ErrorCode.NESTED_FAILED, "\"${target.name}\" içinde bir adım başarısız oldu")
    }

    private suspend fun log(state: RunState, entry: StepLog) {
        state.logs += entry
        state.onEvent(RunEvent.StepFinished(entry))
    }

    private fun safeDescribe(step: Step): String =
        try { describer.describe(step) } catch (e: Exception) { step::class.simpleName.orEmpty() }

    companion object {
        const val MAX_REPEAT = 50
        const val MAX_DEPTH = 3
        const val MIN_TIMEOUT_MS = 1_000L
        const val MAX_TIMEOUT_MS = 120_000L
        const val MAX_WAIT_MS = 600_000L
    }
}
