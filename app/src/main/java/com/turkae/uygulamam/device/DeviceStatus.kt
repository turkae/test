package com.turkae.uygulamam.device

import android.app.ActivityManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.StatFs
import com.turkae.uygulamam.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.stateIn
import java.util.Locale

data class BatteryInfo(
    val level: Int,
    val charging: Boolean,
    val plugged: PowerSource,
    val temperatureC: Float?,
    val voltageMv: Int?,
    val healthy: Boolean,
)

enum class PowerSource { NONE, AC, USB, WIRELESS }

enum class NetType { NONE, WIFI, CELLULAR, ETHERNET, VPN, OTHER }

data class NetworkStatus(val connected: Boolean, val type: NetType, val validated: Boolean, val metered: Boolean)

data class StorageInfo(val totalBytes: Long, val freeBytes: Long) {
    val usedFraction: Float get() = if (totalBytes <= 0) 0f else 1f - freeBytes.toFloat() / totalBytes
}

data class MemoryStatus(val totalBytes: Long, val availableBytes: Long, val low: Boolean) {
    val usedFraction: Float get() = if (totalBytes <= 0) 0f else 1f - availableBytes.toFloat() / totalBytes
}

class DeviceStatusRepository(private val context: Context, scope: CoroutineScope) {
    private val connectivity = context.getSystemService(ConnectivityManager::class.java)

    val battery: StateFlow<BatteryInfo?> = callbackFlow {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) { trySend(parseBattery(intent)) }
        }
        val sticky = registerReceiverCompat(receiver, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        sticky?.let { trySend(parseBattery(it)) }
        awaitClose { runCatching { context.unregisterReceiver(receiver) } }
    }.distinctUntilChanged().stateIn(scope, SharingStarted.WhileSubscribed(5_000), batteryNow())

    val network: StateFlow<NetworkStatus> = callbackFlow {
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) { trySend(networkNow()) }
            override fun onLost(network: Network) { trySend(networkNow()) }
            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) { trySend(networkNow()) }
        }
        trySend(networkNow())
        connectivity.registerDefaultNetworkCallback(callback)
        awaitClose { runCatching { connectivity.unregisterNetworkCallback(callback) } }
    }.distinctUntilChanged().stateIn(scope, SharingStarted.WhileSubscribed(5_000), networkNow())

    @Suppress("UnspecifiedRegisterReceiverFlag")
    private fun registerReceiverCompat(receiver: BroadcastReceiver, filter: IntentFilter): Intent? =
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        else context.registerReceiver(receiver, filter)

    fun batteryNow(): BatteryInfo? =
        context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))?.let(::parseBattery)

    private fun parseBattery(intent: Intent): BatteryInfo {
        val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).takeIf { it > 0 } ?: 100
        val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val plugged = when (intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0)) {
            BatteryManager.BATTERY_PLUGGED_AC -> PowerSource.AC
            BatteryManager.BATTERY_PLUGGED_USB -> PowerSource.USB
            BatteryManager.BATTERY_PLUGGED_WIRELESS -> PowerSource.WIRELESS
            else -> PowerSource.NONE
        }
        val temp = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)
        val volt = intent.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1)
        val health = intent.getIntExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_UNKNOWN)
        return BatteryInfo(
            level = if (level >= 0) level * 100 / scale else 0,
            charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL,
            plugged = plugged,
            temperatureC = if (temp != Int.MIN_VALUE) temp / 10f else null,
            voltageMv = volt.takeIf { it > 0 },
            healthy = health == BatteryManager.BATTERY_HEALTH_GOOD || health == BatteryManager.BATTERY_HEALTH_UNKNOWN,
        )
    }

    fun networkNow(): NetworkStatus {
        val net = connectivity.activeNetwork ?: return NetworkStatus(false, NetType.NONE, false, false)
        val caps = connectivity.getNetworkCapabilities(net) ?: return NetworkStatus(false, NetType.NONE, false, false)
        val type = when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> NetType.VPN
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> NetType.WIFI
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> NetType.CELLULAR
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> NetType.ETHERNET
            else -> NetType.OTHER
        }
        return NetworkStatus(
            connected = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET),
            type = type,
            validated = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED),
            metered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED),
        )
    }

    fun storage(): StorageInfo = runCatching {
        val stat = StatFs(Environment.getDataDirectory().path)
        StorageInfo(stat.totalBytes, stat.availableBytes)
    }.getOrDefault(StorageInfo(0, 0))

    fun memory(): MemoryStatus {
        val am = context.getSystemService(ActivityManager::class.java)
        val info = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        return MemoryStatus(info.totalMem, info.availMem, info.lowMemory)
    }

    fun deviceInfo(): List<Pair<Int, String>> {
        val dm = context.resources.displayMetrics
        return listOf(
            R.string.info_model to "${Build.MANUFACTURER.replaceFirstChar { it.titlecase(Locale.ROOT) }} ${Build.MODEL}",
            R.string.info_android to "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})",
            R.string.info_security_patch to Build.VERSION.SECURITY_PATCH,
            R.string.info_display to "${dm.widthPixels} × ${dm.heightPixels} · ${dm.densityDpi} dpi",
            R.string.info_cpu to Build.SUPPORTED_ABIS.joinToString(", "),
            R.string.info_cores to Runtime.getRuntime().availableProcessors().toString(),
            R.string.info_build to Build.DISPLAY,
        )
    }
}

fun formatBytes(bytes: Long): String {
    if (bytes < 1024) return "$bytes B"
    val units = listOf("KB", "MB", "GB", "TB")
    var value = bytes.toDouble() / 1024
    var i = 0
    while (value >= 1024 && i < units.lastIndex) { value /= 1024; i++ }
    return String.format(Locale.forLanguageTag("tr"), if (value >= 100) "%.0f %s" else "%.1f %s", value, units[i])
}
