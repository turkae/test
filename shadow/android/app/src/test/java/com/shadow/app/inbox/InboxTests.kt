package com.shadow.app.inbox

import com.shadow.app.domain.MessageRepository
import com.shadow.app.domain.Questions
import com.shadow.app.domain.TextWrap
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.HintsLoad
import com.shadow.app.domain.model.InboxMessage
import com.shadow.app.domain.model.Reply
import com.shadow.app.domain.model.ReportReason
import com.shadow.app.domain.usecase.ReplyUseCase
import com.shadow.app.domain.usecase.ReportUseCase
import com.shadow.app.presentation.inbox.InboxViewModel
import com.shadow.app.presentation.profile.ActionDone
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** Gerçek Firebase KULLANMAYAN sahte depo: yalnızca istemci mantığını sınar (kurallar web tarafındaki emülatör testlerinde sınanır). */
class FakeMessageRepository : MessageRepository {
    val box = MutableStateFlow<List<InboxMessage>>(emptyList())
    val calls = mutableListOf<String>()
    var failWith: AccountException? = null
    var inboxError: Throwable? = null
    val hintsFlow = MutableStateFlow<HintsLoad>(HintsLoad.Data(emptyMap()))
    var hintsCollections = 0
    private fun hit(n: String) { calls += n; failWith?.let { throw it } }
    override fun inbox(uid: String): Flow<List<InboxMessage>> = inboxError?.let { e -> flow { throw e } } ?: box
    override fun hints(uid: String): Flow<HintsLoad> = flow { hintsCollections++; emitAll(hintsFlow) }
    override suspend fun markRead(id: String) = hit("read:$id")
    override suspend fun setFavorite(id: String, value: Boolean) = hit("fav:$id:$value")
    override suspend fun setArchived(id: String, value: Boolean) = hit("arc:$id:$value")
    override suspend fun reply(id: String, text: String) = hit("reply:$id:$text")
    override suspend fun delete(id: String) = hit("del:$id")
    override suspend fun block(ownerUid: String, id: String) = hit("block:$ownerUid:$id")
    override suspend fun unblock(ownerUid: String, id: String) = hit("unblock:$ownerUid:$id")
    override suspend fun report(reporterUid: String, id: String, reason: ReportReason, note: String) = hit("report:$reporterUid:$id:${reason.wire}:$note")
}

fun msg(id: String, read: Boolean = true) = InboxMessage(
    id = id, body = "gövde $id", questionId = null, createdAtMillis = 1L, favorite = false, archived = false, read = read,
    reply = null, modStatus = "ok", senderBlocked = false,
)

