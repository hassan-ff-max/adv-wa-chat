package com.example.ui.screens

import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ExitToApp
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.AttachFile
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.GroupMessage
import com.example.data.ImageUtils
import com.example.data.TimeFormatter
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.LoadingStateView
import com.example.ui.components.SmartMediaImage
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GroupDetailScreen(
    groupId: String,
    viewModel: MainViewModel,
    me: UserProfile,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val group by viewModel.observeGroup(groupId).collectAsStateWithLifecycle(initialValue = null)
    val messages by viewModel.observeGroupMessages(groupId).collectAsStateWithLifecycle(initialValue = emptyList())

    var inputText by remember { mutableStateOf("") }
    var replyTarget by remember { mutableStateOf<GroupMessage?>(null) }
    var selectedMsg by remember { mutableStateOf<GroupMessage?>(null) }
    var showSettingsDialog by remember { mutableStateOf(false) }
    var showAddMemberDialog by remember { mutableStateOf(false) }

    val listState = rememberLazyListState()
    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.lastIndex)
    }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        val grp = group ?: return@rememberLauncherForActivityResult
        if (uri != null) {
            scope.launch {
                ImageUtils.encodeUriToDataUri(context, uri, maxDimension = 720, maxBytes = 190_000)
                    .onSuccess { encoded ->
                        viewModel.socialRepository.sendGroupMessage(
                            group = grp,
                            senderName = me.displayName,
                            type = "image",
                            text = inputText,
                            mediaUrl = encoded,
                            replyTo = replyTarget
                        ).onSuccess {
                            inputText = ""
                            replyTarget = null
                        }.onFailure { viewModel.notifyUser(it.localizedMessage ?: "Failed") }
                    }
            }
        }
    }

    val documentPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        val grp = group ?: return@rememberLauncherForActivityResult
        if (uri != null) {
            scope.launch {
                var fileName = "Document"
                context.contentResolver.query(uri, null, null, null, null)?.use { c ->
                    val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0 && c.moveToFirst()) fileName = c.getString(idx)
                }
                viewModel.socialRepository.sendGroupMessage(
                    group = grp,
                    senderName = me.displayName,
                    type = "document",
                    text = "Shared $fileName",
                    fileName = fileName,
                    replyTo = replyTarget
                ).onSuccess { replyTarget = null }
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.primaryContainer,
                            modifier = Modifier.size(38.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Rounded.Groups, contentDescription = null, tint = MaterialTheme.colorScheme.onPrimaryContainer)
                            }
                        }
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text(group?.name ?: "Group", style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${group?.memberCount ?: 0} members", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                },
                actions = {
                    val grp = group
                    if (grp != null && me.userId in grp.adminUids) {
                        IconButton(onClick = { showAddMemberDialog = true }) {
                            Icon(Icons.Rounded.PersonAdd, contentDescription = "Add member")
                        }
                    }
                    if (grp != null) {
                        IconButton(onClick = { showSettingsDialog = true }) {
                            Icon(Icons.Rounded.Settings, contentDescription = "Group settings")
                        }
                    }
                }
            )
        }
    ) { innerPadding ->
        val currentGroup = group
        if (currentGroup == null) {
            LoadingStateView("Loading group...", modifier = Modifier.padding(innerPadding))
            return@Scaffold
        }

        val canSend = !currentGroup.onlyAdminsCanMessage || me.userId in currentGroup.adminUids

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .imePadding()
        ) {
            LazyColumn(
                state = listState,
                contentPadding = PaddingValues(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                items(messages, key = { it.id }) { msg ->
                    val isMine = msg.senderId == me.userId
                    val bg = if (isMine) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = if (isMine) Alignment.End else Alignment.Start
                    ) {
                        Surface(
                            color = bg,
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier
                                .widthIn(max = 310.dp)
                                .clickable { selectedMsg = msg }
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                if (!isMine) {
                                    Text(msg.senderName, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                                }
                                if (msg.replyToText.isNotBlank()) {
                                    Surface(color = Color.Black.copy(alpha = 0.14f), shape = RoundedCornerShape(8.dp)) {
                                        Text(msg.replyToText, style = MaterialTheme.typography.bodySmall, maxLines = 1, modifier = Modifier.padding(6.dp))
                                    }
                                    Spacer(Modifier.height(4.dp))
                                }
                                if (msg.type == "image" && msg.mediaUrl.isNotBlank()) {
                                    SmartMediaImage(
                                        mediaUrl = msg.mediaUrl,
                                        contentDescription = "Group image",
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(180.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                    )
                                    Spacer(Modifier.height(4.dp))
                                }
                                if (msg.type == "document") {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Rounded.Description, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text(msg.fileName.ifBlank { "Document" }, fontWeight = FontWeight.SemiBold)
                                    }
                                }
                                if (msg.text.isNotBlank()) Text(msg.text, style = MaterialTheme.typography.bodyLarge)
                                Text(
                                    text = TimeFormatter.formatShort(msg.createdAt),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.align(Alignment.End)
                                )
                            }
                        }
                        if (msg.reactions.isNotEmpty()) {
                            Text(msg.reactions.values.joinToString(" "), style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }

            if (replyTarget != null) {
                Surface(color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
                    Row(modifier = Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Replying to ${replyTarget?.senderName}: ${replyTarget?.text}", maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                        IconButton(onClick = { replyTarget = null }) { Icon(Icons.Rounded.Close, contentDescription = "Cancel reply") }
                    }
                }
            }

            if (!canSend) {
                Surface(color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth().navigationBarsPadding()) {
                    Text(
                        text = "Only group administrators can send messages in this group.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(14.dp)
                    )
                }
            } else {
                Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 3.dp, modifier = Modifier.fillMaxWidth().navigationBarsPadding()) {
                    Row(modifier = Modifier.padding(8.dp), verticalAlignment = Alignment.Bottom) {
                        OutlinedTextField(
                            value = inputText,
                            onValueChange = { inputText = it },
                            placeholder = { Text("Message group...") },
                            maxLines = 4,
                            shape = RoundedCornerShape(24.dp),
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(onClick = { photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }) {
                            Icon(Icons.Rounded.Image, contentDescription = "Attach photo")
                        }
                        IconButton(onClick = { documentPicker.launch(arrayOf("*/*")) }) {
                            Icon(Icons.Rounded.AttachFile, contentDescription = "Attach file")
                        }
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(48.dp).clickable {
                                val text = inputText
                                scope.launch {
                                    viewModel.socialRepository.sendGroupMessage(
                                        group = currentGroup,
                                        senderName = me.displayName,
                                        text = text,
                                        replyTo = replyTarget
                                    ).onSuccess {
                                        inputText = ""
                                        replyTarget = null
                                    }.onFailure { viewModel.notifyUser(it.localizedMessage ?: "Send failed") }
                                }
                            }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.AutoMirrored.Rounded.Send, contentDescription = "Send", tint = MaterialTheme.colorScheme.onPrimary)
                            }
                        }
                    }
                }
            }
        }
    }

    selectedMsg?.let { msg ->
        AlertDialog(
            onDismissRequest = { selectedMsg = null },
            title = { Text("Message") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("👍", "❤️", "😂", "🔥").forEach { emoji ->
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                modifier = Modifier.clickable {
                                    scope.launch { viewModel.socialRepository.toggleGroupReaction(groupId, msg, emoji) }
                                    selectedMsg = null
                                }
                            ) { Text(emoji, modifier = Modifier.padding(8.dp)) }
                        }
                    }
                    TextButton(onClick = { replyTarget = msg; selectedMsg = null }) { Text("Reply") }
                }
            },
            confirmButton = { TextButton(onClick = { selectedMsg = null }) { Text("Close") } }
        )
    }

    if (showAddMemberDialog && group != null) {
        var username by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { showAddMemberDialog = false },
            title = { Text("Add Member by @username") },
            text = {
                OutlinedTextField(
                    value = username,
                    onValueChange = { username = it },
                    label = { Text("Exact @username") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        viewModel.socialRepository.addGroupMemberByUsername(group!!, username, viewModel.userRepository)
                            .onSuccess {
                                viewModel.notifyUser("Added @$username")
                                showAddMemberDialog = false
                            }
                            .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Not found") }
                    }
                }) { Text("Add") }
            },
            dismissButton = { TextButton(onClick = { showAddMemberDialog = false }) { Text("Cancel") } }
        )
    }

    if (showSettingsDialog && group != null) {
        val grp = group!!
        val isAdmin = me.userId in grp.adminUids
        val isOwner = me.userId == grp.ownerId
        var editName by remember(grp.name) { mutableStateOf(grp.name) }
        var editDesc by remember(grp.description) { mutableStateOf(grp.description) }
        var onlyAdmins by remember(grp.onlyAdminsCanMessage) { mutableStateOf(grp.onlyAdminsCanMessage) }

        AlertDialog(
            onDismissRequest = { showSettingsDialog = false },
            title = { Text("Group Settings & Members") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = editName,
                        onValueChange = { editName = it },
                        enabled = isAdmin,
                        label = { Text("Group Name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = editDesc,
                        onValueChange = { editDesc = it },
                        enabled = isAdmin,
                        label = { Text("Description") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (isAdmin) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Only admins can message", style = MaterialTheme.typography.bodyMedium)
                            Switch(checked = onlyAdmins, onCheckedChange = { onlyAdmins = it })
                        }
                    }
                    Text("Members (${grp.memberUids.size}):", style = MaterialTheme.typography.labelMedium)
                    grp.memberUids.take(6).forEach { uid ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = if (uid == grp.ownerId) "Owner (${uid.take(6)}...)" else if (uid in grp.adminUids) "Admin (${uid.take(6)}...)" else "Member (${uid.take(6)}...)",
                                style = MaterialTheme.typography.bodySmall
                            )
                            if (isAdmin && uid != grp.ownerId && uid != me.userId) {
                                TextButton(onClick = {
                                    scope.launch { viewModel.socialRepository.removeOrLeaveGroup(grp, uid) }
                                }) { Text("Remove", color = MaterialTheme.colorScheme.error) }
                            }
                        }
                    }
                    if (!isOwner) {
                        TextButton(onClick = {
                            scope.launch {
                                viewModel.socialRepository.removeOrLeaveGroup(grp, me.userId)
                                    .onSuccess { showSettingsDialog = false; onBack() }
                            }
                        }) {
                            Icon(Icons.AutoMirrored.Rounded.ExitToApp, contentDescription = null, tint = MaterialTheme.colorScheme.error)
                            Spacer(Modifier.width(6.dp))
                            Text("Leave Group", color = MaterialTheme.colorScheme.error)
                        }
                    } else {
                        TextButton(onClick = {
                            scope.launch {
                                viewModel.socialRepository.deleteGroup(grp)
                                    .onSuccess { showSettingsDialog = false; onBack() }
                            }
                        }) {
                            Icon(Icons.Rounded.Delete, contentDescription = null, tint = MaterialTheme.colorScheme.error)
                            Spacer(Modifier.width(6.dp))
                            Text("Delete Group", color = MaterialTheme.colorScheme.error)
                        }
                    }
                }
            },
            confirmButton = {
                if (isAdmin) {
                    Button(onClick = {
                        scope.launch {
                            viewModel.socialRepository.updateGroupSettings(grp, editName, editDesc, onlyAdmins)
                                .onSuccess { viewModel.notifyUser("Group updated"); showSettingsDialog = false }
                        }
                    }) { Text("Save") }
                } else {
                    TextButton(onClick = { showSettingsDialog = false }) { Text("Close") }
                }
            },
            dismissButton = { if (isAdmin) TextButton(onClick = { showSettingsDialog = false }) { Text("Cancel") } }
        )
    }
}
