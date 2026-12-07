package com.turkae.uygulamam.device

import android.app.NotificationManager
import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.os.Build
import android.provider.Settings
import com.turkae.nexus.core.engine.ErrorCode
import com.turkae.nexus.core.engine.StepOutcome
import com.turkae.nexus.core.model.DndMode
import com.turkae.nexus.core.model.RingerMode
import com.turkae.nexus.core.model.VolumeStream
import com.turkae.uygulamam.R
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlin.math.roundToInt

/**
 * Android'in normal uygulamalara izin verdiği sistem ayarlarını değiştirir.
 * Her işlem sonucu, ayar tekrar okunarak doğrulanır.
 */
class SystemController(private val context: Context) {
    private val audio = context.getSystemService(AudioManager::class.java)
    private val notifications = context.getSystemService(NotificationManager::class.java)
    private val camera = context.getSystemService(CameraManager::class.java)
    private val resolver = context.contentResolver

    private fun s(id: Int, vararg args: Any): String = context.getString(id, *args)

    // ---- Ses -----------------------------------------------------------------

    fun streamType(stream: VolumeStream): Int = when (stream) {
        VolumeStream.MEDIA -> AudioManager.STREAM_MUSIC
        VolumeStream.RING -> AudioManager.STREAM_RING
        VolumeStream.NOTIFICATION -> AudioManager.STREAM_NOTIFICATION
        VolumeStream.ALARM -> AudioManager.STREAM_ALARM
        VolumeStream.CALL -> AudioManager.STREAM_VOICE_CALL
    }

    private fun minIndex(type: Int): Int = if (Build.VERSION.SDK_INT >= 28) audio.getStreamMinVolume(type) else 0

    fun volumePercent(stream: VolumeStream): Int {
        val type = streamType(stream)
        val max = audio.getStreamMaxVolume(type)
        val min = minIndex(type)
        if (max <= min) return 0
        return ((audio.getStreamVolume(type) - min) * 100f / (max - min)).roundToInt()
    }

    fun setVolume(stream: VolumeStream, percent: Int): StepOutcome {
        if (audio.isVolumeFixed) return StepOutcome.Failure(ErrorCode.NOT_SUPPORTED, s(R.string.err_volume_fixed))
        val type = streamType(stream)
        val max = audio.getStreamMaxVolume(type)
        val min = minIndex(type)
        val target = (min + (max - min) * percent.coerceIn(0, 100) / 100f).roundToInt().coerceIn(min, max)
        return try {
            audio.setStreamVolume(type, target, 0)
            val actual = audio.getStreamVolume(type)
            if (actual == target) StepOutcome.Success(s(R.string.ok_volume, volumePercent(stream)))
            else StepOutcome.Success(s(R.string.ok_volume_partial, volumePercent(stream)), verified = false)
        } catch (e: SecurityException) {
            StepOutcome.Failure(ErrorCode.PERMISSION_MISSING, s(R.string.err_needs_dnd_access))
        }
    }

    fun adjustVolume(stream: VolumeStream, delta: Int): StepOutcome =
        setVolume(stream, (volumePercent(stream) + delta).coerceIn(0, 100))

    fun ringerMode(): RingerMode = when (audio.ringerMode) {
        AudioManager.RINGER_MODE_SILENT -> RingerMode.SILENT
        AudioManager.RINGER_MODE_VIBRATE -> RingerMode.VIBRATE
        else -> RingerMode.NORMAL
    }

    fun setRingerMode(mode: RingerMode): StepOutcome {
        val value = when (mode) {
            RingerMode.NORMAL -> AudioManager.RINGER_MODE_NORMAL
            RingerMode.VIBRATE -> AudioManager.RINGER_MODE_VIBRATE
            RingerMode.SILENT -> AudioManager.RINGER_MODE_SILENT
        }
        return try {
            audio.ringerMode = value
            if (audio.ringerMode == value) StepOutcome.Success(s(R.string.ok_ringer))
            else StepOutcome.Failure(ErrorCode.VERIFICATION_FAILED, s(R.string.err_ringer_not_applied))
        } catch (e: SecurityException) {
            StepOutcome.Failure(ErrorCode.PERMISSION_MISSING, s(R.string.err_needs_dnd_access))
        }
    }

    // ---- Ekran ayarları (WRITE_SETTINGS) ---------------------------------------

    fun canWriteSettings(): Boolean = Settings.System.canWrite(context)

    private inline fun writeSetting(block: () -> StepOutcome): StepOutcome {
        if (!canWriteSettings()) return StepOutcome.Failure(ErrorCode.PERMISSION_MISSING, s(R.string.err_needs_write_settings))
        return try { block() } catch (e: SecurityException) {
            StepOutcome.Failure(ErrorCode.PERMISSION_MISSING, s(R.string.err_needs_write_settings))
        } catch (e: IllegalArgumentException) {
            StepOutcome.Failure(ErrorCode.NOT_SUPPORTED, e.message.orEmpty())
        }
    }

