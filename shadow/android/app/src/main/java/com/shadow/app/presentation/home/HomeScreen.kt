package com.shadow.app.presentation.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import com.shadow.app.R
import com.shadow.app.domain.model.BackendStatus

@Composable
fun HomeScreen(viewModel: HomeViewModel = hiltViewModel()) {
    HomeContent(viewModel.uiState)
}

@Composable
fun HomeContent(state: HomeUiState) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().safeDrawingPadding().padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp, androidx.compose.ui.Alignment.CenterVertically),
        ) {
            Text(
                text = stringResource(R.string.app_name),
                color = MaterialTheme.colorScheme.primary,
                fontSize = 48.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 6.sp,
            )
            Text(
                text = stringResource(R.string.slogan),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                fontSize = 12.sp,
                letterSpacing = 3.sp,
            )
            Text(text = stringResource(R.string.stage_notice), color = MaterialTheme.colorScheme.onBackground)
            Text(
                text = stringResource(
                    if (state.backend == BackendStatus.CONFIGURED) R.string.backend_configured else R.string.backend_not_configured,
                ),
                color = MaterialTheme.colorScheme.secondary,
            )
        }
    }
}
