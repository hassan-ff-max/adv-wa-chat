package com.example.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.automirrored.rounded.VolumeOff
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.ImageUtils
import com.example.data.StatusUpdate
import com.example.data.TimeFormatter
import com.example.data.UiState
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.EmptyStateView
import com.example.ui.components.ErrorStateView
import com.example.ui.components.LoadingStateView
import com.example.ui.components.SmartMediaImage
import com.example.ui.components.UserAvatar
import com.example.ui.theme.StatusUnreadRing
import kotlinx.coroutines.launch

private val statusSwatches = listOf(
    "#0B3D2E" to Color(0xFF0B3D2E),
    "#128C7E" to Color(0xFF128C7E),
    "#1D4ED8" to Color(0xFF1D4ED8),
    "#7C3AED" to Color(0xFF7C3AED),
    "#BE185D" to Color(0xFFBE185D),
    "#B45309" to Color(0xFFB45309)
)

@Composable
fun UpdatesScreen(
    viewModel: MainViewModel,
    me: UserProfile,
    onOpenChat: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val statusesState by viewModel.statuses.collectAsStateWithLifecycle()

    var showTextComposer by remember { mutableStateOf(false) }
    var viewingStatus by remember { mutableStateOf<StatusUpdate?>(null) }

    val photoStatusPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                ImageUtils.encodeUriToDataUri(context, uri, maxDimension = 720, maxBytes = 180_000)
                    .onSuccess { encoded ->
                        viewModel.socialRepository.postStatus(
                            me = me,
                            type = "image",
                            text = "",
                            mediaUrl = encoded
                        ).onSuccess { viewModel.notifyUser("Photo status shared for 24h") }
                            .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Failed to post status") }
                    }
                    .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Unable to read image") }
            }
        }
    }

    Scaffold(
        floatingActionButton = {
            Column(
                horizontalAlignment = Alignment.End,
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                FloatingActionButton(
                    onClick = { showTextComposer = true },
                    containerColor = MaterialTheme.colorScheme.secondaryContainer,
                    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
                    modifier = Modifier.size(48.dp).testTag("add_text_status_fab")
                ) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Add text status")
                }
                FloatingActionButton(
                    onClick = {
                        photoStatusPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                    },
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                    modifier = Modifier.testTag("add_photo_status_fab")
                ) {
                    Icon(Icons.Rounded.PhotoCamera, contentDescription = "Add photo status")
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            // My Status Header Card
            Surface(
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                shape = RoundedCornerShape(18.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 10.dp)
                    .clickable { showTextComposer = true }
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box {
                        UserAvatar(photoUrl = me.photoUrl, displayName = me.displayName, size = 54.dp)
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .size(22.dp)
                        ) {
                            Icon(
                                Icons.Rounded.Add,
                                contentDescription = "Add status",
                                tint = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.padding(3.dp)
                            )
                        }
                    }
                    Spacer(Modifier.width(14.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("My Status", style = MaterialTheme.typography.titleMedium)
                        Text(
                            "Tap to share a 24-hour text or photo update",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            when (val state = statusesState) {
                is UiState.Loading -> LoadingStateView("Loading updates...")
                is UiState.Error -> ErrorStateView(state.message)
                is UiState.Success -> {
                    val myStatuses = state.data.filter { it.userId == me.userId }
                    val otherStatuses = state.data.filter { it.userId != me.userId }

                    if (myStatuses.isEmpty() && otherStatuses.isEmpty()) {
                        EmptyStateView(
                            icon = Icons.Rounded.PhotoCamera,
                            title = "No recent updates",
                            subtitle = "Status updates expire automatically after 24 hours. Share your first update above!",
                            actionLabel = "Post Text Status",
                            onAction = { showTextComposer = true }
                        )
                    } else {
                        LazyColumn(contentPadding = PaddingValues(bottom = 96.dp)) {
                            if (myStatuses.isNotEmpty()) {
                                item {
                                    Text(
                                        text = "MY UPDATES (${myStatuses.size})",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                                    )
                                }
                                items(myStatuses, key = { it.id }) { status ->
                                    StatusListRow(status = status, isMine = true, onClick = { viewingStatus = status })
                                }
                                item { HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp)) }
                            }

                            if (otherStatuses.isNotEmpty()) {
                                item {
                                    Text(
                                        text = "RECENT UPDATES",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                                    )
                                }
                                items(otherStatuses, key = { it.id }) { status ->
                                    StatusListRow(status = status, isMine = false, onClick = { viewingStatus = status })
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showTextComposer) {
        var text by remember { mutableStateOf("") }
        var selectedHex by remember { mutableStateOf(statusSwatches.first().first) }
        AlertDialog(
            onDismissRequest = { showTextComposer = false },
            title = { Text("New Text Status") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedTextField(
                        value = text,
                        onValueChange = { text = it },
                        label = { Text("What's on your mind?") },
                        maxLines = 4,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        statusSwatches.forEach { (hex, color) ->
                            Surface(
                                shape = CircleShape,
                                color = color,
                                border = if (selectedHex == hex) androidx.compose.foundation.BorderStroke(2.5.dp, Color.White) else null,
                                modifier = Modifier
                                    .size(32.dp)
                                    .clickable { selectedHex = hex }
                            ) {}
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        viewModel.socialRepository.postStatus(
                            me = me,
                            type = "text",
                            text = text,
                            backgroundColorHex = selectedHex
                        ).onSuccess {
                            showTextComposer = false
                            viewModel.notifyUser("Status posted")
                        }.onFailure { viewModel.notifyUser(it.localizedMessage ?: "Failed") }
                    }
                }) { Text("Post") }
            },
            dismissButton = { TextButton(onClick = { showTextComposer = false }) { Text("Cancel") } }
        )
    }

    viewingStatus?.let { status ->
        StatusViewerDialog(
            status = status,
            me = me,
            viewModel = viewModel,
            onDismiss = { viewingStatus = null },
            onReplyToChat = { chatId ->
                viewingStatus = null
                onOpenChat(chatId)
            }
        )
    }
}

@Composable
private fun StatusListRow(status: StatusUpdate, isMine: Boolean, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        UserAvatar(
            photoUrl = status.userPhotoUrl,
            displayName = status.displayName,
            size = 52.dp,
            ringColor = StatusUnreadRing
        )
        Spacer(Modifier.width(14.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = if (isMine) "My Status" else status.displayName,
                style = MaterialTheme.typography.titleMedium
            )
            Text(
                text = "${TimeFormatter.formatRelative(status.createdAt)} · ${
                    if (status.type == "image") "Photo update" else status.text.take(40)
                }",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1
            )
        }
        if (isMine) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.Visibility, contentDescription = "Views", modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(status.viewCount.toString(), style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
private fun StatusViewerDialog(
    status: StatusUpdate,
    me: UserProfile,
    viewModel: MainViewModel,
    onDismiss: () -> Unit,
    onReplyToChat: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val isMine = status.userId == me.userId
    val views by viewModel.observeStatusViews(status.id, status.userId)
        .collectAsStateWithLifecycle(initialValue = emptyList())
    var replyText by remember { mutableStateOf("") }
    var showViewersSheet by remember { mutableStateOf(false) }

    LaunchedEffect(status.id) {
        if (!isMine) {
            viewModel.socialRepository.recordStatusView(status, me)
        }
    }

    val bgColor = remember(status.backgroundColorHex) {
        try {
            Color(android.graphics.Color.parseColor(status.backgroundColorHex))
        } catch (_: Exception) {
            Color(0xFF0B3D2E)
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(if (status.type == "image") Color.Black else bgColor)
        ) {
            if (status.type == "image" && status.mediaUrl.isNotBlank()) {
                SmartMediaImage(
                    mediaUrl = status.mediaUrl,
                    contentDescription = "Status photo",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(32.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = status.text,
                        style = MaterialTheme.typography.displaySmall,
                        color = Color.White,
                        textAlign = TextAlign.Center
                    )
                }
            }

            // Top Header
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color.Black.copy(alpha = 0.45f))
                    .padding(horizontal = 12.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                UserAvatar(photoUrl = status.userPhotoUrl, displayName = status.displayName, size = 40.dp)
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(status.displayName, color = Color.White, fontWeight = FontWeight.Bold)
                    Text(TimeFormatter.formatRelative(status.createdAt), color = Color.White.copy(alpha = 0.75f), style = MaterialTheme.typography.labelSmall)
                }
                if (isMine) {
                    IconButton(onClick = { showViewersSheet = !showViewersSheet }) {
                        Icon(Icons.Rounded.Visibility, contentDescription = "Viewers", tint = Color.White)
                    }
                    IconButton(onClick = {
                        scope.launch {
                            viewModel.socialRepository.deleteStatus(status.id)
                            onDismiss()
                        }
                    }) {
                        Icon(Icons.Rounded.Delete, contentDescription = "Delete status", tint = Color.White)
                    }
                } else {
                    IconButton(onClick = {
                        scope.launch {
                            viewModel.socialRepository.muteStatus(status)
                            viewModel.notifyUser("Muted updates from ${status.displayName}")
                            onDismiss()
                        }
                    }) {
                        Icon(Icons.AutoMirrored.Rounded.VolumeOff, contentDescription = "Mute status", tint = Color.White)
                    }
                }
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Rounded.Close, contentDescription = "Close", tint = Color.White)
                }
            }

            // Bottom Actions (Reply + React or Viewers list)
            Column(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .background(Color.Black.copy(alpha = 0.65f))
                    .padding(14.dp)
            ) {
                if (isMine && showViewersSheet) {
                    Text("Viewed by ${views.size} user(s)", color = Color.White, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.height(6.dp))
                    views.take(6).forEach { v ->
                        Text(
                            text = "• ${v.viewerName} (${TimeFormatter.formatRelative(v.createdAt)})",
                            color = Color.White.copy(alpha = 0.85f),
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                } else if (!isMine) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        listOf("❤️", "🔥", "😂", "👍", "😮").forEach { emoji ->
                            Surface(
                                shape = CircleShape,
                                color = Color.White.copy(alpha = 0.16f),
                                modifier = Modifier.clickable {
                                    scope.launch {
                                        viewModel.socialRepository.reactToStatus(status, emoji)
                                        viewModel.notifyUser("Reacted $emoji")
                                    }
                                }
                            ) {
                                Text(emoji, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = replyText,
                            onValueChange = { replyText = it },
                            placeholder = { Text("Reply to ${status.displayName}...", color = Color.White.copy(alpha = 0.7f)) },
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        Spacer(Modifier.width(8.dp))
                        IconButton(onClick = {
                            if (replyText.isNotBlank()) {
                                scope.launch {
                                    val ownerProfile = viewModel.userRepository.getUserProfile(status.userId)
                                    if (ownerProfile != null) {
                                        viewModel.chatRepository.openOrCreateChat(me, ownerProfile)
                                            .onSuccess { cid ->
                                                val targetChat = com.example.data.Chat(
                                                    id = cid,
                                                    memberUids = listOf(me.userId, ownerProfile.userId).sorted()
                                                )
                                                viewModel.chatRepository.sendMessage(
                                                    chat = targetChat,
                                                    senderName = me.displayName,
                                                    text = "Replied to status: $replyText"
                                                )
                                                onReplyToChat(cid)
                                            }
                                    }
                                }
                            }
                        }) {
                            Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Send reply", tint = Color.White)
                        }
                    }
                }
            }
        }
    }
}
