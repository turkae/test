package com.shadow.app.presentation.profile

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.style.TextAlign
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.shadow.app.BuildConfig
import com.shadow.app.R
import com.shadow.app.domain.links.SharedLink
import com.shadow.app.presentation.links.openInBrowser
import com.shadow.app.presentation.links.shareText
import androidx.compose.ui.platform.LocalContext
import com.shadow.app.domain.ProfileUpdate
import com.shadow.app.domain.Themes
import com.shadow.app.domain.Validators
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.AccountStatus
import com.shadow.app.domain.model.PrivacySettings
import com.shadow.app.domain.model.UserSettings
import com.shadow.app.presentation.components.AvatarBadge
import com.shadow.app.presentation.components.ErrorText
import com.shadow.app.presentation.components.PrimaryButton
import com.shadow.app.presentation.components.ShadowField

/** Kişisel anonim bağlantı. Taban adres derleme zamanında verilir (boşsa yalnızca yol gösterilir). */
fun profileLink(username: String): String = BuildConfig.PUBLIC_BASE_URL.trimEnd('/') + "/u/" + username

@Composable
private fun Page(content: @Composable () -> Unit) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) { content() }
    }
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    Text(title, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
    content()
}

@Composable
private fun statusText(s: AccountStatus): String? = when (s) {
    AccountStatus.FROZEN -> stringResource(R.string.status_frozen)
    AccountStatus.SUSPENDED -> stringResource(R.string.status_suspended)
    AccountStatus.BANNED -> stringResource(R.string.status_banned)
    else -> null
}

@Composable
fun ProfileScreen(account: Account, onSettings: () -> Unit, onInbox: () -> Unit, onVisitors: () -> Unit, onPremium: () -> Unit, onGames: () -> Unit, onNotifications: () -> Unit, onOpenLink: () -> Unit, unreadNotifications: Int, onLogout: () -> Unit, vm: AccountActionsViewModel = hiltViewModel()) {
    val st by vm.state.collectAsStateWithLifecycle()
    var editing by remember { mutableStateOf(false) }
    // Ekrandan çıkınca eski sonuç/hata görünmesin.
    DisposableEffect(Unit) { onDispose { vm.clear() } }
    // Kayıt başarılıysa düzenlemeyi kapat (kompozisyon sırasında durum yazılmaz).
    LaunchedEffect(st.done) { if (st.done == ActionDone.SAVED) editing = false }

    Page {
        HomeTabs(onInbox = onInbox)
        QuestionCard(account)
        statusText(account.status)?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        if (!account.emailVerified) {
            Text(stringResource(R.string.verify_banner), color = MaterialTheme.colorScheme.tertiary)
            // Düğmeler iki satırda tam genişlik: dar ekranda metin dikey kırılmasın.
            OutlinedButton(onClick = vm::resendVerification, enabled = !st.busy, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.verify_resend)) }
            OutlinedButton(onClick = vm::checkVerified, enabled = !st.busy, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.verify_check)) }
            when (st.done) {
                ActionDone.VERIFY_SENT -> Text(stringResource(R.string.verify_sent), color = MaterialTheme.colorScheme.tertiary)
                ActionDone.NOT_VERIFIED_YET -> Text(stringResource(R.string.verify_not_yet), color = MaterialTheme.colorScheme.onSurfaceVariant)
                else -> {}
            }
        }
        if (account.bio.isNotBlank()) Text(account.bio, color = MaterialTheme.colorScheme.onBackground)

        ShareSteps(account.username)

        if (!editing) {
            PrimaryButton(stringResource(R.string.inbox_open), onInbox)
            OutlinedButton(onClick = onVisitors, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.visitors_title)) }
            OutlinedButton(onClick = onGames, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.nav_games)) }
            OutlinedButton(onClick = onNotifications, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.notes_title) + if (unreadNotifications > 0) " ($unreadNotifications)" else "")
            }
            OutlinedButton(onClick = onOpenLink, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.link_title)) }
            OutlinedButton(onClick = onPremium, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.premium_title)) }
            OutlinedButton(onClick = { vm.clear(); editing = true }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.profile_edit)) }
            if (st.done == ActionDone.SAVED) Text(stringResource(R.string.common_saved), color = MaterialTheme.colorScheme.tertiary)
            OutlinedButton(onClick = onSettings, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.nav_settings)) }
            TextButton(onClick = onLogout) { Text(stringResource(R.string.nav_logout)) }
        } else {
            EditProfile(account, st, onSave = { u -> vm.saveProfile(account, u) }, onCancel = { vm.clear(); editing = false })
        }
    }
}

