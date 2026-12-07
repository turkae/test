package com.shadow.app.presentation.links

import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.shadow.app.BuildConfig
import com.shadow.app.R
import com.shadow.app.domain.links.SharedLink
import com.shadow.app.domain.links.SharedLinks
import com.shadow.app.presentation.components.PrimaryButton
import com.shadow.app.presentation.components.ShadowField

/** Güvenli tarayıcı geçişi: YALNIZCA kendi sitemizin adresi, temelden yeniden kurularak açılır (bkz. [SharedLinks]). */
fun openInBrowser(context: Context, link: SharedLink): Boolean {
    val url = SharedLinks.url(link, BuildConfig.PUBLIC_BASE_URL)
    return try { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))); true } catch (e: ActivityNotFoundException) { false }
}

fun shareText(context: Context, text: String) {
    context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text) }, null))
}

@Composable
fun OpenLinkScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    var input by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<Int?>(null) }
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            TextButton(onClick = onBack) { Text("← " + stringResource(R.string.nav_profile)) }
            Text(stringResource(R.string.link_title), color = MaterialTheme.colorScheme.onBackground, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(stringResource(R.string.link_intro), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(stringResource(R.string.link_privacy), color = MaterialTheme.colorScheme.tertiary, fontSize = 12.sp)
            ShadowField(stringResource(R.string.link_field), input, { input = it.take(300); error = null })
            OutlinedButton(onClick = {
                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                input = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.text?.toString().orEmpty().take(300); error = null
            }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.link_paste)) }
            error?.let { Text(stringResource(it), color = MaterialTheme.colorScheme.error, fontSize = 13.sp) }
            PrimaryButton(stringResource(R.string.link_open), {
                val link = SharedLinks.parse(input, BuildConfig.PUBLIC_BASE_URL)
                error = when { link == null -> R.string.link_invalid; !openInBrowser(context, link) -> R.string.link_no_browser; else -> null }
            }, enabled = input.isNotBlank())
        }
    }
}
