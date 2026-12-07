package com.shadow.app.presentation.games

import android.content.Intent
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.shadow.app.BuildConfig
import com.shadow.app.R
import com.shadow.app.domain.games.GameAnswer
import com.shadow.app.domain.games.GameCatalog
import com.shadow.app.domain.games.GameSession
import com.shadow.app.domain.games.ShowcaseItem
import com.shadow.app.domain.games.ShowcaseKind
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.presentation.components.ErrorText
import com.shadow.app.presentation.components.PrimaryButton
import com.shadow.app.presentation.components.ShadowField
import com.shadow.app.share.StoryCardRenderer
import com.shadow.app.domain.links.SharedLink
import com.shadow.app.presentation.links.openInBrowser
import com.shadow.app.presentation.links.shareText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale

fun gameLink(id: String): String = BuildConfig.PUBLIC_BASE_URL.trimEnd('/') + "/g/" + id
private fun turkish() = Locale.getDefault().language == "tr"

private fun choiceLabel(c: String?): Int? = when (c) {
    "truth" -> R.string.games_choice_truth; "dare" -> R.string.games_choice_dare
    "red" -> R.string.games_choice_red; "green" -> R.string.games_choice_green; else -> null
}

@Composable
private fun Page(onBack: () -> Unit, content: @Composable () -> Unit) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            TextButton(onClick = onBack) { Text("← " + stringResource(R.string.nav_profile)) }
            content()
        }
    }
}

@Composable
fun GamesScreen(account: Account, onBack: () -> Unit, onPremium: () -> Unit, onOpenSession: (String) -> Unit, vm: GamesViewModel = hiltViewModel()) {
    val st by vm.state.collectAsStateWithLifecycle()
    var selected by remember { mutableStateOf<ShowcaseItem?>(null) }
    LaunchedEffect(account.uid) { vm.start(account.uid) }
    val items = showcaseFor(st, account.premium)
    val tr = turkish()
    Page(onBack = { if (selected != null) { selected = null; vm.consumeCreated() } else onBack() }) {
        val sel = selected
        val created = st.created
        if (created != null) {
            Created(created, sel?.title?.of(tr).orEmpty(), onOpen = { vm.consumeCreated(); selected = null; onOpenSession(created.id) })
        } else if (sel != null) {
            Starter(account, sel, st, vm)
        } else {
            Text(stringResource(R.string.games_title), color = MaterialTheme.colorScheme.onBackground, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(stringResource(R.string.games_intro), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(stringResource(R.string.games_guest_web_only), color = MaterialTheme.colorScheme.tertiary, fontSize = 12.sp)
            if (st.loading) Text(stringResource(R.string.common_loading), color = MaterialTheme.colorScheme.onSurfaceVariant)
            ErrorText(st.error)
            if (st.error != null) OutlinedButton(onClick = { vm.start(account.uid) }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.common_retry)) }
            items.forEach { item ->
                OutlinedButton(
                    onClick = { if (item.locked) onPremium() else { selected = item; if (item.kind == ShowcaseKind.PACK) vm.loadPack(item.id) } },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.fillMaxWidth()) {
                        Text(item.title.of(tr) + if (item.locked) "  🔒 " + stringResource(R.string.games_locked_badge) else "", fontWeight = FontWeight.SemiBold)
                        Text(item.desc.of(tr), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            Text(stringResource(R.string.games_my_sessions), color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.SemiBold)
            if (st.sessions.isEmpty()) Text(stringResource(R.string.games_none), color = MaterialTheme.colorScheme.onSurfaceVariant)
            st.sessions.forEach { s ->
                val name = items.firstOrNull { it.id == s.gameId }?.title?.of(tr) ?: s.gameId
                OutlinedButton(onClick = { onOpenSession(s.id) }, modifier = Modifier.fillMaxWidth()) {
                    Text(name + " · " + stringResource(if (s.open) R.string.games_open else R.string.games_closed))
                }
            }
        }
    }
}

@Composable
private fun Starter(account: Account, item: ShowcaseItem, st: GamesUiState, vm: GamesViewModel) {
    val tr = turkish()
    var prompt by remember(item.id) { mutableStateOf("") }
    val builtin = GameCatalog.gameById(item.id)
    val pool: List<String> = builtin?.prompts?.map { if (tr) it.tr else it.en } ?: st.packQuestions.orEmpty().map { GameCatalog.splitQuestion(it, tr) }
    Text(item.title.of(tr), color = MaterialTheme.colorScheme.onBackground, fontSize = 20.sp, fontWeight = FontWeight.Bold)
    Text(item.desc.of(tr), color = MaterialTheme.colorScheme.onSurfaceVariant)
    if (st.packLocked) Text(stringResource(R.string.games_pack_locked), color = MaterialTheme.colorScheme.tertiary)
    if (st.packLoading) Text(stringResource(R.string.games_pack_loading), color = MaterialTheme.colorScheme.onSurfaceVariant)
    OutlinedButton(onClick = { if (pool.isNotEmpty()) prompt = pool.random() }, enabled = pool.isNotEmpty(), modifier = Modifier.fillMaxWidth()) {
        Text(stringResource(R.string.games_dice))
    }
    ShadowField(stringResource(R.string.games_custom_prompt), prompt, { prompt = it.take(200) }, singleLine = false, supporting = "${prompt.length}/200")
    ErrorText(st.error)
    PrimaryButton(stringResource(R.string.games_start), { vm.create(account.uid, item.id, prompt) }, enabled = !st.busy)
}

@Composable
private fun Created(s: GameSession, title: String, onOpen: () -> Unit) {
    val context = LocalContext.current
    val link = gameLink(s.id)
    Text(title, color = MaterialTheme.colorScheme.onBackground, fontSize = 20.sp, fontWeight = FontWeight.Bold)
    Text(stringResource(R.string.games_link), color = MaterialTheme.colorScheme.onSurfaceVariant)
    Text(link, color = MaterialTheme.colorScheme.secondary)
    PrimaryButton(stringResource(R.string.games_share), { shareText(context, link) })
    OutlinedButton(onClick = { openInBrowser(context, SharedLink.Game(s.id)) }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.games_preview_web)) }
    OutlinedButton(onClick = onOpen, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.games_open_session)) }
}

