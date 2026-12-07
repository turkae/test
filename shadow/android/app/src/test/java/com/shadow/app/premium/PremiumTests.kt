package com.shadow.app.premium

import com.shadow.app.domain.model.AccountStatus
import com.shadow.app.domain.model.EntitlementSnapshot
import com.shadow.app.domain.model.HintsLoad
import com.shadow.app.domain.model.InboxMessage
import com.shadow.app.domain.model.PremiumFeature
import com.shadow.app.domain.model.PremiumPolicy
import com.shadow.app.domain.model.PremiumSource
import com.shadow.app.domain.model.PremiumStatus
import com.shadow.app.domain.model.PublicSettingsSnapshot
import com.shadow.app.domain.model.Reply
import com.shadow.app.domain.model.SenderHint
import com.shadow.app.domain.model.StatusFilter
import com.shadow.app.domain.model.DayPart
import com.shadow.app.domain.model.applyInboxFilters
import com.shadow.app.domain.model.dayPartOf
import com.shadow.app.domain.usecase.ReplyUseCase
import com.shadow.app.domain.usecase.ReportUseCase
import com.shadow.app.inbox.FakeMessageRepository
import com.shadow.app.presentation.inbox.InboxViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private const val NOW = 1_800_000_000_000L
private fun ev(status: AccountStatus = AccountStatus.ACTIVE, ent: EntitlementSnapshot? = null, s: PublicSettingsSnapshot? = null) =
    PremiumPolicy.evaluate(status, ent, s, NOW)
private val DEV = PublicSettingsSnapshot("development", true)

class PremiumPolicyTest {
    @Test fun `hicbir sey yoksa premium degil`() { assertEquals(PremiumStatus.NONE, ev()) }

    @Test fun `aktif entitlement premium verir ve suresiz veya gelecekte olabilir`() {
        assertEquals(PremiumStatus(true, PremiumSource.ENTITLEMENT), ev(ent = EntitlementSnapshot(true, null)))
        assertTrue(ev(ent = EntitlementSnapshot(true, NOW + 1)).active)
    }

    @Test fun `suresi dolmus veya pasif entitlement premium vermez`() {
        assertFalse(ev(ent = EntitlementSnapshot(true, NOW - 1)).active)
        assertFalse(ev(ent = EntitlementSnapshot(true, NOW)).active)
        assertFalse(ev(ent = EntitlementSnapshot(false, null)).active)
    }

    @Test fun `gelistirme modu yalnizca development ortaminda acar`() {
        assertEquals(PremiumStatus(true, PremiumSource.DEV_MODE), ev(s = DEV))
        assertFalse(ev(s = PublicSettingsSnapshot("production", true)).active)
        assertFalse(ev(s = PublicSettingsSnapshot(null, true)).active)
        assertFalse(ev(s = PublicSettingsSnapshot("development", false)).active)
        assertFalse(ev(s = PublicSettingsSnapshot("development", null)).active)
    }

    @Test fun `entitlement gelistirme modundan onceliklidir`() {
        assertEquals(PremiumSource.ENTITLEMENT, ev(ent = EntitlementSnapshot(true, null), s = DEV).source)
    }

    @Test fun `aktif olmayan hesap premium degildir`() {
        listOf(AccountStatus.FROZEN, AccountStatus.SUSPENDED, AccountStatus.BANNED, AccountStatus.DELETED).forEach {
            assertFalse(ev(status = it, ent = EntitlementSnapshot(true, null), s = DEV).active)
        }
    }

    @Test fun `ozellik katalogu alti ozellik icerir`() { assertEquals(6, PremiumFeature.entries.size) }
}

class InboxFilterTest {
    private fun m(id: String, read: Boolean = true, replied: Boolean = false) = InboxMessage(
        id = id, body = "b$id", questionId = null, createdAtMillis = 1L, favorite = false, archived = false, read = read,
        reply = if (replied) Reply("r", 1L) else null, modStatus = "ok", senderBlocked = false,
    )
    private fun h(id: String, device: String, source: String) = id to SenderHint(id, device, "android", "chrome", "small", source, 1L)
    private val msgs = listOf(m("a", read = false), m("b", replied = true), m("c"))
    private val hints = mapOf(h("a", "mobile", "instagram"), h("b", "desktop", "direct"), h("c", "mobile", "whatsapp"))

