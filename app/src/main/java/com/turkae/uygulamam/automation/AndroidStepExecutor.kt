package com.turkae.uygulamam.automation

import android.content.Context
import android.content.Intent
import android.net.Uri
import com.turkae.nexus.core.engine.ConditionEvaluator
import com.turkae.nexus.core.engine.ErrorCode
import com.turkae.nexus.core.engine.PlanValidator
import com.turkae.nexus.core.engine.StepExecutor
import com.turkae.nexus.core.engine.StepOutcome
import com.turkae.nexus.core.model.Condition
import com.turkae.nexus.core.model.Step
import com.turkae.nexus.core.model.VolumeStream
import com.turkae.nexus.core.schedule.Schedule
import com.turkae.uygulamam.R
import com.turkae.uygulamam.accessibility.AccessibilityBridge
import com.turkae.uygulamam.accessibility.OpResult
import com.turkae.uygulamam.accessibility.ScreenOps
import com.turkae.uygulamam.device.AppCatalog
import com.turkae.uygulamam.device.DeviceStatusRepository
import com.turkae.uygulamam.device.Launcher
import com.turkae.uygulamam.device.NetType
import com.turkae.uygulamam.device.SystemController
import com.turkae.uygulamam.device.formatBytes
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Calendar

class AndroidStepExecutor(
    private val context: Context,
    private val system: SystemController,
    private val launcher: Launcher,
    private val apps: AppCatalog,
    private val device: DeviceStatusRepository,
    private val notifier: RunNotifier,
    private val location: com.turkae.uygulamam.device.LocationReader,
) : StepExecutor {

    private fun s(id: Int, vararg args: Any): String = context.getString(id, *args)

    private fun a11yOff() = StepOutcome.Failure(ErrorCode.ACCESSIBILITY_OFF, s(R.string.err_a11y_off))

    private fun fromOp(r: OpResult, okDetail: String = ""): StepOutcome = when (r) {
        is OpResult.Ok -> if (r.detail == "unverified") StepOutcome.Success(s(R.string.ok_input_unverified), verified = false)
            else StepOutcome.Success(okDetail.ifEmpty { r.detail })
        is OpResult.Fail -> when (r.reason) {
            OpResult.Reason.SERVICE_OFF -> a11yOff()
            OpResult.Reason.NOT_FOUND -> StepOutcome.Failure(ErrorCode.NOT_FOUND, s(R.string.err_element_not_found))
            OpResult.Reason.REFUSED_PASSWORD -> StepOutcome.Failure(ErrorCode.INVALID, s(R.string.err_password_field))
            OpResult.Reason.ACTION_FAILED -> StepOutcome.Failure(ErrorCode.SYSTEM_ERROR, s(R.string.err_action_failed))
            OpResult.Reason.NOT_SUPPORTED -> StepOutcome.Failure(ErrorCode.NOT_SUPPORTED, s(R.string.err_android_version))
        }
    }

    override suspend fun execute(step: Step): StepOutcome = when (step) {
        is Step.SetVolume -> system.setVolume(step.stream, step.percent)
        is Step.AdjustVolume -> system.adjustVolume(step.stream, step.deltaPercent)
        is Step.SetRingerMode -> system.setRingerMode(step.mode)
        is Step.SetBrightness -> system.setBrightness(step.percent)
        is Step.SetAutoBrightness -> system.setAutoBrightness(step.enabled)
        is Step.SetScreenTimeout -> system.setScreenTimeout(step.seconds)
        is Step.SetAutoRotate -> system.setAutoRotate(step.enabled)
        is Step.SetDnd -> system.setDnd(step.mode)
        is Step.SetTorch -> system.setTorch(step.enabled)
        is Step.OpenApp -> openApp(step)
        is Step.OpenUrl -> openUrl(step)
        is Step.OpenSettings -> openWithCheck(launcher.openSettings(step.panel), s(R.string.ok_settings_opened))
        is Step.OpenAppSettings -> {
            val app = apps.resolve(step.packageName, step.label)
                ?: return StepOutcome.Failure(ErrorCode.NOT_FOUND, s(R.string.err_app_not_found, step.label ?: step.packageName.orEmpty()))
            openWithCheck(launcher.openAppDetails(app.packageName), app.label)
        }
        is Step.GlobalAction -> fromOp(ScreenOps.globalAction(step.action))
        is Step.TapText -> fromOp(ScreenOps.tapText(step.text, step.exact))
        is Step.TapViewId -> fromOp(ScreenOps.tapViewId(step.viewId))
        is Step.InputText -> fromOp(ScreenOps.inputText(step.text, step.fieldHint), s(R.string.ok_text_written))
        is Step.Scroll -> fromOp(ScreenOps.scroll(step.direction))
        is Step.WaitForText -> when {
            !AccessibilityBridge.isConnected -> a11yOff()
            ScreenOps.waitForText(step.text, step.timeoutMs) -> StepOutcome.Success(s(R.string.ok_text_visible))
            else -> StepOutcome.Failure(ErrorCode.TIMEOUT, s(R.string.err_text_not_seen, step.text))
        }
        is Step.WaitForApp -> when {
            !AccessibilityBridge.isConnected -> a11yOff()
            ScreenOps.waitForPackage(step.packageName, step.timeoutMs) -> StepOutcome.Success()
            else -> StepOutcome.Failure(ErrorCode.TIMEOUT, s(R.string.err_app_not_opened))
        }
        Step.CaptureScreen -> {
            val snap = ScreenOps.snapshot() ?: return a11yOff()
            val texts = snap.elements.mapNotNull { it.text ?: it.description }.distinct().take(25)
            StepOutcome.Success(s(R.string.ok_capture, snap.elements.size, apps.label(snap.packageName.orEmpty()), texts.joinToString(" · ")))
        }
        Step.StatusReport -> StepOutcome.Success(statusSummary())
        Step.GetLocation -> readLocation()
        is Step.ShowMessage -> if (notifier.message(step.text)) StepOutcome.Success()
            else StepOutcome.Success(s(R.string.ok_message_toast), verified = false)
        is Step.Wait, is Step.RunAutomation -> StepOutcome.Failure(ErrorCode.INVALID, "engine")
    }

    private fun openWithCheck(started: Boolean, detail: String): StepOutcome =
        if (started) StepOutcome.Success(detail, verified = AccessibilityBridge.isConnected)
        else StepOutcome.Failure(ErrorCode.NOT_SUPPORTED, s(R.string.err_screen_unavailable))

    private suspend fun openApp(step: Step.OpenApp): StepOutcome {
        val app = apps.resolve(step.packageName, step.label)
            ?: return StepOutcome.Failure(ErrorCode.NOT_FOUND, s(R.string.err_app_not_found, step.label ?: step.packageName.orEmpty()))
        val intent = apps.launchIntent(app.packageName)
            ?: return StepOutcome.Failure(ErrorCode.NOT_SUPPORTED, s(R.string.err_app_no_launcher, app.label))
        if (!launcher.start(intent)) return StepOutcome.Failure(ErrorCode.SYSTEM_ERROR, s(R.string.err_app_launch_failed, app.label))
        if (!AccessibilityBridge.isConnected) return StepOutcome.Success(s(R.string.ok_app_started_unverified, app.label), verified = false)
        return if (ScreenOps.waitForPackage(app.packageName, 4_000)) StepOutcome.Success(s(R.string.ok_app_opened, app.label))
        else StepOutcome.Failure(ErrorCode.VERIFICATION_FAILED, s(R.string.err_app_not_foreground, app.label))
    }

    private suspend fun openUrl(step: Step.OpenUrl): StepOutcome {
        if (!PlanValidator.isSafeUrl(step.url)) return StepOutcome.Failure(ErrorCode.INVALID, s(R.string.err_bad_url))
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(step.url)).addCategory(Intent.CATEGORY_BROWSABLE)
        step.packageName?.let { pkg -> if (apps.isInstalled(pkg)) intent.setPackage(pkg) }
        return openWithCheck(launcher.start(intent), step.url)
    }

    private suspend fun readLocation(): StepOutcome = when (val r = location.read()) {
        is com.turkae.uygulamam.device.LocationResult.Found -> {
            val coords = if (r.stale) s(R.string.ok_location_last, r.coords, r.accuracyM) else s(R.string.ok_location, r.coords, r.accuracyM)
            StepOutcome.Success(r.address?.let { "$it\n$coords" } ?: coords)
        }
        com.turkae.uygulamam.device.LocationResult.NoPermission -> StepOutcome.Failure(ErrorCode.PERMISSION_MISSING, s(R.string.err_location_permission))
        com.turkae.uygulamam.device.LocationResult.ServiceOff -> StepOutcome.Failure(ErrorCode.NOT_SUPPORTED, s(R.string.err_location_off))
        com.turkae.uygulamam.device.LocationResult.Unavailable -> StepOutcome.Failure(ErrorCode.TIMEOUT, s(R.string.err_location_unavailable))
    }

    suspend fun statusSummary(): String = withContext(Dispatchers.Default) {
        val b = device.batteryNow()
        val n = device.networkNow()
        val st = device.storage()
        val m = device.memory()
        val net = when (n.type) {
            NetType.WIFI -> s(R.string.net_wifi)
            NetType.CELLULAR -> s(R.string.net_cellular)
            NetType.ETHERNET -> s(R.string.net_ethernet)
            NetType.VPN -> s(R.string.net_vpn)
            NetType.OTHER -> s(R.string.net_other)
            NetType.NONE -> s(R.string.net_none)
        }
        listOf(
            s(R.string.summary_battery, b?.level ?: 0, s(if (b?.charging == true) R.string.charging else R.string.not_charging)),
            s(R.string.summary_network, net, s(if (n.validated) R.string.net_validated else R.string.net_not_validated)),
            s(R.string.summary_storage, formatBytes(st.freeBytes), formatBytes(st.totalBytes)),
            s(R.string.summary_memory, formatBytes(m.availableBytes), formatBytes(m.totalBytes)),
            s(R.string.summary_volume, system.volumePercent(VolumeStream.MEDIA)),
        ).joinToString(" · ")
    }
}

