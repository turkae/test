plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
}

val ciBuildNumber = System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 1

android {
    namespace = "com.shadow.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.shadow.app"
        minSdk = 26
        targetSdk = 35
        versionCode = ciBuildNumber
        versionName = "1.0.$ciBuildNumber"
        // Uygulamanın açtığı canlı adres (herkese açık, sır değil). Değiştirmek: ./gradlew assembleDebug -PshadowBaseUrl=https://...
        val baseUrl = (project.findProperty("shadowBaseUrl") as String?) ?: "https://shadow-dfb6f.web.app"
        buildConfigField("String", "BASE_URL", "\"" + baseUrl.trimEnd('/') + "\"")
        // İsteğe bağlı: Instagram'a verilen Facebook uygulama kimliği (yoksa boş bırakılır; hikâye yine açılır). ./gradlew assembleDebug -PfacebookAppId=123...
        val fbId = ((project.findProperty("facebookAppId") as String?) ?: "").filter { it.isDigit() }
        buildConfigField("String", "FACEBOOK_APP_ID", "\"" + fbId + "\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures { buildConfig = true }
    testOptions { unitTests.isReturnDefaultValues = true }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.ktx)
    implementation(libs.androidx.work.runtime.ktx)
    testImplementation(libs.junit)
}
