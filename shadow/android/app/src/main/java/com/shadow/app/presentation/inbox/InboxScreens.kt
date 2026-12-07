package com.shadow.app.presentation.inbox

import android.content.Intent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.horizontalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.shadow.app.R
import com.shadow.app.domain.Questions
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountStatus
import com.shadow.app.domain.model.InboxMessage
import com.shadow.app.domain.model.ReportReason
import com.shadow.app.domain.model.DayPart
import com.shadow.app.domain.model.StatusFilter
import com.shadow.app.domain.model.applyInboxFilters
import com.shadow.app.domain.model.dayPartOf
import com.shadow.app.presentation.components.ErrorText
import com.shadow.app.presentation.components.categoryLabel
import com.shadow.app.presentation.components.PrimaryButton
import com.shadow.app.presentation.components.ShadowField
import com.shadow.app.presentation.profile.ActionDone
import com.shadow.app.presentation.profile.profileLink
import com.shadow.app.share.StoryCardRenderer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.DateFormat
import java.util.Date

private fun fmt(ms: Long?): String = if (ms == null) "–" else DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date(ms))

@Composable
private fun Page(content: @Composable () -> Unit) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(modifier = Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { content() }
    }
}

@Composable
fun InboxScreen(account: Account, vm: InboxViewModel, onOpen: (String) -> Unit, onBack: () -> Unit, onPremium: () -> Unit) {
    val st by vm.state.collectAsStateWithLifecycle()
    var tab by remember { mutableStateOf(0) }
    var fStatus by remember { mutableStateOf(StatusFilter.ALL) }
    var fDevice by remember { mutableStateOf<String?>(null) }
    var fSource by remember { mutableStateOf<String?>(null) }
    val shown = applyInboxFilters(st.messages.filter { m -> when (tab) { 0 -> !m.archived; 1 -> m.favorite; else -> m.archived } }, st.hints, fStatus, fDevice, fSource)
    val unread = st.messages.count { !it.read && !it.archived }
    val titles = listOf(R.string.inbox_tab_inbox, R.string.inbox_tab_favorites, R.string.inbox_tab_archive)

    Page {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
            TextButton(onClick = onBack) { Text("← " + stringResource(R.string.nav_profile)) }
            if (unread > 0) Text(stringResource(R.string.inbox_unread_count, unread), color = MaterialTheme.colorScheme.secondary)
        }
        Text(stringResource(R.string.inbox_title) + if (account.premium) " · Premium" else "", color = MaterialTheme.colorScheme.onBackground, fontSize = 22.sp, fontWeight = FontWeight.Bold)
        if (account.status == AccountStatus.FROZEN) Text(stringResource(R.string.inbox_readonly), color = MaterialTheme.colorScheme.tertiary)
        // Doğrulanmamış hesap da mesaj alır; yalnızca hatırlatma gösterilir (engelleyici DEĞİL).
        if (!account.emailVerified) Text(stringResource(R.string.verify_banner), color = MaterialTheme.colorScheme.tertiary)
        TabRow(selectedTabIndex = tab) {
            titles.forEachIndexed { i, r -> Tab(selected = tab == i, onClick = { tab = i }, text = { Text(stringResource(r)) }) }
        }
        // Filtreler: durum herkese açık; cihaz/kaynak Premium (ipuçlarına dayanır). Kilitliyse bilgi + Premium ekranı.
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
            listOf(StatusFilter.ALL to R.string.inbox_filter_all, StatusFilter.UNREAD to R.string.inbox_filter_unread, StatusFilter.REPLIED to R.string.inbox_filter_replied).forEach { (f, label) ->
                FilterChip(selected = fStatus == f, onClick = { fStatus = f }, label = { Text(stringResource(label)) })
            }
        }
        if (st.hintsLocked) {
            Text(stringResource(R.string.inbox_filter_locked), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            TextButton(onClick = onPremium) { Text(stringResource(R.string.premium_see_all)) }
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())) {
                listOf("mobile", "desktop", "tablet").forEach { k -> FilterChip(selected = fDevice == k, onClick = { fDevice = if (fDevice == k) null else k }, label = { Text(categoryLabel(k)) }) }
                listOf("instagram", "snapchat", "whatsapp", "twitter", "tiktok", "telegram", "direct").forEach { k -> FilterChip(selected = fSource == k, onClick = { fSource = if (fSource == k) null else k }, label = { Text(categoryLabel(k)) }) }
            }
        }
        ErrorText(st.error)
        if (st.loaded && st.error == null && shown.isEmpty()) {
            Text(stringResource(R.string.inbox_empty), color = MaterialTheme.colorScheme.onSurfaceVariant)
            SelectionContainer { Text(profileLink(account.username), color = MaterialTheme.colorScheme.onBackground) }
        }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(shown, key = { it.id }) { m -> MessageRow(m) { onOpen(m.id) } }
        }
    }
}

