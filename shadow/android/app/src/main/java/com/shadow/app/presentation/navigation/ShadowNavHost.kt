package com.shadow.app.presentation.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.shadow.app.domain.model.Account
import com.shadow.app.domain.model.SessionState
import com.shadow.app.presentation.auth.CompleteRegistrationScreen
import com.shadow.app.presentation.auth.ForgotScreen
import com.shadow.app.presentation.auth.LoginScreen
import com.shadow.app.presentation.auth.RegisterScreen
import com.shadow.app.presentation.home.HomeScreen
import com.shadow.app.presentation.profile.ProfileScreen
import com.shadow.app.presentation.profile.SettingsScreen
import com.shadow.app.presentation.session.SessionViewModel

object Routes {
    const val LOGIN = "login"
    const val REGISTER = "register"
    const val FORGOT = "forgot"
    const val PROFILE = "profile"
    const val SETTINGS = "settings"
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
    NavHost(navController = nav, startDestination = Routes.PROFILE) {
        composable(Routes.PROFILE) { ProfileScreen(account, onSettings = { nav.navigate(Routes.SETTINGS) }, onLogout = onLogout) }
        composable(Routes.SETTINGS) { SettingsScreen(account, onBack = { nav.popBackStack() }) }
    }
}
