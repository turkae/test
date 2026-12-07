package com.shadow.app.games

import com.shadow.app.domain.GameRepository
import com.shadow.app.domain.games.AnswerKind
import com.shadow.app.domain.games.Bilingual
import com.shadow.app.domain.games.CatalogDoc
import com.shadow.app.domain.games.GameAnswer
import com.shadow.app.domain.games.GameCatalog
import com.shadow.app.domain.games.GameCatalogData
import com.shadow.app.domain.games.GameSession
import com.shadow.app.domain.games.PackLoad
import com.shadow.app.domain.games.ShowcaseKind
import com.shadow.app.domain.games.normalizePrompt
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.presentation.games.GameDetailViewModel
import com.shadow.app.presentation.games.GamesViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class FakeGameRepository : GameRepository {
    var docs: List<CatalogDoc> = emptyList()
    var pack: PackLoad = PackLoad.Locked
    var createFail: AccountException? = null
    val sessionsFlow = MutableStateFlow<List<GameSession>>(emptyList())
    val answersFlow = MutableStateFlow<List<GameAnswer>>(emptyList())
    var created: Triple<String, String, String?>? = null
    val deletedSessions = mutableListOf<String>()
    val deletedAnswers = mutableListOf<String>()
    var closed: String? = null
    override suspend fun catalog() = docs
    override suspend fun packQuestions(slug: String) = pack
    override suspend fun createSession(uid: String, gameId: String, prompt: String?): GameSession {
        createFail?.let { throw it }
        created = Triple(uid, gameId, prompt)
        return GameSession("s1", gameId, prompt, true, 1L)
    }
    override fun sessions(uid: String): Flow<List<GameSession>> = sessionsFlow
    override fun answers(sessionId: String): Flow<List<GameAnswer>> = answersFlow
    override suspend fun closeSession(id: String) { closed = id }
    override suspend fun deleteSession(id: String) { deletedSessions += id }
    override suspend fun deleteAnswer(sessionId: String, answerId: String) { deletedAnswers += answerId }
}

private fun doc(slug: String, premium: Boolean, enabled: Boolean = true, kind: ShowcaseKind = ShowcaseKind.PACK) =
    CatalogDoc(slug, kind, Bilingual("T $slug", "E $slug"), Bilingual("d", "d"), premium, enabled, 20)

class GameCatalogTest {
    @Test fun `bes yerlesik oyun var ve her birinde alti istem bulunur`() {
        assertEquals(listOf("truth_or_dare", "know_me", "confessions", "flags", "first_impression"), GameCatalogData.games.map { it.id })
        GameCatalogData.games.forEach { assertEquals(6, it.prompts.size) }
        assertEquals(AnswerKind.FLAG, GameCatalog.gameById("flags")?.answerKind)
        assertNull(GameCatalog.gameById("vip_deep"))
    }

    @Test fun `ucretsiz kullanicida premium paket ipuclari kilitli ve icerik yok`() {
        val items = GameCatalog.mergeShowcase(emptyList(), premium = false)
        assertEquals(7, items.size)
        assertTrue(items.filter { it.kind == ShowcaseKind.PACK }.all { it.locked })
        assertTrue(items.filter { it.kind == ShowcaseKind.GAME }.none { it.locked })
    }

    @Test fun `premium kullanicida paketler acilir`() {
        assertTrue(GameCatalog.mergeShowcase(emptyList(), premium = true).none { it.locked })
    }

    @Test fun `firestore belgesi yeni premium paket ekler ve devre disiysa kaldirir`() {
        val withDoc = GameCatalog.mergeShowcase(listOf(doc("vip_extra", true)), premium = false)
        assertTrue(withDoc.first { it.id == "vip_extra" }.locked)
        val off = GameCatalog.mergeShowcase(listOf(doc("vip_extra", true, enabled = false)), premium = false)
        assertTrue(off.none { it.id == "vip_extra" })
    }

    @Test fun `yerlesik ucretsiz mod firestore ile kapatilamaz veya kilitlenemez`() {
        val items = GameCatalog.mergeShowcase(listOf(doc("flags", true, enabled = false, kind = ShowcaseKind.GAME), doc("confessions", true, kind = ShowcaseKind.GAME)), premium = false)
        assertFalse(items.first { it.id == "flags" }.locked)
        assertFalse(items.first { it.id == "confessions" }.locked)
    }

