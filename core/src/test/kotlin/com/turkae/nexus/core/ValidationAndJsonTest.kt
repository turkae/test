package com.turkae.nexus.core

import com.turkae.nexus.core.ai.AiPlanPrompt
import com.turkae.nexus.core.ai.AiPlanRequest
import com.turkae.nexus.core.ai.AiPlanResult
import com.turkae.nexus.core.engine.PlanValidator
import com.turkae.nexus.core.model.AccentColor
import com.turkae.nexus.core.model.Automation
import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.FailurePolicy
import com.turkae.nexus.core.model.NexusJson
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.StepNode
import com.turkae.nexus.core.model.Trigger
import com.turkae.nexus.core.model.TriggerSpec
import com.turkae.nexus.core.model.VolumeStream
import com.turkae.nexus.core.schedule.Schedule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

class ValidationAndJsonTest {
    private val validator = PlanValidator(setOf("known"))

    @Test fun validPlanHasNoIssues() {
        val nodes = listOf(StepNode("1", Step.SetVolume(VolumeStream.MEDIA, 50)), StepNode("2", Step.OpenUrl("https://example.com")))
        assertTrue(validator.validate(nodes).isEmpty())
    }

    @Test fun rejectsUnsafeValues() {
        val nodes = listOf(
            StepNode("1", Step.SetVolume(VolumeStream.MEDIA, 150)),
            StepNode("2", Step.OpenUrl("javascript:alert(1)")),
            StepNode("3", Step.RunAutomation("missing")),
            StepNode("4", Step.OpenApp(packageName = "not a package")),
            StepNode("5", Step.SetTorch(true), repeat = 0),
        )
        assertEquals(listOf("1", "2", "3", "4", "5"), validator.validate(nodes).map { it.path })
    }

    @Test fun sensitiveSteps() {
        assertTrue(PlanValidator.isSensitive(Step.InputText("x")))
        assertFalse(PlanValidator.isSensitive(Step.SetTorch(true)))
    }

    @Test fun automationRoundTrip() {
        val a = Automation(
            id = "x", name = "Gece", color = AccentColor.VIOLET, favorite = true, keywords = listOf("gece"),
            steps = listOf(
                StepNode("1", Step.SetBrightness(10), condition = Condition.Not(Condition.Charging(true)), onFailure = FailurePolicy.FALLBACK,
                    fallback = listOf(StepNode("1a", Step.StatusReport))),
                StepNode("2", Step.CaptureScreen),
            ),
            triggers = listOf(TriggerSpec("t", Trigger.TimeOfDay(23, 0, setOf(1, 2, 3)))),
        )
        val text = NexusJson.exportBundle(listOf(a), 1L)
        assertEquals(listOf(a), NexusJson.importBundle(text))
        assertTrue(text.contains("\"type\": \"set_brightness\""))
    }

    @Test(expected = IllegalArgumentException::class)
    fun importRejectsForeignFile() {
        NexusJson.importBundle("""{"format":"other","version":1,"exportedAt":0,"automations":[]}""")
    }

    @Test fun aiResponseParsing() {
        val text = """Plan aşağıda:
            {"explanation":"Gece hazırlığı","steps":[
              {"type":"set_volume","stream":"MEDIA","percent":20},
              {"type":"hack_phone"},
              {"type":"open_app","label":"WhatsApp"}
            ],"unsupported":["Wi-Fi doğrudan kapatılamaz"]}"""
        val r = AiPlanPrompt.parse(text) as AiPlanResult.Plan
        assertEquals(listOf(Step.SetVolume(VolumeStream.MEDIA, 20), Step.OpenApp(label = "WhatsApp")), r.steps)
        assertEquals(2, r.unsupported.size)
        assertEquals("Gece hazırlığı", r.explanation)
    }

    @Test fun aiAnswerOnly() {
        val r = AiPlanPrompt.parse("""{"answer":"Ankara Türkiye'nin başkentidir.","explanation":"","steps":[],"unsupported":[]}""") as AiPlanResult.Plan
        assertEquals("Ankara Türkiye'nin başkentidir.", r.answer)
        assertTrue(r.steps.isEmpty())
    }

    @Test fun aiLocationStepAndHistoryPrompt() {
        val r = AiPlanPrompt.parse("""{"steps":[{"type":"get_location"}]}""") as AiPlanResult.Plan
        assertEquals(listOf<Step>(Step.GetLocation), r.steps)
        assertTrue(com.turkae.nexus.core.engine.PlanValidator.isReadOnly(Step.GetLocation))
        val msg = AiPlanPrompt.userMessage(AiPlanRequest("peki yarın?", emptyList(), now = "7 Aralık 2026", history = listOf("bugün ne günü" to "Pazartesi")))
        assertTrue(msg.contains("Şu an: 7 Aralık 2026"))
        assertTrue(msg.contains("NEXUS: Pazartesi"))
        assertTrue(msg.endsWith("Komut: peki yarın?"))
    }

    @Test fun aiGarbageIsError() = assertTrue(AiPlanPrompt.parse("üzgünüm") is AiPlanResult.Error)

    @Test fun nextOccurrence() {
        val zone = ZoneId.of("Europe/Istanbul")
        val now = ZonedDateTime.of(2026, 12, 7, 22, 0, 0, 0, zone) // Pazartesi
        assertEquals(ZonedDateTime.of(2026, 12, 7, 23, 0, 0, 0, zone), Schedule.nextOccurrence(now, Trigger.TimeOfDay(23, 0)))
        assertEquals(ZonedDateTime.of(2026, 12, 8, 7, 30, 0, 0, zone), Schedule.nextOccurrence(now, Trigger.TimeOfDay(7, 30)))
        // Yalnızca Cuma
        assertEquals(ZonedDateTime.of(2026, 12, 11, 9, 0, 0, 0, zone), Schedule.nextOccurrence(now, Trigger.TimeOfDay(9, 0, setOf(5))))
    }

    @Test fun ranges() {
        assertTrue(Schedule.minuteInRange(23 * 60, 22 * 60, 6 * 60))
        assertTrue(Schedule.minuteInRange(60, 22 * 60, 6 * 60))
        assertFalse(Schedule.minuteInRange(12 * 60, 22 * 60, 6 * 60))
        assertTrue(Schedule.batteryCrossed(21, 20, 20, below = true))
        assertFalse(Schedule.batteryCrossed(20, 19, 20, below = true))
        assertFalse(Schedule.batteryCrossed(null, 10, 20, below = true))
        assertTrue(Schedule.batteryCrossed(79, 80, 80, below = false))
    }
}
