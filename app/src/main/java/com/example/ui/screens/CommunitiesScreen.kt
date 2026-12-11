package com.example.ui.screens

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
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.Diversity3
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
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
import com.example.data.Community
import com.example.data.UiState
import com.example.data.UserProfile
import com.example.ui.MainViewModel
import com.example.ui.components.EmptyStateView
import kotlinx.coroutines.launch

@Composable
fun CommunitiesScreen(
    viewModel: MainViewModel,
    me: UserProfile,
    onOpenGroup: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val myCommunities by viewModel.myCommunities.collectAsStateWithLifecycle()
    val publicCommunities by viewModel.publicCommunities.collectAsStateWithLifecycle()
    val groupsState by viewModel.groups.collectAsStateWithLifecycle()
    val myGroups = (groupsState as? UiState.Success)?.data ?: emptyList()

    var showCreateDialog by remember { mutableStateOf(false) }
    var selectedCommunity by remember { mutableStateOf<Community?>(null) }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showCreateDialog = true },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier.testTag("create_community_fab")
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Create community")
            }
        }
    ) { innerPadding ->
        val merged = remember(myCommunities, publicCommunities) {
            (myCommunities + publicCommunities).distinctBy { it.id }
        }
        if (merged.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                contentAlignment = Alignment.Center
            ) {
                EmptyStateView(
                    icon = Icons.Rounded.Diversity3,
                    title = "Communities bring groups together",
                    subtitle = "Create a community for your team, campus, or club with a shared announcement board and linked groups.",
                    actionLabel = "Create Community",
                    onAction = { showCreateDialog = true }
                )
            }
        } else {
            LazyColumn(
                contentPadding = PaddingValues(16.dp, 12.dp, 16.dp, 96.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                items(merged, key = { it.id }) { comm ->
                    val isMember = me.userId in comm.memberUids
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { selectedCommunity = comm }
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = MaterialTheme.colorScheme.primaryContainer,
                                    modifier = Modifier.size(48.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(Icons.Rounded.Diversity3, contentDescription = null, tint = MaterialTheme.colorScheme.onPrimaryContainer)
                                    }
                                }
                                Spacer(Modifier.width(12.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(comm.name, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        "${comm.memberUids.size} members · ${comm.groupIds.size} linked groups",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                if (comm.ownerId != me.userId) {
                                    if (isMember) {
                                        OutlinedButton(onClick = { scope.launch { viewModel.socialRepository.toggleJoinCommunity(comm) } }) {
                                            Text("Joined")
                                        }
                                    } else {
                                        Button(onClick = { scope.launch { viewModel.socialRepository.toggleJoinCommunity(comm) } }) {
                                            Text("Join")
                                        }
                                    }
                                }
                            }
                            if (comm.announcementText.isNotBlank()) {
                                Spacer(Modifier.height(10.dp))
                                Surface(
                                    color = MaterialTheme.colorScheme.surface,
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(modifier = Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Rounded.Campaign, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Text(comm.announcementText, style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        var name by remember { mutableStateOf("") }
        var desc by remember { mutableStateOf("") }
        var announcement by remember { mutableStateOf("") }
        var error by remember { mutableStateOf<String?>(null) }

        AlertDialog(
            onDismissRequest = { showCreateDialog = false },
            title = { Text("Create Community") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Community Name") }, singleLine = true)
                    OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Description") }, maxLines = 3)
                    OutlinedTextField(value = announcement, onValueChange = { announcement = it }, label = { Text("Welcome Announcement") }, maxLines = 2)
                    if (error != null) Text(error!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = {
                Button(onClick = {
                    scope.launch {
                        viewModel.socialRepository.createCommunity(name, desc, announcement)
                            .onSuccess {
                                showCreateDialog = false
                                viewModel.notifyUser("Community created")
                            }
                            .onFailure { error = it.localizedMessage ?: "Failed" }
                    }
                }) { Text("Create") }
            },
            dismissButton = { TextButton(onClick = { showCreateDialog = false }) { Text("Cancel") } }
        )
    }

    selectedCommunity?.let { comm ->
        val isAdmin = me.userId in comm.adminUids
        var newAnnouncement by remember(comm.id) { mutableStateOf(comm.announcementText) }
        val linkedGroups = myGroups.filter { it.id in comm.groupIds || it.communityId == comm.id }
        val linkableGroups = myGroups.filter { it.id !in comm.groupIds && me.userId in it.adminUids }

        AlertDialog(
            onDismissRequest = { selectedCommunity = null },
            title = { Text(comm.name) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (comm.description.isNotBlank()) {
                        Text(comm.description, style = MaterialTheme.typography.bodyMedium)
                    }
                    if (isAdmin) {
                        OutlinedTextField(
                            value = newAnnouncement,
                            onValueChange = { newAnnouncement = it },
                            label = { Text("Announcement Board") },
                            maxLines = 3,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(onClick = {
                            scope.launch {
                                viewModel.socialRepository.postCommunityAnnouncement(comm, newAnnouncement)
                                    .onSuccess { viewModel.notifyUser("Announcement updated"); selectedCommunity = null }
                            }
                        }) { Text("Publish Announcement") }
                    }
                    Text("Linked Groups (${linkedGroups.size})", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                    linkedGroups.forEach { grp ->
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    selectedCommunity = null
                                    onOpenGroup(grp.id)
                                }
                        ) {
                            Row(modifier = Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Rounded.Groups, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(grp.name, fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                    if (isAdmin && linkableGroups.isNotEmpty()) {
                        Text("Add one of your groups:", style = MaterialTheme.typography.labelMedium)
                        linkableGroups.take(4).forEach { grp ->
                            TextButton(onClick = {
                                scope.launch {
                                    viewModel.socialRepository.linkGroupToCommunity(comm, grp.id)
                                        .onSuccess { viewModel.notifyUser("Linked ${grp.name}") }
                                }
                            }) { Text("+ Link ${grp.name}") }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { selectedCommunity = null }) { Text("Close") } }
        )
    }
}