@OptIn(ExperimentalCoroutinesApi::class)
class InboxViewModelTest {
    @Before fun setUp() { Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun tearDown() { Dispatchers.resetMain() }
    private fun vm(repo: FakeMessageRepository) = InboxViewModel(repo, ReplyUseCase(repo), ReportUseCase(repo))

    @Test fun `gelen kutusu gercek zamanli akar`() {
        val repo = FakeMessageRepository(); val vm = vm(repo)
        vm.start("u1")
        assertTrue(vm.state.value.loaded); assertTrue(vm.state.value.messages.isEmpty())
        repo.box.value = listOf(msg("a"), msg("b"))
        assertEquals(listOf("a", "b"), vm.state.value.messages.map { it.id })
        repo.box.value = listOf(msg("z")) + repo.box.value                       // yeni mesaj anında listeye düşer
        assertEquals(3, vm.state.value.messages.size)
    }

    @Test fun `akis hatasi kullaniciya hata kodu olarak yansir`() {
        val repo = FakeMessageRepository().apply { inboxError = AccountException(AccountErrorCode.PERMISSION) }
        val vm = vm(repo); vm.start("u1")
        assertEquals(AccountErrorCode.PERMISSION, vm.state.value.error); assertTrue(vm.state.value.loaded)
    }

    @Test fun `okundu isareti her mesaj icin yalnizca bir kez denenir ve hata sessizdir`() {
        val repo = FakeMessageRepository().apply { failWith = AccountException(AccountErrorCode.PERMISSION) }
        val vm = vm(repo)
        vm.markRead("a"); vm.markRead("a"); vm.markRead("b")
        assertEquals(listOf("read:a", "read:b"), repo.calls)
        assertNull(vm.action.value.error)
    }

    @Test fun `yanit dogrulanir bos ve cok uzun yanit depoya gitmez`() {
        val repo = FakeMessageRepository(); val vm = vm(repo)
        vm.reply("a", "   "); assertEquals(AccountErrorCode.INVALID_REPLY, vm.action.value.error)
        vm.reply("a", "x".repeat(501)); assertEquals(AccountErrorCode.INVALID_REPLY, vm.action.value.error)
        assertTrue(repo.calls.isEmpty())
        vm.reply("a", "Teşekkürler 💜"); assertEquals(ActionDone.SAVED, vm.action.value.done); assertEquals(listOf("reply:a:Teşekkürler 💜"), repo.calls)
    }

    @Test fun `favori arsiv engelle engeli kaldir dogru cagrilir`() {
        val repo = FakeMessageRepository(); val vm = vm(repo)
        vm.favorite("a", true); vm.archive("a", true); vm.block("u1", "a"); vm.unblock("u1", "a")
        assertEquals(listOf("fav:a:true", "arc:a:true", "block:u1:a", "unblock:u1:a"), repo.calls)
    }

    @Test fun `rapor notu 300 karakteri asarsa reddedilir, gecerli rapor delil icin depoya gider`() {
        val repo = FakeMessageRepository(); val vm = vm(repo)
        vm.report("u1", "a", ReportReason.SPAM, "x".repeat(301)); assertEquals(AccountErrorCode.INVALID_REPORT, vm.action.value.error)
        assertTrue(repo.calls.isEmpty())
        vm.report("u1", "a", ReportReason.HARASSMENT, "tekrarlıyor")
        assertEquals(ActionDone.REPORTED, vm.action.value.done); assertEquals(listOf("report:u1:a:harassment:tekrarlıyor"), repo.calls)
    }

    @Test fun `ikinci rapor reddedilince anlasilir hata kodu`() {
        val repo = FakeMessageRepository().apply { failWith = AccountException(AccountErrorCode.ALREADY_REPORTED) }
        val vm = vm(repo); vm.report("u1", "a", ReportReason.OTHER, "")
        assertEquals(AccountErrorCode.ALREADY_REPORTED, vm.action.value.error)
    }

    @Test fun `silme tamamlaninca DELETED sonucu verilir`() {
        val repo = FakeMessageRepository(); val vm = vm(repo)
        vm.delete("a"); assertEquals(ActionDone.DELETED, vm.action.value.done); assertEquals(listOf("del:a"), repo.calls)
        repo.failWith = AccountException(AccountErrorCode.NETWORK); vm.delete("b")
        assertEquals(AccountErrorCode.NETWORK, vm.action.value.error); assertFalse(vm.action.value.busy)
    }
}

class PrivacyBoundaryTest {
    /** Gönderen oturum kimliği arayüz modeline ASLA girmemeli: alan adlarında "session" geçmemeli. */
    @Test fun `InboxMessage gonderen oturum kimligi alani icermez`() {
        val names = InboxMessage::class.java.declaredFields.map { it.name.lowercase() }
        assertTrue(names.toString(), names.none { "session" in it || it == "senderuid" || it == "sender" })
        assertTrue("senderblocked" in names)                           // yalnızca "engelli mi" bilgisi
    }
    @Test fun `Reply ve InboxMessage metin disinda kimlik tasimaz`() {
        val m = InboxMessage("1", "b", null, null, false, false, false, Reply("r", null), "ok", false)
        assertFalse(m.toString().contains("session", ignoreCase = true))
    }
}

class QuestionsTest {
    @Test fun `kimlikler webdeki ile ayni ve metinler dolu`() {
        assertEquals((1..20).map { "q" + it.toString().padStart(2, '0') }, Questions.ALL.map { it.id })
        assertTrue(Questions.ALL.all { it.tr.length > 5 && it.en.length > 5 })
    }
    @Test fun `bilinmeyen kimlik sessizce null`() {
        assertEquals("Beni üç kelimeyle anlat.", Questions.text("q04", english = false))
        assertEquals("Describe me in three words.", Questions.text("q04", english = true))
        assertNull(Questions.text("yok", false)); assertNull(Questions.text(null, true))
    }
}

class TextWrapTest {
    private val m: (String) -> Float = { it.codePointCount(0, it.length) * 10f }
    @Test fun `kelime sinirindan boler satir sonunu korur`() {
        assertEquals(listOf("aaa bbb", "ccc"), TextWrap.wrapLines(m, "aaa bbb ccc", 70f))
        assertEquals(listOf("ab", "", "cd"), TextWrap.wrapLines(m, "ab\n\ncd", 100f))
    }
    @Test fun `sigmayan kelimeyi karakterden boler ve emoji ortadan kesilmez`() {
        assertEquals(listOf("abcd", "efgh", "ij"), TextWrap.wrapLines(m, "abcdefghij", 40f))
        val lines = TextWrap.wrapLines(m, "😀😀😀😀😀😀", 30f)
        assertEquals(listOf("😀😀😀", "😀😀😀"), lines)
    }
    @Test fun `satir siniri ile keser`() {
        assertEquals(listOf("a", "b"), TextWrap.clampLines(listOf("a", "b"), 5))
        val c = TextWrap.clampLines(listOf("bir", "iki", "üç"), 2)
        assertEquals(2, c.size); assertTrue(c[1].endsWith("…"))
    }
}

