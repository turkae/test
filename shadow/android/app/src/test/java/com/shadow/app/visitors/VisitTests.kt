package com.shadow.app.visitors

import com.shadow.app.domain.VisitRepository
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.VisitLoad
import com.shadow.app.domain.model.VisitRecord
import com.shadow.app.domain.model.VisitStatsResult
import com.shadow.app.domain.model.aggregateVisits
import com.shadow.app.domain.model.dayKeyOf
import com.shadow.app.domain.usecase.ClearVisitsUseCase
import com.shadow.app.domain.usecase.LoadVisitStatsUseCase
import com.shadow.app.presentation.visitors.VisitorsViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.time.Instant

/** Gerçek Firebase KULLANMAYAN sahte depo. Premium kapısının asıl zorlaması firestore.rules'tadır (web emülatör testleri). */
class FakeVisitRepository : VisitRepository {
    var next: VisitLoad = VisitLoad.Ok(emptyList(), false)
    var fail: AccountException? = null
    var cleared = 0
    override suspend fun load(uid: String): VisitLoad { fail?.let { throw it }; return next }
    override suspend fun clear(uid: String): Int { cleared++; return 3 }
}

private val NOW: Instant = Instant.parse("2026-03-15T10:00:00Z")
private fun rec(day: Int, count: Int = 1, session: String = "s$day", device: String = "mobile", source: String = "direct") =
    VisitRecord(session, day, count, device, "ios", "safari", source)

class VisitAggregationTest {
    @Test fun `gun anahtari UTC yyyymmdd`() { assertEquals(20260315, dayKeyOf(NOW)) }

    @Test fun `bugun 7 ve 30 gun pencereleri sayac agirligiyla hesaplanir`() {
        val s = aggregateVisits(listOf(rec(20260315, 3), rec(20260310), rec(20260220), rec(20260101, device = "desktop", source = "other")), NOW)
        assertEquals(6, s.total); assertEquals(3, s.today); assertEquals(4, s.last7); assertEquals(5, s.last30)
        assertEquals(4, s.uniqueSessions)
        assertEquals(listOf("mobile" to 5, "desktop" to 1), s.device.map { it.key to it.n })
    }

    @Test fun `bos liste sifir dondurur`() {
        val s = aggregateVisits(emptyList(), NOW)
        assertEquals(0, s.total); assertEquals(0, s.uniqueSessions); assertTrue(s.device.isEmpty())
    }

    @Test fun `ayni oturum tek farkli oturum sayilir`() {
        assertEquals(1, aggregateVisits(listOf(rec(20260315, session = "x"), rec(20260314, session = "x")), NOW).uniqueSessions)
    }
}

class LoadVisitStatsUseCaseTest {
    @Test fun `premium degilse kilitli sonuc doner ve istatistik uretilmez`() = runTest {
        val repo = FakeVisitRepository().apply { next = VisitLoad.Locked }
        assertEquals(VisitStatsResult.Locked, LoadVisitStatsUseCase(repo)("u1", NOW))
    }

    @Test fun `kayitlar toplulastirilir ve kesilme bilgisi korunur`() = runTest {
        val repo = FakeVisitRepository().apply { next = VisitLoad.Ok(listOf(rec(20260315, 2)), truncated = true) }
        val r = LoadVisitStatsUseCase(repo)("u1", NOW) as VisitStatsResult.Ok
        assertEquals(2, r.stats.total); assertTrue(r.truncated)
    }

    @Test fun `depo hatasi disari firlar`() = runTest {
        val repo = FakeVisitRepository().apply { fail = AccountException(AccountErrorCode.NETWORK) }
        try { LoadVisitStatsUseCase(repo)("u1", NOW); throw AssertionError("fırlamalıydı") } catch (e: AccountException) { assertEquals(AccountErrorCode.NETWORK, e.code) }
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class VisitorsViewModelTest {
    @Before fun setUp() { Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun tearDown() { Dispatchers.resetMain() }

    private fun vm(repo: FakeVisitRepository) = VisitorsViewModel(LoadVisitStatsUseCase(repo), ClearVisitsUseCase(repo))

    @Test fun `premium degilse durum kilitli ve istatistik yok`() {
        val v = vm(FakeVisitRepository().apply { next = VisitLoad.Locked }); v.load("u1")
        val s = v.state.value
        assertTrue(s.locked); assertNull(s.stats); assertFalse(s.loading); assertNull(s.error)
    }

    @Test fun `premium ise istatistik yuklenir`() {
        val v = vm(FakeVisitRepository().apply { next = VisitLoad.Ok(listOf(rec(dayKeyOf(Instant.now()), 4)), false) }); v.load("u1")
        val s = v.state.value
        assertFalse(s.locked); assertNotNull(s.stats); assertEquals(4, s.stats!!.total)
    }

    @Test fun `hata durumunda kod gosterilir kilit degil`() {
        val v = vm(FakeVisitRepository().apply { fail = AccountException(AccountErrorCode.NETWORK) }); v.load("u1")
        assertEquals(AccountErrorCode.NETWORK, v.state.value.error); assertFalse(v.state.value.locked)
    }

    @Test fun `silme depoyu cagirir ve silinen sayi gosterilir`() {
        val repo = FakeVisitRepository().apply { next = VisitLoad.Ok(emptyList(), false) }
        val v = vm(repo); v.load("u1"); v.clear("u1")
        assertEquals(1, repo.cleared); assertEquals(3, v.state.value.clearedCount)
    }
}