@Composable
fun GameSessionScreen(account: Account, sessionId: String, onBack: () -> Unit, gamesVm: GamesViewModel = hiltViewModel(), vm: GameDetailViewModel = hiltViewModel()) {
    val g by gamesVm.state.collectAsStateWithLifecycle()
    val st by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var confirm by remember { mutableStateOf(false) }
    var cardError by remember { mutableStateOf<AccountErrorCode?>(null) }
    LaunchedEffect(sessionId) { gamesVm.start(account.uid); vm.observe(sessionId) }
    LaunchedEffect(st.done) { if (st.done) onBack() }
    val tr = turkish()
    val session = g.sessions.firstOrNull { it.id == sessionId }
    val title = session?.let { s -> showcaseFor(g, account.premium).firstOrNull { it.id == s.gameId }?.title?.of(tr) ?: s.gameId }.orEmpty()
    Page(onBack = onBack) {
        Text(title, color = MaterialTheme.colorScheme.onBackground, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        if (session == null) {
            Text(stringResource(if (g.sessionsLoaded) R.string.games_not_found else R.string.common_loading), color = MaterialTheme.colorScheme.onSurfaceVariant)
            ErrorText(g.error)
        } else {
            session.prompt?.let { Text(it, color = MaterialTheme.colorScheme.onBackground) }
            Text(stringResource(if (session.open) R.string.games_open else R.string.games_closed), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(gameLink(session.id), color = MaterialTheme.colorScheme.secondary)
            if (session.open) {
                PrimaryButton(stringResource(R.string.games_share), { shareText(context, gameLink(session.id)) })
                OutlinedButton(onClick = { openInBrowser(context, SharedLink.Game(session.id)) }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.games_preview_web)) }
                OutlinedButton(onClick = { vm.close(session.id) }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.games_close)) }
            }
            Text(stringResource(R.string.games_answers), color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.SemiBold)
            if (st.answers.isEmpty()) Text(stringResource(R.string.games_no_answers), color = MaterialTheme.colorScheme.onSurfaceVariant)
            st.answers.forEach { a -> AnswerRow(a, session, title, account, onDelete = { vm.deleteAnswer(session.id, a.id) }, onCard = { intent -> context.startActivity(intent) },
                onError = { cardError = it }, scope = scope) }
            ErrorText(cardError ?: st.error)
            if (!confirm) OutlinedButton(onClick = { confirm = true }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.games_delete)) }
            else {
                Text(stringResource(R.string.games_delete_confirm), color = MaterialTheme.colorScheme.error)
                PrimaryButton(stringResource(R.string.games_delete_yes), { vm.deleteSession(session.id) })
                OutlinedButton(onClick = { confirm = false }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.common_cancel)) }
            }
        }
    }
}

@Composable
private fun AnswerRow(
    a: GameAnswer, s: GameSession, title: String, account: Account, onDelete: () -> Unit, onCard: (Intent) -> Unit,
    onError: (AccountErrorCode?) -> Unit, scope: kotlinx.coroutines.CoroutineScope,
) {
    val context = LocalContext.current
    var busy by remember { mutableStateOf(false) }
    val choice = choiceLabel(a.choice)?.let { stringResource(it) }
    Surface(color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(stringResource(R.string.inbox_anonymous), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            if (choice != null) Text(choice, color = MaterialTheme.colorScheme.tertiary, fontWeight = FontWeight.SemiBold)
            Text(a.text, color = MaterialTheme.colorScheme.onSurface)
            OutlinedButton(onClick = {
                busy = true; onError(null)
                scope.launch {
                    try {
                        val intent = withContext(Dispatchers.Default) {
                            val bmp = StoryCardRenderer.render(StoryCardRenderer.Input(
                                question = if (s.prompt.isNullOrBlank()) title else "$title · ${s.prompt}", message = a.text, reply = choice ?: title,
                                footer = context.getString(R.string.inbox_card_footer) + " " + com.shadow.app.presentation.profile.profileLink(account.username),
                                brand = context.getString(R.string.app_name), anonymousLabel = context.getString(R.string.inbox_anonymous),
                                replyLabel = context.getString(R.string.games_card_reply),
                            ))
                            StoryCardRenderer.saveForShare(context, bmp, a.id)
                        }
                        onCard(intent)
                    } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { onError(AccountErrorCode.UNKNOWN) } finally { busy = false }
                }
            }, enabled = !busy, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.inbox_card)) }
            TextButton(onClick = onDelete) { Text(stringResource(R.string.games_delete_answer)) }
        }
    }
}
