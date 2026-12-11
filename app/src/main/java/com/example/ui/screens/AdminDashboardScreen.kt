package com.example.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.TimeFormatter
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.UserAvatar
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminDashboardScreen(
    viewModel: MainViewModel,
    me: UserProfile,
    onBack: () -> Unit
) {
    val scope = rememberCoroutineScope()
    val stats by viewModel.adminStats.collectAsStateWithLifecycle()
    val users by viewModel.adminUsers.collectAsStateWithLifecycle()
    val reports by viewModel.adminReports.collectAsStateWithLifecycle()
    val adminRoles by viewModel.adminRoles.collectAsStateWithLifecycle()
    val adminLogs by viewModel.adminLogs.collectAsStateWithLifecycle()

    var selectedTab by remember { mutableIntStateOf(0) }
    var userSearch by remember { mutableStateOf("") }
    var confirmAction by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }
    var showGrantAdminDialog by remember { mutableStateOf(false) }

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
                        Icon(Icons.Rounded.Shield, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(8.dp))
                        Text("Admin Dashboard")
                    }
                },
                actions = {
                    IconButton(onClick = { viewModel.refreshAdminStats() }) {
                        Icon(Icons.Rounded.Refresh, contentDescription = "Refresh stats")
                    }
                }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            TabRow(selectedTabIndex = selectedTab) {
                listOf("Overview", "Users", "Reports", "Audit").forEachIndexed { idx, label ->
                    Tab(
                        selected = selectedTab == idx,
                        onClick = { selectedTab = idx },
                        text = { Text(label) }
                    )
                }
            }

            when (selectedTab) {
                0 -> {
                    LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        item {
                            val s = stats
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    AdminStatCard("Total Users", (s?.totalUsers ?: users.size).toString(), Modifier.weight(1f))
                                    AdminStatCard("Active Users", (s?.activeUsers ?: users.count { it.accountStatus == "active" }).toString(), Modifier.weight(1f))
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    AdminStatCard("Restricted", (s?.bannedUsers ?: users.count { it.accountStatus != "active" }).toString(), Modifier.weight(1f))
                                    AdminStatCard("Pending Reports", (s?.pendingReports ?: reports.count { it.status == "pending" }).toString(), Modifier.weight(1f))
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    AdminStatCard("Chats", (s?.totalChats ?: 0).toString(), Modifier.weight(1f))
                                    AdminStatCard("Groups", (s?.totalGroups ?: 0).toString(), Modifier.weight(1f))
                                    AdminStatCard("Channels", (s?.totalChannels ?: 0).toString(), Modifier.weight(1f))
                                }
                            }
                        }
                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Admin Roles (${adminRoles.size})", style = MaterialTheme.typography.titleMedium)
                                Button(onClick = { showGrantAdminDialog = true }, modifier = Modifier.testTag("grant_admin_button")) {
                                    Text("Add Admin")
                                }
                            }
                        }
                        items(adminRoles, key = { it.id }) { role ->
                            Card(shape = RoundedCornerShape(14.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text(role.email, fontWeight = FontWeight.SemiBold)
                                        Text("Role: ${role.role} · UID: ${role.userId.take(8)}...", style = MaterialTheme.typography.bodySmall)
                                    }
                                    TextButton(onClick = {
                                        confirmAction = "Revoke admin access for ${role.email}?" to {
                                            scope.launch {
                                                viewModel.socialRepository.adminRevokeRole(me, role.userId)
                                                    .onSuccess { viewModel.notifyUser("Admin role revoked") }
                                            }
                                        }
                                    }) { Text("Revoke", color = MaterialTheme.colorScheme.error) }
                                }
                            }
                        }
                    }
                }

                1 -> {
                    Column(modifier = Modifier.fillMaxSize()) {
                        OutlinedTextField(
                            value = userSearch,
                            onValueChange = { userSearch = it },
                            label = { Text("Search users by username, name, or UID") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth().padding(14.dp)
                        )
                        val q = userSearch.trim().lowercase()
                        val filtered = users.filter {
                            q.isEmpty() || it.username.lowercase().contains(q) || it.displayName.lowercase().contains(q) || it.userId.lowercase().contains(q)
                        }
                        LazyColumn(
                            contentPadding = PaddingValues(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(filtered, key = { it.userId }) { u ->
                                Card(shape = RoundedCornerShape(16.dp)) {
                                    Column(modifier = Modifier.padding(14.dp)) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            UserAvatar(photoUrl = u.photoUrl, displayName = u.displayName, size = 44.dp, online = u.online)
                                            Spacer(Modifier.width(10.dp))
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(u.displayName, fontWeight = FontWeight.Bold)
                                                Text("@${u.username} · ${u.accountStatus.uppercase()}", style = MaterialTheme.typography.bodySmall)
                                                Text("Joined ${TimeFormatter.formatDateOnly(u.createdAt)}", style = MaterialTheme.typography.labelSmall)
                                            }
                                        }
                                        if (u.userId != me.userId) {
                                            Spacer(Modifier.height(10.dp))
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                if (u.accountStatus != "active") {
                                                    AssistChip(onClick = {
                                                        confirmAction = "Activate @${u.username}?" to {
                                                            scope.launch {
                                                                viewModel.socialRepository.adminSetUserAccountStatus(me, u, "active")
                                                                viewModel.refreshAdminStats()
                                                            }
                                                        }
                                                    }, label = { Text("Unban / Activate") })
                                                } else {
                                                    AssistChip(onClick = {
                                                        confirmAction = "Suspend @${u.username}?" to {
                                                            scope.launch {
                                                                viewModel.socialRepository.adminSetUserAccountStatus(me, u, "suspended")
                                                                viewModel.refreshAdminStats()
                                                            }
                                                        }
                                                    }, label = { Text("Suspend") })
                                                    AssistChip(onClick = {
                                                        confirmAction = "Ban @${u.username} permanently?" to {
                                                            scope.launch {
                                                                viewModel.socialRepository.adminSetUserAccountStatus(me, u, "banned")
                                                                viewModel.refreshAdminStats()
                                                            }
                                                        }
                                                    }, label = { Text("Ban") })
                                                }
                                                AssistChip(onClick = {
                                                    confirmAction = "Delete user @${u.username}? This cannot be undone." to {
                                                        scope.launch {
                                                            viewModel.socialRepository.adminDeleteUser(me, u)
                                                            viewModel.refreshAdminStats()
                                                        }
                                                    }
                                                }, label = { Text("Delete", color = MaterialTheme.colorScheme.error) })
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                2 -> {
                    LazyColumn(
                        contentPadding = PaddingValues(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(reports, key = { it.id }) { rep ->
                            Card(shape = RoundedCornerShape(16.dp)) {
                                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Text("${rep.targetType.uppercase()} REPORT · ${rep.status.uppercase()}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    Text("Reason: ${rep.reason}")
                                    if (rep.details.isNotBlank()) Text(rep.details, style = MaterialTheme.typography.bodySmall)
                                    Text("Target: ${rep.targetId}", style = MaterialTheme.typography.labelSmall)
                                    if (rep.status == "pending") {
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Button(onClick = {
                                                scope.launch {
                                                    viewModel.socialRepository.adminResolveReport(me, rep, "resolved")
                                                    viewModel.refreshAdminStats()
                                                }
                                            }) { Text("Resolve") }
                                            OutlinedButton(onClick = {
                                                scope.launch {
                                                    viewModel.socialRepository.adminResolveReport(me, rep, "dismissed")
                                                    viewModel.refreshAdminStats()
                                                }
                                            }) { Text("Dismiss") }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                else -> {
                    LazyColumn(
                        contentPadding = PaddingValues(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(adminLogs, key = { it.id }) { log ->
                            Card(shape = RoundedCornerShape(14.dp)) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text("${log.action} · ${log.actorName}", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
                                    Text(log.details, style = MaterialTheme.typography.bodySmall)
                                    Text(TimeFormatter.formatFull(log.createdAt), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    confirmAction?.let { (message, action) ->
        AlertDialog(
            onDismissRequest = { confirmAction = null },
            title = { Text("Confirm Admin Action") },
            text = { Text(message) },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                    onClick = { action(); confirmAction = null }
                ) { Text("Confirm") }
            },
            dismissButton = { TextButton(onClick = { confirmAction = null }) { Text("Cancel") } }
        )
    }

    if (showGrantAdminDialog) {
        var targetUid by remember { mutableStateOf("") }
        var targetEmail by remember { mutableStateOf("") }
        var selectedRole by remember { mutableStateOf("moderator") }
        AlertDialog(
            onDismissRequest = { showGrantAdminDialog = false },
            title = { Text("Grant Admin Privileges") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = targetUid, onValueChange = { targetUid = it }, label = { Text("User UID") }, singleLine = true)
                    OutlinedTextField(value = targetEmail, onValueChange = { targetEmail = it }, label = { Text("User Google Email") }, singleLine = true)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("moderator", "super_admin").forEach { role ->
                            FilterChip(selected = selectedRole == role, onClick = { selectedRole = role }, label = { Text(role) })
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        viewModel.socialRepository.adminGrantRole(me, targetUid.trim(), targetEmail.trim(), selectedRole)
                            .onSuccess {
                                viewModel.notifyUser("Admin role granted")
                                showGrantAdminDialog = false
                            }
                            .onFailure { viewModel.notifyUser(it.localizedMessage ?: "Failed") }
                    }
                }) { Text("Grant") }
            },
            dismissButton = { TextButton(onClick = { showGrantAdminDialog = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun AdminStatCard(title: String, value: String, modifier: Modifier = Modifier) {
    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(value, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.height(2.dp))
            Text(title, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
