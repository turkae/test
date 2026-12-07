package com.shadow.app.presentation.navigation

import androidx.compose.runtime.Composable
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.shadow.app.presentation.home.HomeScreen

object Routes {
    const val HOME = "home"
}

// Admin paneli bilinçli olarak Android uygulamasında YOKTUR; yalnızca ayrı web uygulamasıdır.
@Composable
fun ShadowNavHost() {
    val navController = rememberNavController()
    NavHost(navController = navController, startDestination = Routes.HOME) {
        composable(Routes.HOME) { HomeScreen() }
    }
}
