package com.turkae.nexus.core

import com.turkae.nexus.core.engine.AutomationEngine
import com.turkae.nexus.core.engine.EntryStatus
import com.turkae.nexus.core.engine.ErrorCode
import com.turkae.nexus.core.engine.RunControl
import com.turkae.nexus.core.engine.RunEvent
import com.turkae.nexus.core.engine.RunReport
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.engine.RunStatus
import com.turkae.nexus.core.engine.StepOutcome
import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.FailurePolicy
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode
import com.turkae.nexus.core.model.VolumeStream
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AutomationEngineTest {

    private val executed = mutableListOf<Step>()
    private var failOn: (Step) -> Boolean = { false }
    private var slowOn: (Step) -> Boolean = { false }
    private var conditionValue = true
    private val library = mutableMapOf<String, Automation>()

    private fun engine() = AutomationEngine(
        executor = { step ->
            executed += step
            if (slowOn(step)) delay(60_000)
            if (failOn(step)) StepOutcome.Failure(ErrorCode.NOT_SUPPORTED, "olmadı") else StepOutcome.Success("tamam")
        },
        conditions = { conditionValue },
        resolver = { id -> library[id] },
        describer = { it::class.simpleName.orEmpty() },
        clock = { 0L },
        idGenerator = { "run" },
    )

    private fun node(id: String, step: Step, policy: FailurePolicy = FailurePolicy.STOP, fallback: List<StepNode> = emptyList(), condition: Condition? = null, repeat: Int = 1) =
        StepNode(id, step, condition = condition, onFailure = policy, fallback = fallback, repeat = repeat)

    private fun automation(vararg nodes: StepNode, id: String = "a") = Automation(id = id, name = "Test $id", steps = nodes.toList())

    private val vol = Step.SetVolume(VolumeStream.MEDIA, 30)
    private val torch = Step.SetTorch(true)

    @Test
    fun runsAllStepsInOrder() = runTest {
        val report = engine().run(automation(node("1", vol), node("2", torch)), RunSource.MANUAL)
        assertEquals(RunStatus.SUCCESS, report.status)
        assertEquals(listOf(vol, torch), executed)
        assertEquals(2, report.successCount)
    }

    @Test
    fun stopPolicyHaltsChain() = runTest {
        failOn = { it == vol }
        val report = engine().run(automation(node("1", vol), node("2", torch)), RunSource.MANUAL)
        assertEquals(RunStatus.FAILED, report.status)
        assertEquals(listOf<Step>(vol), executed)
        assertEquals(ErrorCode.NOT_SUPPORTED, report.entries.single().code)
    }

    @Test
    fun continuePolicyGivesPartial() = runTest {
        failOn = { it == vol }
        val report = engine().run(automation(node("1", vol, FailurePolicy.CONTINUE), node("2", torch)), RunSource.MANUAL)
        assertEquals(RunStatus.PARTIAL, report.status)
        assertEquals(listOf(vol, torch), executed)
    }

    @Test
    fun fallbackRunsAlternative() = runTest {
        failOn = { it == vol }
        val alt = Step.SetTorch(false)
        val report = engine().run(
            automation(node("1", vol, FailurePolicy.FALLBACK, fallback = listOf(node("1a", alt))), node("2", torch)),
            RunSource.MANUAL,
        )
        assertEquals(listOf(vol, alt, torch), executed)
        assertEquals(RunStatus.PARTIAL, report.status)
        assertTrue(report.entries.any { it.path == "1-alt.1" && it.status == EntryStatus.SUCCESS })
    }

    @Test
    fun falseConditionSkipsStep() = runTest {
        conditionValue = false
        val report = engine().run(automation(node("1", vol, condition = Condition.BatteryBelow(20)), node("2", torch)), RunSource.MANUAL)
        assertEquals(listOf<Step>(torch), executed)
        assertEquals(EntryStatus.SKIPPED, report.entries.first().status)
        assertEquals(RunStatus.SUCCESS, report.status)
    }

    @Test
    fun repeatExecutesMultipleTimes() = runTest {
        engine().run(automation(node("1", vol, repeat = 3)), RunSource.MANUAL)
        assertEquals(3, executed.size)
    }

    @Test
    fun timeoutProducesFailure() = runTest {
        slowOn = { it == vol }
        val report = engine().run(automation(node("1", vol)), RunSource.MANUAL)
        assertEquals(ErrorCode.TIMEOUT, report.entries.single().code)
        assertEquals(RunStatus.FAILED, report.status)
    }

    @Test
    fun nestedAutomationRuns() = runTest {
        library["child"] = automation(node("c1", torch), id = "child")
        val report = engine().run(automation(node("1", Step.RunAutomation("child"))), RunSource.MANUAL)
        assertEquals(listOf<Step>(torch), executed)
        assertEquals(RunStatus.SUCCESS, report.status)
    }

    @Test
    fun selfRecursionIsBlocked() = runTest {
        val self = automation(node("1", Step.RunAutomation("a")))
        library["a"] = self
        val report = engine().run(self, RunSource.MANUAL)
        assertEquals(ErrorCode.RECURSION, report.entries.single().code)
    }

    @Test
    fun cancellationReportsCancelled() = runTest {
        var finished: RunReport? = null
        val job = launch {
            try {
                engine().run(automation(node("1", Step.Wait(10_000)), node("2", torch)), RunSource.MANUAL) { e ->
                    if (e is RunEvent.Finished) finished = e.report
                }
            } catch (_: CancellationException) {
            }
        }
        runCurrent()
        job.cancel()
        job.join()
        assertEquals(RunStatus.CANCELLED, finished?.status)
        assertTrue(executed.isEmpty())
    }

    @Test
    fun pauseHoldsExecution() = runTest {
        val control = RunControl()
        control.pause()
        val job = launch { engine().run(automation(node("1", vol)), RunSource.MANUAL, control) }
        advanceTimeBy(5_000)
        runCurrent()
        assertTrue(executed.isEmpty())
        control.resume()
        job.join()
        assertEquals(listOf<Step>(vol), executed)
    }
}
