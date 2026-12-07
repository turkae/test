package com.turkae.uygulamam

import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.RingerMode
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.Trigger
import com.turkae.uygulamam.automation.StepTexts
import com.turkae.uygulamam.automation.StepType
import com.turkae.uygulamam.permissions.NexusPermission
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class StepCatalogTest {
    @Test
    fun everyStepTypeRoundTrips() {
        StepType.entries.forEach { type ->
            assertEquals(type, StepType.of(type.create()))
        }
    }

    @Test
    fun screenStepsRequireAccessibility() {
        listOf(Step.TapText("Tamam"), Step.InputText("x"), Step.Scroll(), Step.CaptureScreen, Step.WaitForText("a")).forEach {
            assertTrue(NexusPermission.ACCESSIBILITY in StepTexts.requiredPermissions(it))
        }
    }

    @Test
    fun settingsStepsRequireWriteSettings() {
        listOf(Step.SetBrightness(10), Step.SetScreenTimeout(30), Step.SetAutoRotate(true)).forEach {
            assertEquals(setOf(NexusPermission.WRITE_SETTINGS), StepTexts.requiredPermissions(it))
        }
    }

    @Test
    fun silentRingerNeedsDndButVibrateDoesNot() {
        assertEquals(setOf(NexusPermission.DND_ACCESS), StepTexts.requiredPermissions(Step.SetRingerMode(RingerMode.SILENT)))
        assertTrue(StepTexts.requiredPermissions(Step.SetRingerMode(RingerMode.VIBRATE)).isEmpty())
    }

    @Test
    fun harmlessStepsNeedNoPermission() {
        listOf(Step.SetVolume(percent = 30), Step.SetTorch(true), Step.StatusReport, Step.Wait(1000)).forEach {
            assertTrue(StepTexts.requiredPermissions(it).isEmpty())
        }
    }

    @Test
    fun locationNeedsLocationPermission() {
        assertEquals(setOf(NexusPermission.LOCATION), StepTexts.requiredPermissions(Step.GetLocation))
    }

    @Test
    fun conditionAndTriggerPermissions() {
        assertEquals(setOf(NexusPermission.ACCESSIBILITY), StepTexts.requiredPermissions(Condition.Not(Condition.TextOnScreen("x"))))
        assertEquals(setOf(NexusPermission.NOTIFICATION_LISTENER), StepTexts.requiredPermissions(Trigger.NotificationReceived("pkg")))
        assertTrue(StepTexts.requiredPermissions(Trigger.BatteryLevel(20)).isEmpty())
    }
}