    @Test fun `durum filtreleri okunmamis ve yanitlanmis`() {
        assertEquals(listOf("a"), applyInboxFilters(msgs, hints, StatusFilter.UNREAD, null, null).map { it.id })
        assertEquals(listOf("b"), applyInboxFilters(msgs, hints, StatusFilter.REPLIED, null, null).map { it.id })
        assertEquals(3, applyInboxFilters(msgs, hints, StatusFilter.ALL, null, null).size)
    }

    @Test fun `cihaz ve kaynak filtreleri birlikte calisir`() {
        assertEquals(listOf("a", "c"), applyInboxFilters(msgs, hints, StatusFilter.ALL, "mobile", null).map { it.id })
        assertEquals(listOf("c"), applyInboxFilters(msgs, hints, StatusFilter.ALL, "mobile", "whatsapp").map { it.id })
    }

    @Test fun `ipucu yoksa kilitli iken ipucu filtreleri hicbir mesaji eslestirmez`() {
        assertTrue(applyInboxFilters(msgs, emptyMap(), StatusFilter.ALL, "mobile", null).isEmpty())
    }

    @Test fun `gun dilimi saatlere gore`() {
        assertEquals(DayPart.NIGHT, dayPartOf(5)); assertEquals(DayPart.MORNING, dayPartOf(6)); assertEquals(DayPart.AFTERNOON, dayPartOf(12)); assertEquals(DayPart.EVENING, dayPartOf(18))
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class InboxHintsViewModelTest {
    @Before fun setUp() { Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun tearDown() { Dispatchers.resetMain() }
    private fun vm(repo: FakeMessageRepository) = InboxViewModel(repo, ReplyUseCase(repo), ReportUseCase(repo))
    private val hint = SenderHint("a", "mobile", "ios", "safari", "small", "instagram", 1L)

    @Test fun `premium degilken ipucu sorgusu atilmaz ve durum kilitli`() {
        val repo = FakeMessageRepository(); val v = vm(repo); v.start("u1", premium = false)
        assertEquals(0, repo.hintsCollections); assertTrue(v.state.value.hintsLocked); assertTrue(v.state.value.hints.isEmpty())
    }

    @Test fun `premium iken ipuclari yuklenir ve kilit kalkar`() {
        val repo = FakeMessageRepository().apply { hintsFlow.value = HintsLoad.Data(mapOf("a" to hint)) }
        val v = vm(repo); v.start("u1", premium = true)
        assertEquals(1, repo.hintsCollections); assertFalse(v.state.value.hintsLocked); assertEquals(hint, v.state.value.hints["a"])
    }

    @Test fun `kural reddederse premium sanilsa bile kilitli duruma doner`() {
        val repo = FakeMessageRepository().apply { hintsFlow.value = HintsLoad.Locked }
        val v = vm(repo); v.start("u1", premium = true)
        assertTrue(v.state.value.hintsLocked); assertTrue(v.state.value.hints.isEmpty())
    }

    @Test fun `premium degisince ipucu dinlemesi yeniden baslar ayni kullanici icin`() {
        val repo = FakeMessageRepository().apply { hintsFlow.value = HintsLoad.Data(mapOf("a" to hint)) }
        val v = vm(repo); v.start("u1", premium = false)
        assertTrue(v.state.value.hintsLocked)
        v.start("u1", premium = true)
        assertFalse(v.state.value.hintsLocked); assertEquals(1, repo.hintsCollections)
        v.start("u1", premium = false)
        assertTrue(v.state.value.hintsLocked); assertTrue(v.state.value.hints.isEmpty())
    }

    @Test fun `ipucu modelinde kimlik veya oturum alani yoktur`() {
        val fields = SenderHint::class.java.declaredFields.map { it.name }.filter { !it.startsWith("$") }.toSet()
        assertEquals(setOf("messageId", "deviceCat", "osCat", "browserCat", "screenCat", "source", "sentAtMillis"), fields)
    }
}
