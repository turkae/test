package com.turkae.uygulamam

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import androidx.lifecycle.lifecycleScope
import com.turkae.nexus.core.engine.RunSource
import com.turkae.uygulamam.shortcuts.ShortcutPublisher
import com.turkae.uygulamam.ui.LocalContainer
import com.turkae.uygulamam.ui.NexusRoot
import com.turkae.uygulamam.ui.theme.NexusTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val container get() = (application as NexusApp).container

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        handleIntent(intent)
        setContent {
            CompositionLocalProvider(LocalContainer provides container) {
                NexusTheme { NexusRoot() }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        // Kullanıcı ayarlardan bir izni kaldırmış olabilir.
        container.permissions.refresh()
    }

    private fun handleIntent(intent: Intent?) {
        if (intent?.action != ShortcutPublisher.ACTION_RUN) return
        val id = intent.getStringExtra(ShortcutPublisher.EXTRA_ID) ?: return
        intent.action = null
        lifecycleScope.launch {
            container.automations.get(id)?.let { container.runner.launch(it, RunSource.SHORTCUT) }
        }
    }
}
