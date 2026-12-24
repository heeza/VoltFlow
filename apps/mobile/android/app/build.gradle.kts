import groovy.json.JsonSlurper
import java.util.Base64
import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val keyProperties = Properties().apply {
    rootProject.file("key.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}

/** `--dart-define=DEMO=true`: the trial build. Its own id lets it sit next to the real app, and nothing outside knows it. */
val demo = (findProperty("dart-defines") as String?).orEmpty().split(",").any { String(Base64.getDecoder().decode(it)) == "DEMO=true" }

/**
 * Firebase reads these resources at start. They come from the console's google-services.json (ignored by git).
 * Without the file the app builds and runs, and push stays unavailable.
 */
val firebaseValues: Map<String, String> = file("google-services.json").takeIf { !demo && it.exists() }?.let { json ->
    val root = JsonSlurper().parse(json) as Map<*, *>
    val project = root["project_info"] as Map<*, *>
    val client = (root["client"] as List<*>).map { it as Map<*, *> }.first {
        ((it["client_info"] as Map<*, *>)["android_client_info"] as Map<*, *>)["package_name"] == "kr.voltflow.app"
    }
    mapOf(
        "google_app_id" to (client["client_info"] as Map<*, *>)["mobilesdk_app_id"] as String,
        "google_api_key" to ((client["api_key"] as List<*>).first() as Map<*, *>)["current_key"] as String,
        "gcm_defaultSenderId" to project["project_number"] as String,
        "project_id" to project["project_id"] as String,
    )
} ?: emptyMap()

android {
    namespace = "kr.voltflow.app"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        // Lint itself crashes (NoSuchMethodError in JavaDocParser) on the in_app_purchase_android 0.5.5 sources and stops
        // the release build. Turn this back on once a newer Android Gradle plugin or plugin version gets past it.
        checkReleaseBuilds = false
    }

    buildFeatures {
        resValues = true
    }

    defaultConfig {
        firebaseValues.forEach { (name, value) -> resValue("string", name, value) }
        applicationId = if (demo) "kr.voltflow.app.demo" else "kr.voltflow.app"
        manifestPlaceholders["appLabel"] = if (demo) "VoltFlow 체험판" else "VoltFlow"
        // The Kakao SDK needs 24.
        minSdk = maxOf(24, flutter.minSdkVersion)
        // The Kakao login comes back to kakao<native app key>://oauth. Not a secret; empty builds have no Kakao login.
        manifestPlaceholders["kakaoScheme"] = "kakao" + (System.getenv("KAKAO_NATIVE_APP_KEY") ?: "")
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (!keyProperties.isEmpty) {
            create("store") {
                storeFile = file(keyProperties.getProperty("storeFile"))
                storePassword = keyProperties.getProperty("storePassword")
                keyAlias = keyProperties.getProperty("keyAlias")
                keyPassword = keyProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            // The store key lives outside the repository: android/key.properties (ignored by git), see README.md.
            // Without it the build is signed with the debug key and cannot go to the store.
            signingConfig = signingConfigs.getByName(if (keyProperties.isEmpty) "debug" else "store")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:35.3.0"))
    implementation("com.google.firebase:firebase-messaging")
}

flutter {
    source = "../.."
}