@Composable
private fun EditProfile(account: Account, st: ActionState, onSave: (ProfileUpdate) -> Unit, onCancel: () -> Unit) {
    var name by remember { mutableStateOf(account.displayName) }
    var bio by remember { mutableStateOf(account.bio) }
    var avatar by remember { mutableStateOf(account.avatarId) }
    var theme by remember { mutableStateOf(account.themeId) }
    var privacy by remember { mutableStateOf(account.privacy) }
    val tr = LocalConfiguration.current.locales[0].language != "en"

    ShadowField(stringResource(R.string.auth_display_name), name, { name = it.take(Validators.DISPLAY_NAME_MAX) })
    ShadowField(stringResource(R.string.profile_bio), bio, { bio = it.take(Validators.BIO_MAX) }, singleLine = false,
        supporting = "${bio.length}/${Validators.BIO_MAX}")

    Section(stringResource(R.string.profile_avatar)) {
        Validators.AVATAR_IDS.chunked(6).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { id ->
                    val selected = id == avatar
                    Surface(
                        modifier = Modifier.clickable { avatar = id },
                        color = Color.Transparent, shape = androidx.compose.foundation.shape.CircleShape,
                        border = BorderStroke(if (selected) 2.dp else 0.dp, if (selected) MaterialTheme.colorScheme.primary else Color.Transparent),
                    ) { AvatarBadge(id, 44.dp) }
                }
            }
        }
    }

    Section(stringResource(R.string.profile_theme)) {
        Themes.ALL.forEach { t ->
            val locked = t.premium && !account.premium     // Premium olmayan için kilitli (kurallar da reddeder)
            Row(
                modifier = Modifier.fillMaxWidth().clickable(enabled = !locked) { theme = t.id }.padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                androidx.compose.material3.RadioButton(selected = theme == t.id, onClick = { theme = t.id }, enabled = !locked)
                Text(
                    (if (tr) t.labelTr else t.labelEn) + if (t.premium) " · Premium" else "",
                    color = if (locked) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onBackground,
                )
            }
        }
    }

    Section(stringResource(R.string.profile_privacy)) {
        CheckRow(stringResource(R.string.privacy_accepting), privacy.acceptingMessages) { privacy = privacy.copy(acceptingMessages = it) }
        CheckRow(stringResource(R.string.privacy_track), privacy.trackVisits) { privacy = privacy.copy(trackVisits = it) }
        CheckRow(stringResource(R.string.privacy_reactions), privacy.allowReactions) { privacy = privacy.copy(allowReactions = it) }
    }

    ErrorText(st.error)
    PrimaryButton(
        stringResource(if (st.busy) R.string.common_loading else R.string.common_save),
        { onSave(ProfileUpdate(displayName = name, bio = bio, avatarId = avatar, themeId = theme, privacy = privacy)) },
        enabled = !st.busy,
    )
    TextButton(onClick = onCancel) { Text(stringResource(R.string.common_cancel)) }
}

@Composable
private fun CheckRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(checked = checked, onCheckedChange = onChange)
        Text(label, color = MaterialTheme.colorScheme.onBackground)
    }
}

