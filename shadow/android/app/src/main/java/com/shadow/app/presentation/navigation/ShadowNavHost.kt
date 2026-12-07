package com.shadow.app.presentation.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.navArgument
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.SessionState
import com.shadow.app.presentation.auth.CompleteRegistrationScreen
import com.shadow.app.presentation.auth.ForgotScreen
import com.shadow.app.presentation.auth.LoginScreen
import com.shadow.app.presentation.auth.RegisterScreen
import com.shadow.app.presentation.home.HomeScreen
import com.shadow.app.presentation.inbox.InboxScreen
import com.shadow.app.presentation.inbox.InboxViewModel
import com.shadow.app.presentation.inbox.MessageDetailScreen
import com.shadow.app.presentation.premium.PremiumScreen
import com.shadow.app.presentation.games.GameSessionScreen
import com.shadow.app.presentation.games.GamesScreen
import com.shadow.app.presentation.links.OpenLinkScreen
import com.shadow.app.presentation.notifications.NotificationsScreen
import com.shadow.app.presentation.notifications.NotificationsViewModel
import com.shadow.app.presentation.visitors.VisitorsScreen
import com.shadow.app.presentation.profile.ProfileScreen
import com.shadow.app.presentation.profile.SettingsScreen
import com.shadow.app.presentation.session.SessionViewModel

object Routes {
    const val LOGIN = "login"
    const val REGISTER = "register"
    const val FORGOT = "forgot"
    const val PROFILE = "profile"
    const val SETTINGS = "settings"
    const val INBOX = "inbox"
    const val VISITORS = "visitors"
    const val PREMIUM = "premium"
    const val GAMES = "games"
    const val NOTIFICATIONS = "notifications"
    const val OPEN_LINK = "open_link"
    const val GAME = "game/{id}"
    fun game(id: String) = "game/$id"
    const val MESSAGE = "message/{id}"
    fun message(id: String) = "message/$id"
}

/**
 * Navigasyon koruması oturum durumuna göre yapılır: yetkisiz kullanıcı korumalı ekranı hiç göremez.
 * Admin paneli bilinçli olarak Android uygulamasında YOKTUR; yalnızca ayrı web uygulamasıdır.
 */
@Composable
fun ShadowNavHost(session: SessionViewModel = hiltViewModel()) {
    val state by session.state.collectAsStateWithLifecycle()
    when (val s = state) {
        SessionState.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        SessionState.NotConfigured -> HomeScreen()      // "Firebase yapılandırılmadı" bilgisi; sahte bağlantı yok
        SessionState.SignedOut -> AuthNav()
        is SessionState.NeedsProfile -> CompleteRegistrationScreen(onLogout = session::logout)
        is SessionState.Ready -> MainNav(s.account, session::logout)
    }
}

@Composable
private fun AuthNav() {
    val nav = rememberNavController()
    NavHost(navController = nav, startDestination = Routes.LOGIN) {
        composable(Routes.LOGIN) { LoginScreen(onRegister = { nav.navigate(Routes.REGISTER) }, onForgot = { nav.navigate(Routes.FORGOT) }) }
        composable(Routes.REGISTER) { RegisterScreen(onLogin = { nav.popBackStack() }) }
        composable(Routes.FORGOT) { ForgotScreen(onBack = { nav.popBackStack() }) }
    }
}

@Composable
private fun MainNav(account: Account, onLogout: () -> Unit) {
    val nav = rememberNavController()
    // Liste ve detay AYNI örneği paylaşır (etkinlik kapsamı): tek gerçek zamanlı dinleme.
    val inbox: InboxViewModel = hiltViewModel()
    LaunchedEffect(account.uid, account.premium) { inbox.start(account.uid, account.premium) }
    val notes: NotificationsViewModel = hiltViewModel()
    val noteState by notes.state.collectAsStateWithLifecycle()
    LaunchedEffect(account.uid, account.settings.notifySystem) { notes.start(account.uid, account.settings.notifySystem) }
    NavHost(navController = nav, startDestination = Routes.PROFILE) {
        composable(Routes.PROFILE) { ProfileScreen(account, onSettings = { nav.navigate(Routes.SETTINGS) }, onInbox = { nav.navigate(Routes.INBOX) }, onVisitors = { nav.navigate(Routes.VISITORS) }, onPremium = { nav.navigate(Routes.PREMIUM) }, onGames = { nav.navigate(Routes.GAMES) }, onNotifications = { nav.navigate(Routes.NOTIFICATIONS) }, onOpenLink = { nav.navigate(Routes.OPEN_LINK) }, unreadNotifications = noteState.unread, onLogout = onLogout) }
        composable(Routes.SETTINGS) { SettingsScreen(account, onBack = { nav.popBackStack() }) }
        composable(Routes.PREMIUM) { PremiumScreen(account, onBack = { nav.popBackStack() }) }
        composable(Routes.NOTIFICATIONS) { NotificationsScreen(notes, onBack = { nav.popBackStack() }) }
        composable(Routes.OPEN_LINK) { OpenLinkScreen(onBack = { nav.popBackStack() }) }
        composable(Routes.GAMES) { GamesScreen(account, onBack = { nav.popBackStack() }, onPremium = { nav.navigate(Routes.PREMIUM) }, onOpenSession = { nav.navigate(Routes.game(it)) }) }
        composable(Routes.GAME, arguments = listOf(navArgument("id") { type = NavType.StringType })) { entry ->
            GameSessionScreen(account, entry.arguments?.getString("id").orEmpty(), onBack = { nav.popBackStack() })
        }
        composable(Routes.VISITORS) { VisitorsScreen(account, onBack = { nav.popBackStack() }, onPremium = { nav.navigate(Routes.PREMIUM) }) }
        composable(Routes.INBOX) { InboxScreen(account, inbox, onOpen = { nav.navigate(Routes.message(it)) }, onBack = { nav.popBackStack() }, onPremium = { nav.navigate(Routes.PREMIUM) }) }
        composable(Routes.MESSAGE, arguments = listOf(navArgument("id") { type = NavType.StringType })) { entry ->
            MessageDetailScreen(account, entry.arguments?.getString("id").orEmpty(), inbox, onBack = { nav.popBackStack() }, onPremium = { nav.navigate(Routes.PREMIUM) })
        }
    }
}