@Composable
private fun MessageRow(m: InboxMessage, onClick: () -> Unit) {
    Card(modifier = Modifier.fillMaxWidth().clickable(onClick = onClick), border = BorderStroke(if (m.read) 1.dp else 2.dp, if (m.read) MaterialTheme.colorScheme.outline else MaterialTheme.colorScheme.primary)) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            // NGL tarzı zarf: okunmamış = kapalı zarf, okunmuş = kalpli zarf.
            Text(if (m.read) "\uD83D\uDC8C" else "\u2709\uFE0F", fontSize = 28.sp)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (!m.read) Text(stringResource(R.string.inbox_new_message), color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                Text(if (m.removed) stringResource(R.string.inbox_removed) else m.body, color = MaterialTheme.colorScheme.onSurface, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    fontWeight = if (m.read) FontWeight.Normal else FontWeight.Bold)
                val flags = (if (m.favorite) "★ " else "") + (if (m.reply != null) "↩ " else "") + (if (m.senderBlocked) "⛔ " + stringResource(R.string.inbox_blocked) + " · " else "")
                Text(flags + fmt(m.createdAtMillis), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun MessageDetailScreen(account: Account, messageId: String, vm: InboxViewModel, onBack: () -> Unit, onPremium: () -> Unit) {
    val st by vm.state.collectAsStateWithLifecycle()
    val action by vm.action.collectAsStateWithLifecycle()
    val m = st.messages.firstOrNull { it.id == messageId }
    val active = account.status == AccountStatus.ACTIVE
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val english = LocalConfiguration.current.locales[0].language == "en"
    var reply by remember(messageId) { mutableStateOf("") }
    var replyInit by remember(messageId) { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var reporting by remember { mutableStateOf(false) }
    var reason by remember { mutableStateOf(ReportReason.HARASSMENT) }
    var reportNote by remember { mutableStateOf("") }
    var cardError by remember { mutableStateOf<AccountErrorCode?>(null) }
    var cardBusy by remember { mutableStateOf(false) }

    DisposableEffect(Unit) { onDispose { vm.clearAction() } }
    LaunchedEffect(m?.id, m?.read, active) { if (m != null && !m.read && active) vm.markRead(m.id) }
    LaunchedEffect(m?.reply?.text) { if (!replyInit && m != null) { reply = m.reply?.text.orEmpty(); replyInit = true } }
    LaunchedEffect(action.done) {
        if (action.done == ActionDone.DELETED) { vm.clearAction(); onBack() }
        if (action.done == ActionDone.REPORTED) reporting = false
    }

    Page {
        TextButton(onClick = onBack) { Text("← " + stringResource(R.string.inbox_title)) }
        if (m == null) { Text(stringResource(R.string.err_message_not_found), color = MaterialTheme.colorScheme.onSurfaceVariant); return@Page }
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(stringResource(R.string.inbox_anonymous) + " · " + stringResource(R.string.inbox_received, fmt(m.createdAtMillis)), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            val question = Questions.text(m.questionId, english)
            if (question != null) Text(stringResource(R.string.inbox_question) + ": " + question, color = MaterialTheme.colorScheme.tertiary)
            Surface(color = MaterialTheme.colorScheme.surfaceVariant, shape = MaterialTheme.shapes.medium) {
                Text(if (m.removed) stringResource(R.string.inbox_removed) else m.body, color = MaterialTheme.colorScheme.onSurface, fontSize = 18.sp, modifier = Modifier.padding(14.dp).fillMaxWidth())
            }
            // Gönderen ipuçları (Premium): kaba, doğrulanmamış kategoriler; kimlik/isim/konum YOK.
            Text(stringResource(R.string.hints_title), color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.SemiBold)
            val hint = st.hints[m.id]
            if (st.hintsLocked) {
                Text(stringResource(R.string.hints_locked), color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedButton(onClick = onPremium) { Text(stringResource(R.string.premium_see_all)) }
            } else if (hint == null) {
                Text(stringResource(R.string.hints_none), color = MaterialTheme.colorScheme.onSurfaceVariant)
            } else {
                listOf(R.string.hints_device to hint.deviceCat, R.string.hints_os to hint.osCat, R.string.hints_browser to hint.browserCat,
                    R.string.hints_screen to hint.screenCat, R.string.hints_source to hint.source).forEach { (label, value) ->
                    Text(stringResource(label) + ": " + categoryLabel(value), color = MaterialTheme.colorScheme.onSurface)
                }
                hint.sentAtMillis?.let { ms ->
                    val cal = java.util.Calendar.getInstance().apply { timeInMillis = ms }
                    val part = when (dayPartOf(cal.get(java.util.Calendar.HOUR_OF_DAY))) {
                        DayPart.NIGHT -> R.string.hints_part_night; DayPart.MORNING -> R.string.hints_part_morning
                        DayPart.AFTERNOON -> R.string.hints_part_afternoon; DayPart.EVENING -> R.string.hints_part_evening
                    }
                    Text(stringResource(R.string.hints_time) + ": " + stringResource(part) + " (" + fmt(ms) + ")", color = MaterialTheme.colorScheme.onSurface)
                }
                Text(stringResource(R.string.hints_untrusted), color = MaterialTheme.colorScheme.tertiary, fontSize = 12.sp)
            }
            if (!m.removed) {
                ShadowField(stringResource(R.string.inbox_reply_label), reply, { reply = it.take(500) }, singleLine = false, supporting = "${reply.codePointCount(0, reply.length)}/500")
                PrimaryButton(
                    stringResource(if (m.reply != null) R.string.inbox_reply_edit else R.string.inbox_reply_send), { vm.reply(m.id, reply) },
                    enabled = active && !action.busy && reply.isNotBlank() && reply != m.reply?.text,
                )
                OutlinedButton(
                    onClick = {
                        val r = m.reply ?: return@OutlinedButton
                        cardBusy = true; cardError = null
                        scope.launch {
                            try {
                                val intent: Intent = withContext(Dispatchers.Default) {
                                    val bmp = StoryCardRenderer.render(StoryCardRenderer.Input(
                                        question = question, message = m.body, reply = r.text,
                                        footer = context.getString(R.string.inbox_card_footer) + " " + profileLink(account.username),
                                        brand = context.getString(R.string.app_name), anonymousLabel = context.getString(R.string.inbox_anonymous),
                                        replyLabel = context.getString(R.string.inbox_reply_label),
                                    ))
                                    StoryCardRenderer.saveForShare(context, bmp, m.id)
                                }
                                context.startActivity(intent)
                            } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { cardError = AccountErrorCode.UNKNOWN } finally { cardBusy = false }
                        }
                    },
                    enabled = m.reply != null && !cardBusy, modifier = Modifier.fillMaxWidth(),
                ) { Text(stringResource(R.string.inbox_card)) }
                if (m.reply == null) Text(stringResource(R.string.inbox_card_need_reply), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                ErrorText(cardError)
            }

            OutlinedButton(onClick = { vm.favorite(m.id, !m.favorite) }, enabled = active && !action.busy, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(if (m.favorite) R.string.inbox_unfavorite else R.string.inbox_favorite))
            }
            OutlinedButton(onClick = { vm.archive(m.id, !m.archived) }, enabled = active && !action.busy, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(if (m.archived) R.string.inbox_unarchive else R.string.inbox_archive))
            }
            OutlinedButton(onClick = { if (m.senderBlocked) vm.unblock(account.uid, m.id) else vm.block(account.uid, m.id) }, enabled = active && !action.busy, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(if (m.senderBlocked) R.string.inbox_unblock else R.string.inbox_block))
            }
            Text(stringResource(R.string.inbox_block_note), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            OutlinedButton(onClick = { reporting = !reporting }, enabled = active && !action.busy, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.inbox_report)) }
            if (reporting) {
                ReportReason.entries.forEach { r ->
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { reason = r }) {
                        RadioButton(selected = reason == r, onClick = { reason = r })
                        Text(stringResource(reasonLabel(r)), color = MaterialTheme.colorScheme.onBackground)
                    }
                }
                ShadowField(stringResource(R.string.inbox_report_note), reportNote, { reportNote = it.take(300) }, singleLine = false)
                PrimaryButton(stringResource(R.string.inbox_report_send), { vm.report(account.uid, m.id, reason, reportNote) }, enabled = !action.busy)
            }
            OutlinedButton(onClick = { confirmDelete = true }, enabled = !action.busy, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.inbox_delete), color = MaterialTheme.colorScheme.error)
            }
            ErrorText(action.error)
            if (action.done == ActionDone.SAVED) Text(stringResource(R.string.common_saved), color = MaterialTheme.colorScheme.tertiary)
            if (action.done == ActionDone.REPORTED) Text(stringResource(R.string.inbox_report_sent), color = MaterialTheme.colorScheme.tertiary)
        }
    }

    if (confirmDelete && m != null) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.inbox_delete)) },
            text = { Text(stringResource(R.string.inbox_delete_confirm)) },
            confirmButton = { TextButton(onClick = { confirmDelete = false; vm.delete(m.id) }) { Text(stringResource(R.string.inbox_delete_yes)) } },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.common_cancel)) } },
        )
    }
}

private fun reasonLabel(r: ReportReason): Int = when (r) {
    ReportReason.SPAM -> R.string.report_spam
    ReportReason.HARASSMENT -> R.string.report_harassment
    ReportReason.HATE -> R.string.report_hate
    ReportReason.THREAT -> R.string.report_threat
    ReportReason.SEXUAL -> R.string.report_sexual
    ReportReason.OTHER -> R.string.report_other
}
