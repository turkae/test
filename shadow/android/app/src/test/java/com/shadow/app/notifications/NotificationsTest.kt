package com.shadow.app.notifications

import com.shadow.app.domain.NotificationRepository
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import com.shadow.app.domain.model.AppNotification
import com.shadow.app.domain.model.NotificationType
import com.shadow.app.domain.model.unreadCount
import com.shadow.app.presentation.notifications.NotificationsViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private fun note(id: String, read: Boolean = false) = AppNotification(id, NotificationType.SYSTEM, "t$id", "b$id", read, 1L)

class FakeNotificationRepository : NotificationRepository {
    val flowState = MutableStateFlow(listOf(note("a"), note("b", true)))
    var failStream = false
    val read = mutableListOf<String>(); val deleted = mutableListOf<String>()
    var subscribed = 0
    override fun notifications(uid: String): Flow<List<AppNotification>> {
        subscribed++
        return if (failStream) flow { throw AccountException(AccountErrorCode.PERMISSION) } else flowState
    }
    override suspend fun markRead(id: String) { read += id }
    override suspend fun delete(id: String) { deleted += id }
}

class NotificationsViewModelTest {
    @Before fun setUp() { Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun tearDown() { Dispatchers.resetMain() }

    @Test fun `okunmamis sayisi rozet icin hesaplanir`() {
        assertEquals(1, unreadCount(listOf(note("a"), note("b", true))))
        assertEquals(0, unreadCount(emptyList()))
    }

    @Test fun `bildirimler yuklenir ve okunmamis sayisi gorunur`() {
        val vm = NotificationsViewModel(FakeNotificationRepository()); vm.start("u1", true)
        assertTrue(vm.state.value.loaded); assertEquals(2, vm.state.value.items.size); assertEquals(1, vm.state.value.unread)
    }

    @Test fun `sistem bildirimleri kapaliysa dinleme baslamaz`() {
        val repo = FakeNotificationRepository(); val vm = NotificationsViewModel(repo); vm.start("u1", false)
        assertEquals(0, repo.subscribed); assertTrue(vm.state.value.disabled); assertTrue(vm.state.value.items.isEmpty())
    }

    @Test fun `akis hatasi durum koduna cevrilir ve yukleniyor kalmaz`() {
        val vm = NotificationsViewModel(FakeNotificationRepository().apply { failStream = true }); vm.start("u1", true)
        assertEquals(AccountErrorCode.PERMISSION, vm.state.value.error); assertTrue(vm.state.value.loaded)
    }

    @Test fun `okundu isaretleme tumunu isaretleme ve silme depoya gider`() {
        val repo = FakeNotificationRepository(); val vm = NotificationsViewModel(repo); vm.start("u1", true)
        vm.markRead("a"); vm.markAllRead(); vm.delete("b")
        assertEquals(listOf("a", "a"), repo.read); assertEquals(listOf("b"), repo.deleted)
    }

    @Test fun `ayar kapatilinca bildirimler temizlenir`() {
        val repo = FakeNotificationRepository(); val vm = NotificationsViewModel(repo); vm.start("u1", true); vm.start("u1", false)
        assertFalse(vm.state.value.items.isNotEmpty())
    }
}
