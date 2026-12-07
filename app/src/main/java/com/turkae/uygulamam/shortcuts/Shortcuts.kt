package com.turkae.uygulamam.shortcuts

import android.content.Context
import android.content.Intent
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.turkae.nexus.core.engine.RunSource
import com.turkae.nexus.core.model.Automation
import com.turkae.uygulamam.MainActivity
import com.turkae.uygulamam.NexusApp
import com.turkae.uygulamam.R
import com.turkae.uygulamam.automation.RunAutomationWorker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Favori otomasyonları uygulama simgesine uzun basınca çıkan kısayollar olarak yayınlar. */
object ShortcutPublisher {
    const val ACTION_RUN = "com.turkae.uygulamam.RUN_AUTOMATION"
    const val EXTRA_ID = "automation_id"

    fun publish(context: Context, favorites: List<Automation>) {
        val shortcuts = favorites.take(ShortcutManagerCompat.getMaxShortcutCountPerActivity(context).coerceAtMost(4)).map { a ->
            ShortcutInfoCompat.Builder(context, "run-${a.id}")
                .setShortLabel(a.name.take(24))
                .setLongLabel(a.name)
                .setIcon(IconCompat.createWithResource(context, R.drawable.ic_nexus_bolt))
                .setIntent(
                    Intent(context, MainActivity::class.java).setAction(ACTION_RUN).putExtra(EXTRA_ID, a.id)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
                )
                .build()
        }
        runCatching { ShortcutManagerCompat.setDynamicShortcuts(context, shortcuts) }
    }
}

/** Hızlı ayarlar kutucuğu: ilk favori otomasyonu tek dokunuşla çalıştırır; çalışırken dokunmak durdurur. */
class NexusTileService : TileService() {
    private var scope: CoroutineScope? = null

    override fun onStartListening() {
        super.onStartListening()
        val s = CoroutineScope(SupervisorJob() + Dispatchers.Main)
        scope = s
        val container = (application as NexusApp).container
        s.launch { container.runner.active.collect { update() } }
    }

    override fun onStopListening() {
        scope?.cancel()
        scope = null
        super.onStopListening()
    }

    private fun favorite(): Automation? = (application as NexusApp).container.automations.automations.value.firstOrNull { it.favorite }

    private fun update() {
        val tile = qsTile ?: return
        val container = (application as NexusApp).container
        val running = container.runner.active.value
        val fav = favorite()
        tile.label = running?.name ?: fav?.name ?: getString(R.string.app_name)
        tile.state = when {
            running != null -> Tile.STATE_ACTIVE
            fav != null -> Tile.STATE_INACTIVE
            else -> Tile.STATE_UNAVAILABLE
        }
        tile.updateTile()
    }

    override fun onClick() {
        super.onClick()
        val container = (application as NexusApp).container
        if (container.runner.isRunning) {
            container.runner.stop()
            return
        }
        val fav = favorite() ?: return
        // Kutucuk paneli kapanınca süreç sonlanabilir; bu yüzden WorkManager ile çalıştırılır.
        RunAutomationWorker.enqueue(this, fav, RunSource.TILE)
    }
}
