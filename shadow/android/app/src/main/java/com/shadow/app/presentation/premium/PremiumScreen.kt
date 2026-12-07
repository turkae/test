package com.shadow.app.presentation.premium

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.shadow.app.R
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.PremiumFeature
import com.shadow.app.domain.model.PremiumSource

private fun title(f: PremiumFeature) = when (f) {
    PremiumFeature.VISITORS -> R.string.premium_feature_visitors_title
    PremiumFeature.SENDER_HINTS -> R.string.premium_feature_hints_title
    PremiumFeature.THEMES -> R.string.premium_feature_themes_title
    PremiumFeature.INBOX_FILTERS -> R.string.premium_feature_filters_title
    PremiumFeature.PREMIUM_GAMES -> R.string.premium_feature_games_title
    PremiumFeature.PREMIUM_PACKS -> R.string.premium_feature_packs_title
}
private fun desc(f: PremiumFeature) = when (f) {
    PremiumFeature.VISITORS -> R.string.premium_feature_visitors_desc
    PremiumFeature.SENDER_HINTS -> R.string.premium_feature_hints_desc
    PremiumFeature.THEMES -> R.string.premium_feature_themes_desc
    PremiumFeature.INBOX_FILTERS -> R.string.premium_feature_filters_desc
    PremiumFeature.PREMIUM_GAMES -> R.string.premium_feature_games_desc
    PremiumFeature.PREMIUM_PACKS -> R.string.premium_feature_packs_desc
}

/** "Premium Özellikler": durum + özellik listesi. ÖDEME YOK; Premium yalnızca yönetici/geliştirme modu ile açılır. */
@Composable
fun PremiumScreen(account: Account, onBack: () -> Unit) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            TextButton(onClick = onBack) { Text("← " + stringResource(R.string.nav_profile)) }
            Text(stringResource(R.string.premium_title), color = MaterialTheme.colorScheme.onBackground, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(stringResource(if (account.premium) R.string.premium_yes else R.string.premium_no), color = MaterialTheme.colorScheme.secondary, fontWeight = FontWeight.SemiBold)
            when (account.premiumSource) {
                PremiumSource.DEV_MODE -> Text(stringResource(R.string.premium_dev_mode), color = MaterialTheme.colorScheme.tertiary)
                PremiumSource.ENTITLEMENT -> Text(stringResource(R.string.premium_by_admin), color = MaterialTheme.colorScheme.onSurfaceVariant)
                PremiumSource.NONE -> Text(stringResource(R.string.premium_how_to), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            PremiumFeature.entries.forEach { f ->
                Text(stringResource(title(f)) + " · " + stringResource(if (account.premium) R.string.premium_open else R.string.premium_locked), color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.SemiBold)
                Text(stringResource(desc(f)), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text(stringResource(R.string.premium_no_payment), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
        }
    }
}