class AndroidConditionEvaluator(private val device: DeviceStatusRepository) : ConditionEvaluator {
    override suspend fun evaluate(condition: Condition): Boolean = when (condition) {
        is Condition.BatteryBelow -> (device.batteryNow()?.level ?: 100) < condition.percent
        is Condition.BatteryAbove -> (device.batteryNow()?.level ?: 0) > condition.percent
        is Condition.Charging -> (device.batteryNow()?.charging == true) == condition.charging
        is Condition.NetworkConnected -> device.networkNow().connected == condition.connected
        is Condition.WifiConnected -> (device.networkNow().type == NetType.WIFI) == condition.connected
        is Condition.TimeBetween -> {
            val c = Calendar.getInstance()
            Schedule.minuteInRange(c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE), condition.startMinute, condition.endMinute)
        }
        is Condition.AppInForeground -> {
            check(AccessibilityBridge.isConnected) { "Erişilebilirlik hizmeti kapalı" }
            ScreenOps.currentPackage() == condition.packageName
        }
        is Condition.TextOnScreen -> {
            check(AccessibilityBridge.isConnected) { "Erişilebilirlik hizmeti kapalı" }
            ScreenOps.isTextVisible(condition.text)
        }
        is Condition.Not -> !evaluate(condition.condition)
    }
}
