package com.shadow.app.presentation.visitors

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.shadow.app.R
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.DistributionItem
import com.shadow.app.presentation.components.ErrorText

@Composable
private fun categoryLabel(key: String): String = when (key) {
    "mobile" -> stringResource(R.string.visitors_cat_mobile)
    "desktop" -> stringResource(R.string.visitors_cat_desktop)
    "tablet" -> stringResource(R.string.visitors_cat_tablet)
    "android" -> "Android"; "ios" -> "iOS"; "windows" -> "Windows"; "macos" -> "macOS"; "linux" -> "Linux"
    "chrome" -> "Chrome"; "safari" -> "Safari"; "firefox" -> "Firefox"; "edge" -> "Edge"
    "direct" -> stringResource(R.string.visitors_cat_direct)
    "instagram" -> "Instagram"; "snapchat" -> "Snapchat"; "whatsapp" -> "WhatsApp"
    "twitter" -> "X / Twitter"; "tiktok" -> "TikTok"; "telegram" -> "Telegram"
    else -> stringResource(R.string.visitors_cat_other)
}

@Composable
private fun Distribution(title: String, rows: List<DistributionItem>) {
    Text(title, color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.SemiBold)
    if (rows.isEmpty()) Text("–", color = MaterialTheme.colorScheme.onSurfaceVariant)
    rows.forEach { r ->
        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
            Text(categoryLabel(r.key), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(r.n.toString(), color = MaterialTheme.colorScheme.onBackground)
        }
    }
}

@Composable
fun VisitorsScreen(account: Account, onBack: () -> Unit, vm: VisitorsViewModel = hiltViewModel()) {
    val st by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(account.uid) { vm.load(account.uid) }
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            TextButton(onClick = onBack) { Text("← " + stringResource(R.string.nav_profile)) }
            Text(stringResource(R.string.visitors_title), color = MaterialTheme.colorScheme.onBackground, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(stringResource(R.string.visitors_untrusted), color = MaterialTheme.colorScheme.tertiary)
            Text(stringResource(R.string.visitors_no_identity), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
            if (!account.privacy.trackVisits) Text(stringResource(R.string.visitors_tracking_off), color = MaterialTheme.colorScheme.tertiary)
            ErrorText(st.error)
            if (st.loading) Text(stringResource(R.string.common_loading), color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (st.locked) {
                Text(stringResource(R.string.visitors_locked_title), color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.SemiBold)
                Text(stringResource(R.string.visitors_locked_body), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            st.stats?.let { s ->
                if (st.truncated) Text(stringResource(R.string.visitors_truncated), color = MaterialTheme.colorScheme.tertiary)
                if (s.total == 0) Text(stringResource(R.string.visitors_empty), color = MaterialTheme.colorScheme.onSurfaceVariant)
                listOf(R.string.visitors_total to s.total, R.string.visitors_today to s.today, R.string.visitors_last7 to s.last7, R.string.visitors_last30 to s.last30)
                    .forEach { (label, n) ->
                        Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text(stringResource(label), color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(n.toString(), color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.Bold)
                        }
                    }
                Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.visitors_sessions), color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(s.uniqueSessions.toString(), color = MaterialTheme.colorScheme.onBackground)
                }
                Distribution(stringResource(R.string.visitors_device), s.device)
                Distribution(stringResource(R.string.visitors_os), s.os)
                Distribution(stringResource(R.string.visitors_browser), s.browser)
                Distribution(stringResource(R.string.visitors_source), s.source)
                Text(stringResource(R.string.visitors_retention), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                st.clearedCount?.let { Text(stringResource(R.string.visitors_cleared, it), color = MaterialTheme.colorScheme.secondary) }
                OutlinedButton(onClick = { vm.clear(account.uid) }) { Text(stringResource(R.string.visitors_clear)) }
            }
        }
    }
}
