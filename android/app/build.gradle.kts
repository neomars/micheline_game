plugins {
    id("com.android.application")
}

// Sur GitHub, chaque compilation a son numéro : la version suivante s'installe donc par-dessus la précédente (en local : 1).
val runNumber = System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 1

// Compilation lancée par une étiquette de version (v1.2.0) : l'application porte le numéro de l'étiquette (1.2.0).
val tagVersion: String? =
    if (System.getenv("GITHUB_REF_TYPE") == "tag") System.getenv("GITHUB_REF_NAME")?.removePrefix("v") else null

android {
    namespace = "bzh.micheline.jeux"
    compileSdk = 35

    defaultConfig {
        applicationId = "bzh.micheline.jeux"
        minSdk = 22          // Fire OS 5 (Android 5.1) et plus récent
        targetSdk = 34
        versionCode = runNumber
        versionName = tagVersion ?: "1.0.$runNumber"
    }

    // Clé de signature d'essai, publique par construction (comme la clé « debug » d'Android Studio) : toutes les compilations
    // sont signées de la même façon, donc une nouvelle version s'installe par-dessus l'ancienne sans désinstaller.
    // Pour une publication sur l'Appstore d'Amazon, il faudra une vraie clé privée, gardée à part (voir le README).
    signingConfigs {
        getByName("debug") {
            storeFile = rootProject.file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("debug")
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        checkReleaseBuilds = false
    }
}

dependencies {
    // sert les pages du jeu (dossier assets/) sous une adresse https locale : mêmes règles qu'un vrai site, rien ne sort de la télé
    implementation("androidx.webkit:webkit:1.8.0")
}

// Le jeu lui-même (index.html, css/, fonts/, js/, music/) est copié dans assets/ par ../sync-assets.sh, avant la compilation.
tasks.named("preBuild") {
    doFirst {
        if (!file("src/main/assets/index.html").exists()) {
            throw GradleException("Le jeu n'a pas été copié dans l'application : lancez d'abord android/sync-assets.sh")
        }
    }
}
