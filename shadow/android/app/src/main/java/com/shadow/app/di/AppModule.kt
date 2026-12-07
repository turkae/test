package com.shadow.app.di

import com.shadow.app.data.firebase.FirebaseAccountRepository
import com.shadow.app.data.firebase.FirebaseBackendConfigRepository
import com.shadow.app.data.firebase.FirebaseMessageRepository
import com.shadow.app.data.firebase.FirebaseVisitRepository
import com.shadow.app.domain.VisitRepository
import com.shadow.app.domain.GameRepository
import com.shadow.app.domain.NotificationRepository
import com.shadow.app.data.firebase.FirebaseNotificationRepository
import com.shadow.app.data.firebase.FirebaseGameRepository
import com.shadow.app.domain.MessageRepository
import com.shadow.app.domain.AccountRepository
import com.shadow.app.domain.BackendConfigRepository
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
abstract class AppModule {
    @Binds
    @Singleton
    abstract fun bindBackendConfig(impl: FirebaseBackendConfigRepository): BackendConfigRepository

    @Binds
    @Singleton
    abstract fun bindAccountRepository(impl: FirebaseAccountRepository): AccountRepository

    @Binds
    @Singleton
    abstract fun bindMessageRepository(impl: FirebaseMessageRepository): MessageRepository

    @Binds
    @Singleton
    abstract fun bindVisitRepository(impl: FirebaseVisitRepository): VisitRepository

    @Binds
    @Singleton
    abstract fun bindGameRepository(impl: FirebaseGameRepository): GameRepository

    @Binds
    @Singleton
    abstract fun bindNotificationRepository(impl: FirebaseNotificationRepository): NotificationRepository
}
