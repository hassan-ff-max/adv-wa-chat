package com.example.ui.screens

import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.AttachFile
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PushPin
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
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
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.Chat
import com.example.data.ChatMessage
import com.example.data.ImageUtils
import com.example.data.TimeFormatter
import com.example.data.UiState
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.LoadingStateView
import com.example.ui.components.SmartMediaImage
import com.example.ui.components.UserAvatar
import com.example.ui.theme.ReadReceiptBlue
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatDetailScreen(
    chatId: String,
    viewModel: MainViewModel,
    me: UserProfile,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val chat by viewModel.observeChat(chatId).collectAsStateWithLifecycle(initialValue = null)
    var messageLimit by remember { mutableLongStateOf(80L) }
    val messages by viewModel.observeChatMessages(chatId, messageLimit).collectAsStateWithLifecycle(initialValue = emptyList())
    val allChatsState by viewModel.chats.collectAsStateWithLifecycle()

    val partnerUid = chat?.memberUids?.firstOrNull { it != me.userId } ?: ""
    var partnerProfile by remember { mutableStateOf<UserProfile?>(null) }

    LaunchedEffect(partnerUid) {
        if (partnerUid.isNotBlank()) {
            partnerProfile = viewModel.userRepository.getUserProfile(partnerUid)
        }
    }

    LaunchedEffect(chat?.id, messages.size) {
        val currentChat = chat ?: return@LaunchedEffect
        viewModel.chatRepository.markChatRead(currentChat, messages)
    }

    var inputText by remember { mutableStateOf("") }
    var replyTarget by remember { mutableStateOf<ChatMessage?>(null) }
    var editingTarget by remember { mutableStateOf<ChatMessage?>(null) }
    var selectedMessage by remember { mutableStateOf<ChatMessage?>(null) }
    var forwardMessage by remember { mutableStateOf<ChatMessage?>(null) }
    var showMenu by remember { mutableStateOf(false) }
    var showSearchBar by remember { mutableStateOf(false) }
    var chatSearchQuery by remember { mutableStateOf("") }
    var showReportDialog by remember { mutableStateOf(false) }
    var showQuickEmoji by remember { mutableStateOf(false) }

    val listState = rememberLazyListState()
    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty() && chatSearchQuery.isBlank()) {
            listState.animateScrollToItem(messages.lastIndex)
        }
    }

    // Clear typing status on exit
    DisposableEffect(chatId) {
        onDispose {
            chat?.let { c -> scope.launch { viewModel.chatRepository.setTyping(c, false) } }
        }
    }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        val c = chat ?: return@rememberLauncherForActivityResult
        if (uri != null) {
            scope.launch {
                ImageUtils.encodeUriToDataUri(context, uri, maxDimension = 720, maxBytes = 190_000)
                    .onSuccess { encoded ->
                        viewModel.chatRepository.sendMessage(
                            chat = c,
                            senderName = me.displayName,
                            type = "image",
                            text = inputText,
                            mediaUrl = encoded,
                            replyTo = replyTarget
                        ).onSuccess {
                            inputText = ""
                            replyTarget = null
                        }.onFailure {
                            viewModel.notifyUser(it.localizedMessage ?: "Failed to send photo")
                        }
                    }
                    .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Image error") }
            }
        }
    }

    val documentPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        val c = chat ?: return@rememberLauncherForActivityResult
        if (uri != null) {
            scope.launch {
                var fileName = "Attachment"
                context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0 && cursor.moveToFirst()) fileName = cursor.getString(idx)
                }
                viewModel.chatRepository.sendMessage(
                    chat = c,
                    senderName = me.displayName,
                    type = "document",
                    text = "Shared document: $fileName",
                    fileName = fileName,
                    replyTo = replyTarget
                ).onSuccess { replyTarget = null }
                    .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Failed to share file") }
            }
        }
    }

    val partnerName = partnerProfile?.displayName
        ?: chat?.memberNames?.get(partnerUid)
        ?: "Conversation"
    val partnerPhoto = partnerProfile?.photoUrl ?: chat?.memberPhotos?.get(partnerUid)
    val isPartnerTyping = partnerUid.isNotBlank() && chat?.typingUids?.contains(partnerUid) == true
    val subtitleText = when {
        isPartnerTyping -> "typing..."
        partnerProfile?.online == true -> "Online"
        partnerProfile?.showLastSeen == true && partnerProfile?.lastSeenAt != null ->
            "Last seen ${TimeFormatter.formatRelative(partnerProfile?.lastSeenAt)}"
        else -> "@${partnerProfile?.username ?: "member"}"
    }

    Scaffold(
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface),
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
                    }
                },
                title = {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        UserAvatar(
                            photoUrl = partnerPhoto,
                            displayName = partnerName,
                            size = 38.dp,
                            online = partnerProfile?.online == true
                        )
                        Spacer(Modifier.width(10.dp))
                        Column {
                            Text(
                                text = partnerName,
                                style = MaterialTheme.typography.titleMedium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = subtitleText,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (isPartnerTyping) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                },
                actions = {
                    IconButton(onClick = { showSearchBar = !showSearchBar }) {
                        Icon(Icons.Rounded.Search, contentDescription = "Search conversation")
                    }
                    Box {
                        IconButton(onClick = { showMenu = true }) {
                            Icon(Icons.Rounded.MoreVert, contentDescription = "Chat options")
                        }
                        DropdownMenu(expanded = showMenu, onDismissRequest = { showMenu = false }) {
                            val currentChat = chat
                            if (currentChat != null) {
                                DropdownMenuItem(
                                    text = { Text(if (me.userId in currentChat.mutedBy) "Unmute Chat" else "Mute Chat") },
                                    onClick = {
                                        showMenu = false
                                        scope.launch { viewModel.chatRepository.toggleMute(currentChat) }
                                    }
                                )
                                DropdownMenuItem(
                                    text = { Text(if (me.userId in currentChat.archivedBy) "Unarchive Chat" else "Archive Chat") },
                                    onClick = {
                                        showMenu = false
                                        scope.launch { viewModel.chatRepository.toggleArchive(currentChat) }
                                    }
                                )
                                DropdownMenuItem(
                                    text = { Text("Clear Chat for Me") },
                                    onClick = {
                                        showMenu = false
                                        scope.launch {
                                            viewModel.chatRepository.clearChatForMe(chatId, messages)
                                            viewModel.notifyUser("Chat cleared")
                                        }
                                    }
                                )
                            }
                            if (partnerProfile != null) {
                                DropdownMenuItem(
                                    text = { Text("Block User") },
                                    onClick = {
                                        showMenu = false
                                        scope.launch {
                                            viewModel.userRepository.blockUser(partnerProfile!!)
                                                .onSuccess {
                                                    viewModel.notifyUser("Blocked ${partnerProfile!!.displayName}")
                                                    onBack()
                                                }
                                        }
                                    }
                                )
                                DropdownMenuItem(
                                    text = { Text("Report User") },
                                    onClick = {
                                        showMenu = false
                                        showReportDialog = true
                                    }
                                )
                            }
                        }
                    }
                }
            )
        }
    ) { innerPadding ->
        val currentChat = chat
        if (currentChat == null) {
            LoadingStateView("Opening chat...", modifier = Modifier.padding(innerPadding))
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .imePadding()
        ) {
            if (showSearchBar) {
                OutlinedTextField(
                    value = chatSearchQuery,
                    onValueChange = { chatSearchQuery = it },
                    placeholder = { Text("Search messages in this chat...") },
                    singleLine = true,
                    trailingIcon = {
                        IconButton(onClick = { chatSearchQuery = ""; showSearchBar = false }) {
                            Icon(Icons.Rounded.Close, contentDescription = "Close search")
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 6.dp)
                )
            }

            if (currentChat.pinnedMessageText.isNotBlank()) {
                Surface(
                    color = MaterialTheme.colorScheme.secondaryContainer,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            Icons.Rounded.PushPin,
                            contentDescription = "Pinned",
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = currentChat.pinnedMessageText,
                            style = MaterialTheme.typography.bodySmall,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            val visibleMessages = remember(messages, chatSearchQuery) {
                if (chatSearchQuery.isBlank()) messages
                else messages.filter { it.text.contains(chatSearchQuery, ignoreCase = true) }
            }

            LazyColumn(
                state = listState,
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                if (messages.size >= messageLimit) {
                    item {
                        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                            TextButton(onClick = { messageLimit += 60L }) {
                                Text("Load older messages")
                            }
                        }
                    }
                }
                items(visibleMessages, key = { it.id }) { msg ->
                    MessageBubble(
                        message = msg,
                        isMine = msg.senderId == me.userId,
                        partnerUid = partnerUid,
                        onLongPressOrClick = { selectedMessage = msg }
                    )
                }
            }

            // Reply or Edit Banner
            if (replyTarget != null || editingTarget != null) {
                Surface(
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (editingTarget != null) "Editing message" else "Replying to ${replyTarget?.senderName}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                text = editingTarget?.text ?: replyTarget?.text ?: "",
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        IconButton(onClick = { replyTarget = null; editingTarget = null; inputText = "" }) {
                            Icon(Icons.Rounded.Close, contentDescription = "Cancel")
                        }
                    }
                }
            }

            if (showQuickEmoji) {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(listOf("😀", "❤️", "😂", "🔥", "👍", "🙏", "🎉", "😮", "😎", "👏")) { emoji ->
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier.clickable { inputText += emoji }
                        ) {
                            Text(emoji, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                        }
                    }
                }
            }

            // Composer
            Surface(
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 3.dp,
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.Bottom
                ) {
                    IconButton(onClick = { showQuickEmoji = !showQuickEmoji }) {
                        Text("😊", style = MaterialTheme.typography.titleLarge)
                    }
                    OutlinedTextField(
                        value = inputText,
                        onValueChange = {
                            inputText = it
                            scope.launch { viewModel.chatRepository.setTyping(currentChat, it.isNotBlank()) }
                        },
                        placeholder = { Text("Message...") },
                        maxLines = 4,
                        shape = RoundedCornerShape(24.dp),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("chat_message_input")
                    )
                    IconButton(onClick = {
                        photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                    }) {
                        Icon(Icons.Rounded.Image, contentDescription = "Attach photo")
                    }
                    IconButton(onClick = { documentPicker.launch(arrayOf("*/*")) }) {
                        Icon(Icons.Rounded.AttachFile, contentDescription = "Attach document")
                    }
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier
                            .size(48.dp)
                            .clickable {
                                val textToSend = inputText
                                val editing = editingTarget
                                scope.launch {
                                    if (editing != null) {
                                        viewModel.chatRepository.editMessage(chatId, editing, textToSend)
                                            .onSuccess {
                                                inputText = ""
                                                editingTarget = null
                                            }
                                            .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Edit failed") }
                                    } else {
                                        viewModel.chatRepository.sendMessage(
                                            chat = currentChat,
                                            senderName = me.displayName,
                                            type = "text",
                                            text = textToSend,
                                            replyTo = replyTarget
                                        ).onSuccess {
                                            inputText = ""
                                            replyTarget = null
                                        }.onFailure { viewModel.notifyUser(it.localizedMessage ?: "Send failed") }
                                    }
                                }
                            }
                            .testTag("send_message_button")
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.AutoMirrored.Rounded.Send,
                                contentDescription = "Send",
                                tint = MaterialTheme.colorScheme.onPrimary
                            )
                        }
                    }
                }
            }
        }
    }

    // Message Action Dialog
    selectedMessage?.let { msg ->
        AlertDialog(
            onDismissRequest = { selectedMessage = null },
            title = { Text("Message Actions") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("👍", "❤️", "😂", "🔥", "😮").forEach { emoji ->
                            Surface(
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                modifier = Modifier.clickable {
                                    scope.launch { viewModel.chatRepository.toggleReaction(chatId, msg, emoji) }
                                    selectedMessage = null
                                }
                            ) {
                                Text(emoji, modifier = Modifier.padding(8.dp))
                            }
                        }
                    }
                    TextButton(onClick = { replyTarget = msg; selectedMessage = null }) { Text("Reply") }
                    TextButton(onClick = { forwardMessage = msg; selectedMessage = null }) { Text("Forward") }
                    TextButton(onClick = {
                        scope.launch { viewModel.chatRepository.pinMessage(chatId, msg) }
                        selectedMessage = null
                    }) { Text(if (msg.pinned) "Unpin Message" else "Pin Message") }
                    if (msg.senderId == me.userId && !msg.deletedForEveryone && msg.type == "text") {
                        TextButton(onClick = {
                            editingTarget = msg
                            inputText = msg.text
                            selectedMessage = null
                        }) { Text("Edit Message") }
                    }
                    TextButton(onClick = {
                        scope.launch { viewModel.chatRepository.deleteMessageForMe(chatId, msg) }
                        selectedMessage = null
                    }) { Text("Delete for Me") }
                    if (msg.senderId == me.userId && !msg.deletedForEveryone) {
                        TextButton(onClick = {
                            scope.launch {
                                viewModel.chatRepository.deleteMessageForEveryone(chatId, msg)
                                    .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Cannot delete") }
                            }
                            selectedMessage = null
                        }) { Text("Delete for Everyone", color = MaterialTheme.colorScheme.error) }
                    }
                    if (msg.senderId != me.userId) {
                        TextButton(onClick = {
                            scope.launch {
                                viewModel.userRepository.submitReport(msg.id, "message", "Abusive message", msg.text)
                                    .onSuccess { viewModel.notifyUser("Message reported") }
                            }
                            selectedMessage = null
                        }) { Text("Report Message", color = MaterialTheme.colorScheme.error) }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { selectedMessage = null }) { Text("Close") } }
        )
    }

    // Forward Message Dialog
    forwardMessage?.let { msg ->
        val chatsList = (allChatsState as? UiState.Success)?.data.orEmpty().filter { it.id != chatId }
        AlertDialog(
            onDismissRequest = { forwardMessage = null },
            title = { Text("Forward to Chat") },
            text = {
                if (chatsList.isEmpty()) {
                    Text("No other active conversations to forward to.")
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        chatsList.take(8).forEach { targetChat ->
                            val oUid = targetChat.memberUids.firstOrNull { it != me.userId } ?: ""
                            val oName = targetChat.memberNames[oUid] ?: "Chat"
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        scope.launch {
                                            viewModel.chatRepository.sendMessage(
                                                chat = targetChat,
                                                senderName = me.displayName,
                                                type = msg.type,
                                                text = msg.text,
                                                mediaUrl = msg.mediaUrl.takeIf { it.isNotBlank() },
                                                fileName = msg.fileName.takeIf { it.isNotBlank() },
                                                forwarded = true
                                            ).onSuccess { viewModel.notifyUser("Forwarded to $oName") }
                                        }
                                        forwardMessage = null
                                    }
                            ) {
                                Text(oName, modifier = Modifier.padding(12.dp), fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { forwardMessage = null }) { Text("Cancel") } }
        )
    }

    if (showReportDialog && partnerProfile != null) {
        var reason by remember { mutableStateOf("Spam or harassment") }
        AlertDialog(
            onDismissRequest = { showReportDialog = false },
            title = { Text("Report ${partnerProfile!!.displayName}") },
            text = {
                OutlinedTextField(
                    value = reason,
                    onValueChange = { reason = it },
                    label = { Text("Reason") },
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    scope.launch {
                        viewModel.userRepository.submitReport(partnerProfile!!.userId, "user", reason, "Reported from private chat")
                            .onSuccess { viewModel.notifyUser("Report submitted to moderators") }
                    }
                    showReportDialog = false
                }) { Text("Submit") }
            },
            dismissButton = { TextButton(onClick = { showReportDialog = false }) { Text("Cancel") } }
        )
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun MessageBubble(
    message: ChatMessage,
    isMine: Boolean,
    partnerUid: String,
    onLongPressOrClick: () -> Unit
) {
    val bg = if (isMine) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant
    val fg = if (isMine) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface
    val isRead = partnerUid.isNotBlank() && partnerUid in message.readByUids

    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = if (isMine) Alignment.End else Alignment.Start
    ) {
        Surface(
            color = bg,
            shape = RoundedCornerShape(
                topStart = 18.dp,
                topEnd = 18.dp,
                bottomStart = if (isMine) 18.dp else 4.dp,
                bottomEnd = if (isMine) 4.dp else 18.dp
            ),
            modifier = Modifier
                .widthIn(max = 310.dp)
                .combinedClickable(onClick = onLongPressOrClick, onLongClick = onLongPressOrClick)
        ) {
            Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                if (message.forwarded) {
                    Text(
                        text = "Forwarded",
                        style = MaterialTheme.typography.labelSmall,
                        fontStyle = FontStyle.Italic,
                        color = fg.copy(alpha = 0.7f)
                    )
                }
                if (message.replyToText.isNotBlank()) {
                    Surface(
                        color = Color.Black.copy(alpha = 0.14f),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = 6.dp)
                    ) {
                        Column(modifier = Modifier.padding(8.dp)) {
                            Text(
                                text = message.replyToSender.ifBlank { "Reply" },
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = message.replyToText,
                                style = MaterialTheme.typography.bodySmall,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
                if (message.type == "image" && message.mediaUrl.isNotBlank() && !message.deletedForEveryone) {
                    SmartMediaImage(
                        mediaUrl = message.mediaUrl,
                        contentDescription = "Shared photo",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(190.dp)
                            .clip(RoundedCornerShape(12.dp))
                    )
                    Spacer(Modifier.height(6.dp))
                }
                if (message.type == "document" && !message.deletedForEveryone) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(bottom = 4.dp)
                    ) {
                        Icon(Icons.Rounded.Description, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(6.dp))
                        Text(message.fileName.ifBlank { "Document" }, fontWeight = FontWeight.SemiBold, color = fg)
                    }
                }
                if (message.text.isNotBlank()) {
                    Text(
                        text = message.text,
                        style = MaterialTheme.typography.bodyLarge,
                        color = if (message.deletedForEveryone) fg.copy(alpha = 0.6f) else fg,
                        fontStyle = if (message.deletedForEveryone) FontStyle.Italic else FontStyle.Normal
                    )
                }
                Spacer(Modifier.height(3.dp))
                Row(
                    modifier = Modifier.align(Alignment.End),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    if (message.pinned) {
                        Icon(Icons.Rounded.PushPin, contentDescription = "Pinned", modifier = Modifier.size(12.dp), tint = fg.copy(alpha = 0.7f))
                    }
                    if (message.edited && !message.deletedForEveryone) {
                        Text("edited", style = MaterialTheme.typography.labelSmall, color = fg.copy(alpha = 0.65f))
                    }
                    Text(
                        text = TimeFormatter.formatShort(message.createdAt),
                        style = MaterialTheme.typography.labelSmall,
                        color = fg.copy(alpha = 0.7f)
                    )
                    if (isMine) {
                        Icon(
                            imageVector = Icons.Rounded.DoneAll,
                            contentDescription = if (isRead) "Read" else "Delivered",
                            tint = if (isRead) ReadReceiptBlue else fg.copy(alpha = 0.65f),
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
            }
        }
        if (message.reactions.isNotEmpty()) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 2.dp,
                modifier = Modifier.padding(top = 2.dp)
            ) {
                Text(
                    text = message.reactions.values.joinToString(" "),
                    style = MaterialTheme.typography.labelSmall,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                )
            }
        }
    }
}