    fun brightnessPercent(): Int =
        (Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS, 128) * 100f / 255f).roundToInt()

    fun autoBrightness(): Boolean =
        Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, 0) == Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC

    fun setBrightness(percent: Int): StepOutcome = writeSetting {
        Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
        val value = (percent.coerceIn(0, 100) * 255 / 100).coerceAtLeast(1)
        Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS, value)
        if (Settings.System.getInt(resolver, Settings.System.SCREEN_BRIGHTNESS, -1) == value) StepOutcome.Success(s(R.string.ok_brightness, percent))
        else StepOutcome.Failure(ErrorCode.VERIFICATION_FAILED, s(R.string.err_not_applied))
    }

    fun setAutoBrightness(enabled: Boolean): StepOutcome = writeSetting {
        val mode = if (enabled) Settings.System.SCREEN_BRIGHTNESS_MODE_AUTOMATIC else Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL
        Settings.System.putInt(resolver, Settings.System.SCREEN_BRIGHTNESS_MODE, mode)
        if (autoBrightness() == enabled) StepOutcome.Success(s(if (enabled) R.string.ok_on else R.string.ok_off))
        else StepOutcome.Failure(ErrorCode.VERIFICATION_FAILED, s(R.string.err_not_applied))
    }

    fun screenTimeoutSeconds(): Int = Settings.System.getInt(resolver, Settings.System.SCREEN_OFF_TIMEOUT, 30_000) / 1000

    fun setScreenTimeout(seconds: Int): StepOutcome = writeSetting {
        val ms = seconds.coerceIn(5, 1800) * 1000
        Settings.System.putInt(resolver, Settings.System.SCREEN_OFF_TIMEOUT, ms)
        if (Settings.System.getInt(resolver, Settings.System.SCREEN_OFF_TIMEOUT, -1) == ms) StepOutcome.Success(s(R.string.ok_timeout, seconds))
        else StepOutcome.Failure(ErrorCode.VERIFICATION_FAILED, s(R.string.err_not_applied))
    }

    fun autoRotate(): Boolean = Settings.System.getInt(resolver, Settings.System.ACCELEROMETER_ROTATION, 0) == 1

    fun setAutoRotate(enabled: Boolean): StepOutcome = writeSetting {
        Settings.System.putInt(resolver, Settings.System.ACCELEROMETER_ROTATION, if (enabled) 1 else 0)
        if (autoRotate() == enabled) StepOutcome.Success(s(if (enabled) R.string.ok_on else R.string.ok_off))
        else StepOutcome.Failure(ErrorCode.VERIFICATION_FAILED, s(R.string.err_not_applied))
    }

    // ---- Rahatsız Etmeyin --------------------------------------------------------

    fun hasDndAccess(): Boolean = notifications.isNotificationPolicyAccessGranted

    fun dndMode(): DndMode = when (notifications.currentInterruptionFilter) {
        NotificationManager.INTERRUPTION_FILTER_PRIORITY -> DndMode.PRIORITY
        NotificationManager.INTERRUPTION_FILTER_ALARMS -> DndMode.ALARMS
        NotificationManager.INTERRUPTION_FILTER_NONE -> DndMode.TOTAL_SILENCE
        else -> DndMode.OFF
    }

    fun setDnd(mode: DndMode): StepOutcome {
        if (!hasDndAccess()) return StepOutcome.Failure(ErrorCode.PERMISSION_MISSING, s(R.string.err_needs_dnd_access))
        val filter = when (mode) {
            DndMode.OFF -> NotificationManager.INTERRUPTION_FILTER_ALL
            DndMode.PRIORITY -> NotificationManager.INTERRUPTION_FILTER_PRIORITY
            DndMode.ALARMS -> NotificationManager.INTERRUPTION_FILTER_ALARMS
            DndMode.TOTAL_SILENCE -> NotificationManager.INTERRUPTION_FILTER_NONE
        }
        return try {
            notifications.setInterruptionFilter(filter)
            if (notifications.currentInterruptionFilter == filter) StepOutcome.Success(s(R.string.ok_dnd))
            else StepOutcome.Success(s(R.string.ok_dnd_pending), verified = false)
        } catch (e: SecurityException) {
            StepOutcome.Failure(ErrorCode.PERMISSION_MISSING, s(R.string.err_needs_dnd_access))
        }
    }

    // ---- El feneri ---------------------------------------------------------------

    private val _torchOn = MutableStateFlow(false)
    val torchOn: StateFlow<Boolean> = _torchOn
    private var torchCallbackRegistered = false

    private fun flashCameraId(): String? = runCatching {
        camera.cameraIdList.firstOrNull { id ->
            val c = camera.getCameraCharacteristics(id)
            c.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true &&
                c.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
        } ?: camera.cameraIdList.firstOrNull { camera.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
    }.getOrNull()

    fun watchTorch() {
        if (torchCallbackRegistered) return
        val id = flashCameraId() ?: return
        runCatching {
            camera.registerTorchCallback(object : CameraManager.TorchCallback() {
                override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
                    if (cameraId == id) _torchOn.value = enabled
                }
            }, null)
            torchCallbackRegistered = true
        }
    }

    fun setTorch(enabled: Boolean): StepOutcome {
        val id = flashCameraId() ?: return StepOutcome.Failure(ErrorCode.NOT_SUPPORTED, s(R.string.err_no_flash))
        return try {
            camera.setTorchMode(id, enabled)
            _torchOn.value = enabled
            StepOutcome.Success(s(if (enabled) R.string.ok_on else R.string.ok_off))
        } catch (e: Exception) {
            StepOutcome.Failure(ErrorCode.SYSTEM_ERROR, s(R.string.err_flash_busy))
        }
    }
}
