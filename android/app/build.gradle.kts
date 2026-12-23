import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// ---------------------------------------------------------------------------------------------
// La interfaz es la del PC (app/renderer): no se copia al repo, se toma en cada compilación.
// A index.html se le agrega el puente (android/web/bridge.js) antes de la interfaz, y android.css.
// ---------------------------------------------------------------------------------------------
val raizRepo: File = rootDir.parentFile
val generado: File = layout.buildDirectory.dir("generated/web").get().asFile

fun prepararInterfaz() {
    val origen = File(raizRepo, "app/renderer")
    require(File(origen, "index.html").isFile) { "No se encuentra app/renderer: compila desde el repo completo de Solfy." }
    val www = File(generado, "www")
    www.deleteRecursively()
    origen.copyRecursively(www, overwrite = true)
    val web = File(rootDir, "web")
    File(web, "bridge.js").copyTo(File(www, "android/bridge.js"), overwrite = true)
    File(web, "android.css").copyTo(File(www, "android/android.css"), overwrite = true)
    val index = File(www, "index.html")
    val html = index.readText()
    val marca = "<script src=\"vendor/osmd/opensheetmusicdisplay.min.js\"></script>"
    require(html.contains(marca)) { "index.html cambió: actualiza la inserción del puente en android/app/build.gradle.kts" }
    index.writeText(
        html.replace(marca, "<script src=\"android/bridge.js\"></script>\n  $marca")
            .replace("<link rel=\"stylesheet\" href=\"styles.css\">", "<link rel=\"stylesheet\" href=\"styles.css\">\n  <link rel=\"stylesheet\" href=\"android/android.css\">")
    )
}
prepararInterfaz()

android {
    namespace = "com.solfy.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.juansepasca17.solfy"
        minSdk = 26
        targetSdk = 35
        // Mismo número que la versión de PC. versionCode: X.Y.Z -> X*10000 + Y*100 + Z (1.0.0 -> 10000)
        versionName = "1.0.0"
        versionCode = 10000
    }

    signingConfigs {
        create("solfy") {
            val almacen = System.getenv("SOLFY_KEYSTORE")
            if (almacen != null && File(almacen).isFile) {
                storeFile = File(almacen)
                storePassword = System.getenv("SOLFY_KEYSTORE_PASS")
                keyAlias = System.getenv("SOLFY_KEY_ALIAS")
                keyPassword = System.getenv("SOLFY_KEY_PASS") ?: System.getenv("SOLFY_KEYSTORE_PASS")
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".preview"
            versionNameSuffix = "-preview"
            resValue("string", "app_name", "Solfy Vista Previa")
        }
        release {
            isMinifyEnabled = false
            val firma = signingConfigs.getByName("solfy")
            signingConfig = if (firma.storeFile != null) firma else signingConfigs.getByName("debug")
        }
    }

    sourceSets {
        getByName("main") { assets.srcDir(generado) }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303") // org.json real: en las pruebas JVM el de Android es un stub
}
