package com.example.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "hassan_x_chat_prefs")

enum class ThemeMode(val label: String) {
    SYSTEM("System Default"),
    LIGHT("Light Mode"),
    DARK("Dark Mode")
}

data class AppSettingsPrefs(
    val themeMode: ThemeMode = ThemeMode.DARK,
    val enterToSend: Boolean = true,
    val mediaAutoDownload: Boolean = true,
    val customProjectNote: String = ""
)

class PreferencesManager(private val context: Context) {
    private val themeKey = stringPreferencesKey("theme_mode")
    private val enterToSendKey = booleanPreferencesKey("enter_to_send")
    private val mediaAutoDownloadKey = booleanPreferencesKey("media_auto_download")

    val settingsFlow: Flow<AppSettingsPrefs> = context.dataStore.data.map { prefs ->
        val rawTheme = prefs[themeKey] ?: ThemeMode.DARK.name
        val theme = ThemeMode.entries.firstOrNull { it.name == rawTheme } ?: ThemeMode.DARK
        AppSettingsPrefs(
            themeMode = theme,
            enterToSend = prefs[enterToSendKey] ?: true,
            mediaAutoDownload = prefs[mediaAutoDownloadKey] ?: true
        )
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        context.dataStore.edit { it[themeKey] = mode.name }
    }

    suspend fun setEnterToSend(enabled: Boolean) {
        context.dataStore.edit { it[enterToSendKey] = enabled }
    }

    suspend fun setMediaAutoDownload(enabled: Boolean) {
        context.dataStore.edit { it[mediaAutoDownloadKey] = enabled }
    }
}