    @Test fun `paket sorusu TR EN ayriminda dile gore secilir`() {
        assertEquals("Merhaba", GameCatalog.splitQuestion("Merhaba ‖ Hello", true))
        assertEquals("Hello", GameCatalog.splitQuestion("Merhaba ‖ Hello", false))
        assertEquals("Tek", GameCatalog.splitQuestion("Tek", false))
    }

    @Test fun `istem bos ise null uzun ise hata`() {
        assertNull(normalizePrompt("   ").getOrThrow())
        assertEquals("a", normalizePrompt(" a ").getOrThrow())
        assertTrue(normalizePrompt("x".repeat(201)).isFailure)
    }
}

class GamesViewModelTest {
    @Before fun setUp() { Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun tearDown() { Dispatchers.resetMain() }

    @Test fun `oturum olusturma sahibin kimligi ve istemle yapilir`() {
        val repo = FakeGameRepository(); val vm = GamesViewModel(repo)
        vm.start("u1"); vm.create("u1", "confessions", " Itiraf et ")
        assertEquals(Triple("u1", "confessions", "Itiraf et"), repo.created)
        assertNotNull(vm.state.value.created)
    }

    @Test fun `cok uzun istem depoya gitmez`() {
        val repo = FakeGameRepository(); val vm = GamesViewModel(repo)
        vm.create("u1", "flags", "x".repeat(201))
        assertNull(repo.created); assertEquals(AccountErrorCode.INVALID_REPLY, vm.state.value.error)
    }

    @Test fun `premium olmayan paket oturumu hata kodu alir`() {
        val repo = FakeGameRepository().apply { createFail = AccountException(AccountErrorCode.PREMIUM_REQUIRED) }
        val vm = GamesViewModel(repo); vm.create("u1", "vip_deep", "")
        assertEquals(AccountErrorCode.PREMIUM_REQUIRED, vm.state.value.error); assertNull(vm.state.value.created)
    }

    @Test fun `kilitli paket sorulari premium yoksa kilit durumu verir`() {
        val vm = GamesViewModel(FakeGameRepository().apply { pack = PackLoad.Locked }); vm.loadPack("vip_deep")
        assertTrue(vm.state.value.packLocked); assertNull(vm.state.value.packQuestions)
    }

    @Test fun `paket sorulari yuklenir`() {
        val vm = GamesViewModel(FakeGameRepository().apply { pack = PackLoad.Questions(listOf("a ‖ b")) }); vm.loadPack("vip_deep")
        assertEquals(listOf("a ‖ b"), vm.state.value.packQuestions)
    }

    @Test fun `vitrin firestore hatasinda bile yerlesik icerikle calisir`() {
        val repo = FakeGameRepository(); val vm = GamesViewModel(repo)
        vm.start("u1")
        assertEquals(7, com.shadow.app.presentation.games.showcaseFor(vm.state.value, false).size)
    }

    @Test fun `oturumlar akisi durumu gunceller`() {
        val repo = FakeGameRepository(); val vm = GamesViewModel(repo); vm.start("u1")
        repo.sessionsFlow.value = listOf(GameSession("a", "flags", null, true, 1L))
        assertEquals(1, vm.state.value.sessions.size)
    }
}

class GameDetailViewModelTest {
    @Before fun setUp() { Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun tearDown() { Dispatchers.resetMain() }

    @Test fun `cevaplar izlenir ve kapatma silme depoya gider`() {
        val repo = FakeGameRepository(); val vm = GameDetailViewModel(repo); vm.observe("s1")
        repo.answersFlow.value = listOf(GameAnswer("x", "merhaba", "green", 1L))
        assertEquals("merhaba", vm.state.value.answers.single().text)
        vm.close("s1"); vm.deleteAnswer("s1", "x"); vm.deleteSession("s1")
        assertEquals("s1", repo.closed); assertEquals(listOf("x"), repo.deletedAnswers); assertEquals(listOf("s1"), repo.deletedSessions)
        assertTrue(vm.state.value.done)
    }
}
