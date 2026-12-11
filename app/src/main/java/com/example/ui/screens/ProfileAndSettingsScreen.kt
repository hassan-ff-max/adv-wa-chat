package com.example.ui.screens

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.PrivacyTip
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.R
import com.example.data.AppSettingsPrefs
import com.example.data.AuthManager
import com.example.data.ImageUtils
import com.example.data.PreferencesManager
import com.example.data.ThemeMode
import com.example.data.TimeFormatter
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.UserAvatar
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileAndSettingsScreen(
    viewModel: MainViewModel,
    me: UserProfile,
    prefsManager: PreferencesManager,
    appPrefs: AppSettingsPrefs,
    isAdmin: Boolean,
    onOpenAdminPanel: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    val privateInfo by viewModel.privateInfo.collectAsStateWithLifecycle()
    val blockedUsers by viewModel.blockedUsers.collectAsStateWithLifecycle()
    val notifications by viewModel.notifications.collectAsStateWithLifecycle()

    var displayName by remember(me.displayName) { mutableStateOf(me.displayName) }
    var username by remember(me.username) { mutableStateOf(me.username) }
    var bio by remember(me.bio) { mutableStateOf(me.bio) }
    var showLastSeen by remember(me.showLastSeen) { mutableStateOf(me.showLastSeen) }
    var visibility by remember(me.profileVisibility) { mutableStateOf(me.profileVisibility) }
    var uploadedAvatar by remember(me.photoUrl) { mutableStateOf<String?>(null) }
    var usernameAvailabilityMsg by remember { mutableStateOf<String?>(null) }
    var isSavingProfile by remember { mutableStateOf(false) }

    var showNotificationsDialog by remember { mutableStateOf(false) }
    var showFirebaseStatusDialog by remember { mutableStateOf(false) }
    var showAboutDialog by remember { mutableStateOf(false) }

    val suggestions = remember(me.displayName, privateInfo?.email) {
        viewModel.userRepository.generateUsernameSuggestions(me.displayName, privateInfo?.email)
    }

    val avatarPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                ImageUtils.encodeUriToDataUri(context, uri, maxDimension = 320, maxBytes = 120_000)
                    .onSuccess { encoded ->
                        uploadedAvatar = encoded
                        viewModel.notifyUser("Photo ready — tap Save Profile to apply")
                    }
                    .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Failed to load photo") }
            }
        }
    }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        viewModel.notifyUser(if (granted) "Notification permission granted" else "Notification permission denied")
    }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                title = { Text("Profile & Settings") },
                actions = {
                    IconButton(onClick = { showNotificationsDialog = true }) {
                        Icon(Icons.Rounded.Notifications, contentDescription = "Notifications inbox")
                    }
                }
            )
        }
    ) { innerPadding ->
        LazyColumn(
            contentPadding = PaddingValues(16.dp, 12.dp, 16.dp, 48.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            // Admin Dashboard Entry (ONLY visible to authorized admins)
            if (isAdmin) {
                item {
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable(onClick = onOpenAdminPanel)
                            .testTag("open_admin_panel_card")
                    ) {
                        Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.AdminPanelSettings, contentDescription = null, tint = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.size(30.dp))
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Admin Control Center", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                Text("Manage users, roles, reports & audit logs", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }

            // Profile Card
            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            UserAvatar(
                                photoUrl = uploadedAvatar ?: me.photoUrl,
                                displayName = me.displayName,
                                size = 68.dp,
                                online = true
                            )
                            Spacer(Modifier.width(14.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(me.displayName, style = MaterialTheme.typography.titleLarge)
                                Text("@${me.username}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
                                Text(
                                    text = privateInfo?.email?.ifBlank { "Google Account" } ?: "Google Account",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Text(
                                    text = "Joined ${TimeFormatter.formatDateOnly(me.createdAt)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            IconButton(onClick = {
                                avatarPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                            }) {
                                Icon(Icons.Rounded.PhotoCamera, contentDescription = "Change avatar")
                            }
                        }

                        OutlinedTextField(
                            value = displayName,
                            onValueChange = { displayName = it },
                            label = { Text("Display Name") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            OutlinedTextField(
                                value = username,
                                onValueChange = { username = it.lowercase(); usernameAvailabilityMsg = null },
                                label = { Text("Unique @username") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(Modifier.width(8.dp))
                            OutlinedButton(onClick = {
                                scope.launch {
                                    viewModel.userRepository.isUsernameAvailable(username)
                                        .onSuccess { ok ->
                                            usernameAvailabilityMsg = if (ok) "Available!" else "Already taken"
                                        }
                                        .onFailure { usernameAvailabilityMsg = it.localizedMessage }
                                }
                            }) { Text("Check") }
                        }
                        if (usernameAvailabilityMsg != null) {
                            Text(
                                text = usernameAvailabilityMsg!!,
                                style = MaterialTheme.typography.bodySmall,
                                color = if (usernameAvailabilityMsg == "Available!") MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error
                            )
                        }
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(suggestions) { s ->
                                AssistChip(onClick = { username = s }, label = { Text("@$s") })
                            }
                        }
                        OutlinedTextField(
                            value = bio,
                            onValueChange = { bio = it },
                            label = { Text("About / Bio") },
                            maxLines = 3,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Show Last Seen")
                            Switch(checked = showLastSeen, onCheckedChange = { showLastSeen = it })
                        }
                        Text("Profile Visibility", style = MaterialTheme.typography.labelMedium)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("everyone", "contacts", "nobody").forEach { opt ->
                                FilterChip(
                                    selected = visibility == opt,
                                    onClick = { visibility = opt },
                                    label = { Text(opt.replaceFirstChar { it.uppercase() }) }
                                )
                            }
                        }
                        Button(
                            enabled = !isSavingProfile,
                            onClick = {
                                scope.launch {
                                    isSavingProfile = true
                                    viewModel.userRepository.updateProfile(
                                        displayName = displayName,
                                        newUsername = username,
                                        bio = bio,
                                        photoUrl = uploadedAvatar,
                                        showLastSeen = showLastSeen,
                                        profileVisibility = visibility
                                    ).onSuccess {
                                        uploadedAvatar = null
                                        viewModel.notifyUser("Profile saved to Firestore")
                                    }.onFailure {
                                        viewModel.notifyUser(it.localizedMessage ?: "Failed to save profile")
                                    }
                                    isSavingProfile = false
                                }
                            },
                            modifier = Modifier.fillMaxWidth().testTag("save_profile_button")
                        ) {
                            Text(if (isSavingProfile) "Saving..." else "Save Profile")
                        }
                    }
                }
            }

            // Theme & Chat Settings
            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Appearance & Chat Settings", style = MaterialTheme.typography.titleMedium)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ThemeMode.entries.forEach { mode ->
                                FilterChip(
                                    selected = appPrefs.themeMode == mode,
                                    onClick = { scope.launch { prefsManager.setThemeMode(mode) } },
                                    label = { Text(mode.label) }
                                )
                            }
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Enter key sends message")
                            Switch(checked = appPrefs.enterToSend, onCheckedChange = { scope.launch { prefsManager.setEnterToSend(it) } })
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("Auto-download media")
                            Switch(checked = appPrefs.mediaAutoDownload, onCheckedChange = { scope.launch { prefsManager.setMediaAutoDownload(it) } })
                        }
                    }
                }
            }

            // Notifications & Privacy Settings
            privateInfo?.let { info ->
                item {
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Notifications & Privacy", style = MaterialTheme.typography.titleMedium)
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                OutlinedButton(
                                    onClick = { notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Request Android Notification Permission")
                                }
                            }
                            ToggleRow("Read Receipts", info.readReceipts) { checked ->
                                scope.launch {
                                    viewModel.userRepository.updatePrivateSettings(
                                        info.notifyMessages, info.notifyGroups, info.notifyChannels, info.notifyStatuses, checked, info.language
                                    )
                                }
                            }
                            ToggleRow("Private Message Alerts", info.notifyMessages) { checked ->
                                scope.launch {
                                    viewModel.userRepository.updatePrivateSettings(
                                        checked, info.notifyGroups, info.notifyChannels, info.notifyStatuses, info.readReceipts, info.language
                                    )
                                }
                            }
                            ToggleRow("Group & Channel Alerts", info.notifyGroups) { checked ->
                                scope.launch {
                                    viewModel.userRepository.updatePrivateSettings(
                                        info.notifyMessages, checked, checked, info.notifyStatuses, info.readReceipts, info.language
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Blocked Accounts
            item {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Blocked Accounts (${blockedUsers.size})", style = MaterialTheme.typography.titleMedium)
                        if (blockedUsers.isEmpty()) {
                            Text("No blocked users.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        } else {
                            blockedUsers.forEach { b ->
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("${b.blockedName} (@${b.blockedUsername})")
                                    TextButton(onClick = { scope.launch { viewModel.userRepository.unblockUser(b.blockedUid) } }) {
                                        Text("Unblock")
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Firebase Status & About + Logout
            item {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = { showFirebaseStatusDialog = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.CloudDone, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("Firebase Connection & Configuration")
                    }
                    OutlinedButton(
                        onClick = { showAboutDialog = true },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.Info, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("About Hassan X Chat & Privacy Policy")
                    }
                    Button(
                        onClick = {
                            scope.launch {
                                viewModel.userRepository.setOnlineStatus(false)
                                AuthManager.signOut(credentialManager, scope)
                            }
                        },
                        modifier = Modifier.fillMaxWidth().height(50.dp).testTag("logout_button")
                    ) {
                        Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("Sign Out")
                    }
                }
            }
        }
    }

    if (showNotificationsDialog) {
        AlertDialog(
            onDismissRequest = { showNotificationsDialog = false },
            title = { Text("Notifications (${notifications.count { !it.read }} unread)") },
            text = {
                if (notifications.isEmpty()) {
                    Text("You're all caught up!")
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        notifications.take(10).forEach { n ->
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = if (n.read) MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f) else MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        scope.launch { viewModel.socialRepository.markNotificationRead(me.userId, n.id) }
                                    }
                            ) {
                                Column(modifier = Modifier.padding(10.dp)) {
                                    Text(n.title, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
                                    Text(n.body, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { showNotificationsDialog = false }) { Text("Close") } }
        )
    }

    if (showFirebaseStatusDialog) {
        val dbId = context.getString(R.string.firestore_database_id)
        AlertDialog(
            onDismissRequest = { showFirebaseStatusDialog = false },
            title = { Text("Firebase Configuration") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(8.dp))
                        Text("Connected to Cloud Firestore & Google Auth", fontWeight = FontWeight.SemiBold)
                    }
                    Text("Package ID: ${context.packageName}", style = MaterialTheme.typography.bodySmall)
                    Text("Database ID: $dbId", style = MaterialTheme.typography.bodySmall)
                    Text("Auth Provider: Google Sign-In Only (Credential Manager)", style = MaterialTheme.typography.bodySmall)
                    Text("Security: Zero-trust Firestore rules active. Private secrets remain server-side.", style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = { TextButton(onClick = { showFirebaseStatusDialog = false }) { Text("Done") } }
        )
    }

    if (showAboutDialog) {
        AlertDialog(
            onDismissRequest = { showAboutDialog = false },
            title = { Text("Hassan X Chat") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.PrivacyTip, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Text("Connect. Chat. Share.", fontWeight = FontWeight.Bold)
                    Text("Version 1.0 · Owner: Hassan", style = MaterialTheme.typography.bodySmall)
                    Text(
                        "Privacy & Terms: Google Sign-In handles identity without storing passwords. Private email addresses are isolated in owner-only subcollections and never exposed in public user discovery.",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            },
            confirmButton = { TextButton(onClick = { showAboutDialog = false }) { Text("Close") } }
        )
    }
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onChanged: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium)
        Switch(checked = checked, onCheckedChange = onChanged)
    }
}