@Composable
fun SettingsScreen(account: Account, onBack: () -> Unit, vm: AccountActionsViewModel = hiltViewModel()) {
    val st by vm.state.collectAsStateWithLifecycle()
    var newName by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmDelete by remember { mutableStateOf(false) }
    DisposableEffect(Unit) { onDispose { vm.clear() } }
    val frozen = account.status == AccountStatus.FROZEN

    Page {
        TextButton(onClick = onBack) { Text("← " + stringResource(R.string.nav_profile)) }
        Text(stringResource(R.string.settings_title), color = MaterialTheme.colorScheme.onBackground, fontSize = 22.sp, fontWeight = FontWeight.Bold)

        Section(stringResource(R.string.settings_username_title)) {
            ShadowField(stringResource(R.string.auth_username), newName, { newName = it }, supporting = stringResource(R.string.settings_username_hint, account.username))
            PrimaryButton(stringResource(R.string.settings_username_change), { vm.renameUsername(account, newName) }, enabled = !st.busy)
        }

        Section(stringResource(R.string.settings_notifications)) {
            val s = account.settings
            SwitchRow(stringResource(R.string.notify_messages), s.notifyMessages) { vm.saveSettings(account, s.copy(notifyMessages = it)) }
            SwitchRow(stringResource(R.string.notify_games), s.notifyGames) { vm.saveSettings(account, s.copy(notifyGames = it)) }
            SwitchRow(stringResource(R.string.notify_system), s.notifySystem) { vm.saveSettings(account, s.copy(notifySystem = it)) }
        }

        Section(stringResource(R.string.settings_visits_title)) {
            SwitchRow(stringResource(R.string.settings_show_visitor), account.settings.showAsVisitor) { vm.saveSettings(account, account.settings.copy(showAsVisitor = it)) }
            Text(stringResource(R.string.settings_show_visitor_hint), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
        }

        Section(stringResource(R.string.settings_freeze_title)) {
            Text(stringResource(R.string.settings_freeze_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (account.status == AccountStatus.ACTIVE) {
                OutlinedButton(onClick = { vm.freeze(account) }, enabled = !st.busy, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.settings_freeze)) }
            } else if (frozen) {
                OutlinedButton(onClick = { vm.unfreeze(account) }, enabled = !st.busy, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.settings_unfreeze)) }
            }
        }

        Section(stringResource(R.string.settings_delete_title)) {
            Text(stringResource(R.string.settings_delete_warn), color = MaterialTheme.colorScheme.error)
            if (!confirmDelete) {
                OutlinedButton(onClick = { confirmDelete = true }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.settings_delete_start)) }
            } else {
                ShadowField(stringResource(R.string.settings_delete_password), password, { password = it }, password = true)
                PrimaryButton(stringResource(R.string.settings_delete_confirm), { vm.delete(account, password) }, enabled = !st.busy && password.isNotEmpty())
            }
        }

        ErrorText(st.error)
        if (st.done == ActionDone.SAVED) Text(stringResource(R.string.common_saved), color = MaterialTheme.colorScheme.tertiary)
    }
}

@Composable
private fun SwitchRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, color = MaterialTheme.colorScheme.onBackground)
        Switch(checked = checked, onCheckedChange = onChange)
    }
}


/** OYNA | GELEN KUTUSU: üstte iki sekme. OYNA bu ekrandır. */
@Composable
private fun HomeTabs(onInbox: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(50)).background(Color(0x14FFFFFF)).padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Box(
            modifier = Modifier.weight(1f).clip(RoundedCornerShape(50)).background(Brush.horizontalGradient(listOf(Color(0xFFB24BFF), Color(0xFF6D28FF)))).padding(vertical = 12.dp),
            contentAlignment = Alignment.Center,
        ) { Text(stringResource(R.string.home_tab_play), color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp) }
        Box(
            modifier = Modifier.weight(1f).clip(RoundedCornerShape(50)).clickable(onClick = onInbox).padding(vertical = 12.dp),
            contentAlignment = Alignment.Center,
        ) { Text(stringResource(R.string.home_tab_inbox), color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp) }
    }
}

/** NGL tarzı soru kartı: tema renginde gradyan, avatar, @kullanıcıadı ve soru metni. */
@Composable
private fun QuestionCard(account: Account) {
    val accent = Color(Themes.ALL.firstOrNull { it.id == account.themeId }?.accent ?: 0xFFB24BFF)
    val prompt = account.prompt.ifBlank { stringResource(R.string.home_default_prompt) }
    Box(
        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp))
            .background(Brush.verticalGradient(listOf(accent.copy(alpha = 0.75f), Color(0xFF0C0618)))).padding(20.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            AvatarBadge(account.avatarId, 84.dp)
            Text("@" + account.username, color = Color.White.copy(alpha = 0.85f), fontWeight = FontWeight.Bold)
            Text(prompt, color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
        }
    }
}

/** 1. Adım: bağlantıyı panoya kopyala. 2. Adım: sistem paylaşım menüsü + tarayıcıda önizleme. */
@Composable
private fun ShareSteps(username: String) {
    val context = LocalContext.current
    val link = profileLink(username)
    var copied by remember { mutableStateOf(false) }
    Section(stringResource(R.string.home_step1)) {
        SelectionContainer { Text(link, color = MaterialTheme.colorScheme.onBackground) }
        OutlinedButton(
            onClick = {
                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("SHADOW", link)); copied = true
            },
            modifier = Modifier.fillMaxWidth(),
        ) { Text(stringResource(if (copied) R.string.home_copied else R.string.home_copy)) }
    }
    Section(stringResource(R.string.home_step2)) {
        PrimaryButton(stringResource(R.string.home_share), { shareText(context, context.getString(R.string.home_share_text) + " " + link) })
        OutlinedButton(onClick = { openInBrowser(context, SharedLink.Profile(username)) }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.profile_preview_web)) }
    }
}
