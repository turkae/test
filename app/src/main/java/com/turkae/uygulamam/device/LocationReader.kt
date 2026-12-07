package com.turkae.uygulamam.device

import android.annotation.SuppressLint
import android.content.Context
import android.location.Address
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import androidx.core.location.LocationManagerCompat
import com.turkae.uygulamam.permissions.hasLocation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Locale
import kotlin.coroutines.resume

sealed interface LocationResult {
    data class Found(
        val latitude: Double,
        val longitude: Double,
        val accuracyM: Int,
        val address: String?,
        /** true: anlık konum alınamadı, sistemin son bilinen konumu kullanıldı. */
        val stale: Boolean,
    ) : LocationResult {
        val coords: String get() = String.format(Locale.US, "%.5f, %.5f", latitude, longitude)
    }
    data object NoPermission : LocationResult
    data object ServiceOff : LocationResult
    data object Unavailable : LocationResult
}

/**
 * Konumu yalnızca istendiği an bir kez okur (sürekli dinleme veya arka plan konumu yok).
 * Google Play Hizmetleri'ne bağımlı değildir; Android'in LocationManager'ını kullanır.
 */
class LocationReader(private val context: Context) {
    private val lm: LocationManager = context.getSystemService(LocationManager::class.java)

    @SuppressLint("MissingPermission")
    suspend fun read(timeoutMs: Long = 15_000): LocationResult {
        if (!hasLocation(context)) return LocationResult.NoPermission
        if (!LocationManagerCompat.isLocationEnabled(lm)) return LocationResult.ServiceOff
        val providers = lm.getProviders(true)
        // "fused" (Android 12+) ağ ve GPS'i birleştirir; yoksa önce ağ (hızlı), sonra GPS denenir.
        val order = listOf(FUSED, LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER).filter { it in providers }
        val fresh = withTimeoutOrNull(timeoutMs) { order.firstNotNullOfOrNull { current(it) } }
        val loc = fresh ?: providers.mapNotNull { runCatching { lm.getLastKnownLocation(it) }.getOrNull() }
            .maxByOrNull { it.time }
            ?: return LocationResult.Unavailable
        val address = withTimeoutOrNull(8_000) { address(loc) }
        return LocationResult.Found(loc.latitude, loc.longitude, loc.accuracy.toInt(), address, stale = fresh == null)
    }

    @SuppressLint("MissingPermission")
    private suspend fun current(provider: String): Location? = suspendCancellableCoroutine { cont ->
        val signal = CancellationSignal()
        cont.invokeOnCancellation { signal.cancel() }
        try {
            LocationManagerCompat.getCurrentLocation(lm, provider, signal, context.mainExec()) { loc ->
                if (cont.isActive) cont.resume(loc)
            }
        } catch (e: Exception) {
            if (cont.isActive) cont.resume(null)
        }
    }

    private companion object { const val FUSED = "fused" }

    private fun Context.mainExec() = androidx.core.content.ContextCompat.getMainExecutor(this)

    /** Geocoder internet gerektirir ve bazı cihazlarda yoktur; bulunamazsa yalnızca koordinat gösterilir. */
    @Suppress("DEPRECATION")
    private suspend fun address(loc: Location): String? {
        if (!Geocoder.isPresent()) return null
        val geocoder = Geocoder(context, Locale("tr", "TR"))
        val list: List<Address>? = if (Build.VERSION.SDK_INT >= 33) {
            suspendCancellableCoroutine { cont ->
                try {
                    geocoder.getFromLocation(loc.latitude, loc.longitude, 1, object : Geocoder.GeocodeListener {
                        override fun onGeocode(addresses: MutableList<Address>) { if (cont.isActive) cont.resume(addresses) }
                        override fun onError(errorMessage: String?) { if (cont.isActive) cont.resume(null) }
                    })
                } catch (e: Exception) {
                    if (cont.isActive) cont.resume(null)
                }
            }
        } else {
            withContext(Dispatchers.IO) { runCatching { geocoder.getFromLocation(loc.latitude, loc.longitude, 1) }.getOrNull() }
        }
        val a = list?.firstOrNull() ?: return null
        val line = a.getAddressLine(0)
        if (!line.isNullOrBlank()) return line
        return listOfNotNull(a.thoroughfare, a.subLocality, a.locality ?: a.subAdminArea, a.adminArea, a.countryName)
            .distinct().joinToString(", ").ifBlank { null }
    }
}
