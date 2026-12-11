package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Chat
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.Diversity3
import androidx.compose.material.icons.outlined.DonutLarge
import androidx.compose.material.icons.outlined.PersonSearch
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.Diversity3
import androidx.compose.material.icons.rounded.DonutLarge
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.PersonSearch
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.example.data.AppSettingsPrefs
import com.example.data.AuthManager
import com.example.data.ChatRepository
import com.example.data.PreferencesManager
import com.example.data.SocialRepository
import com.example.data.ThemeMode
import com.example.data.UiState
import com.example.data.UserProfile
import com.example.data.UserRepository
import com.example.data.authStateFlow
import com.example.ui.MainViewModel
import com.example.ui.components.ErrorStateView
import com.example.ui.components.LoadingStateView
import com.example.ui.components.UserAvatar
import com.example.ui.screens.AdminDashboardScreen
import com.example.ui.screens.AuthScreen
import com.example.ui.screens.BannedAccountScreen
import com.example.ui.screens.ChannelDetailScreen
import com.example.ui.screens.ChannelsScreen
import com.example.ui.screens.ChatDetailScreen
import com.example.ui.screens.ChatsTabScreen
import com.example.ui.screens.CommunitiesScreen
import com.example.ui.screens.DiscoverScreen
import com.example.ui.screens.GroupDetailScreen
import com.example.ui.screens.ProfileAndSettingsScreen
import com.example.ui.screens.UpdatesScreen
import com.example.ui.theme.HassanChatTheme
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val context = LocalContext.current
            val prefsManager = remember(context) { PreferencesManager(context.applicationContext) }
            val appPrefs by prefsManager.settingsFlow.collectAsStateWithLifecycle(initialValue = AppSettingsPrefs())
            val isDark = when (appPrefs.themeMode) {
                ThemeMode.SYSTEM -> isSystemInDarkTheme()
                ThemeMode.LIGHT -> false
                ThemeMode.DARK -> true
            }

            HassanChatTheme(darkTheme = isDark) {
                AppContent(
                    prefsManager = prefsManager,
                    appPrefs = appPrefs,
                    isDark = isDark
                )
            }
        }
    }
}

private data class HomeTab(
    val label: String,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector
)

private val homeTabs = listOf(
    HomeTab("Chats", Icons.AutoMirrored.Rounded.Chat, Icons.AutoMirrored.Outlined.Chat),
    HomeTab("Updates", Icons.Rounded.DonutLarge, Icons.Outlined.DonutLarge),
    HomeTab("Communities", Icons.Rounded.Diversity3, Icons.Outlined.Diversity3),
    HomeTab("Channels", Icons.Rounded.Campaign, Icons.Outlined.Campaign),
    HomeTab("Discover", Icons.Rounded.PersonSearch, Icons.Outlined.PersonSearch)
)

@Composable
private fun AppContent(
    prefsManager: PreferencesManager,
    appPrefs: AppSettingsPrefs,
    isDark: Boolean
) {
    val auth = Firebase.auth
    val currentUser by auth.authStateFlow().collectAsStateWithLifecycle(initialValue = auth.currentUser)

    val user = currentUser
    if (user == null) {
        AuthScreen(onAuthSuccess = { /* AuthStateListener updates currentUser automatically */ })
    } else {
        key(user.uid) {
            AuthenticatedWorkspace(
                currentUserId = user.uid,
                prefsManager = prefsManager,
                appPrefs = appPrefs,
                isDark = isDark
            )
        }
    }
}

@Composable
private fun AuthenticatedWorkspace(
    currentUserId: String,
    prefsManager: PreferencesManager,
    appPrefs: AppSettingsPrefs,
    isDark: Boolean
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    val viewModel: MainViewModel = viewModel(
        key = currentUserId,
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY])
                val dbId = app.getString(R.string.firestore_database_id)
                val db = FirebaseFirestore.getInstance(dbId)
                MainViewModel(
                    userRepository = UserRepository(db),
                    chatRepository = ChatRepository(db),
                    socialRepository = SocialRepository(db),
                    currentUserId = currentUserId
                )
            }
        }
    )

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, currentUserId) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> viewModel.setOnline(true)
                Lifecycle.Event.ON_STOP -> viewModel.setOnline(false)
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val profileState by viewModel.myProfile.collectAsStateWithLifecycle()
    val bootstrapError by viewModel.bootstrapError.collectAsStateWithLifecycle()
    val isAdmin by viewModel.isAdmin.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(viewModel) {
        viewModel.events.collect { message ->
            snackbarHostState.showSnackbar(message)
        }
    }

    when (val pState = profileState) {
        is UiState.Loading -> {
            LoadingStateView("Setting up Hassan X Chat...")
        }
        is UiState.Error -> {
            ErrorStateView(pState.message)
        }
        is UiState.Success -> {
            val profile = pState.data
            if (profile == null) {
                if (bootstrapError != null) {
                    ErrorStateView(bootstrapError!!)
                } else {
                    LoadingStateView("Creating your profile...")
                }
            } else if (profile.accountStatus != "active") {
                BannedAccountScreen(
                    status = profile.accountStatus,
                    onSignOut = { AuthManager.signOut(credentialManager, scope) }
                )
            } else {
                HassanChatNavHost(
                    viewModel = viewModel,
                    me = profile,
                    isAdmin = isAdmin,
                    prefsManager = prefsManager,
                    appPrefs = appPrefs,
                    isDark = isDark,
                    snackbarHostState = snackbarHostState
                )
            }
        }
    }
}

@Composable
private fun HassanChatNavHost(
    viewModel: MainViewModel,
    me: UserProfile,
    isAdmin: Boolean,
    prefsManager: PreferencesManager,
    appPrefs: AppSettingsPrefs,
    isDark: Boolean,
    snackbarHostState: SnackbarHostState
) {
    val navController = rememberNavController()
    var selectedTab by rememberSaveable { mutableIntStateOf(0) }

    Box(modifier = Modifier.fillMaxSize()) {
        NavHost(
            navController = navController,
            startDestination = "home"
        ) {
            composable("home") {
                HomeShellScreen(
                    viewModel = viewModel,
                    me = me,
                    isAdmin = isAdmin,
                    selectedTab = selectedTab,
                    onSelectTab = { selectedTab = it },
                    isDark = isDark,
                    onToggleTheme = {
                        val next = if (isDark) ThemeMode.LIGHT else ThemeMode.DARK
                        viewModel.setOnline(true)
                        // handled via coroutine in HomeShellScreen
                        next
                    },
                    prefsManager = prefsManager,
                    onOpenChat = { cid -> navController.navigate("chat/$cid") },
                    onOpenGroup = { gid -> navController.navigate("group/$gid") },
                    onOpenChannel = { chId -> navController.navigate("channel/$chId") },
                    onOpenProfileSettings = { navController.navigate("profile_settings") },
                    onOpenAdminPanel = { navController.navigate("admin_dashboard") }
                )
            }
            composable(
                route = "chat/{chatId}",
                arguments = listOf(navArgument("chatId") { type = NavType.StringType })
            ) { entry ->
                val chatId = entry.arguments?.getString("chatId").orEmpty()
                ChatDetailScreen(
                    chatId = chatId,
                    viewModel = viewModel,
                    me = me,
                    onBack = { navController.popBackStack() }
                )
            }
            composable(
                route = "group/{groupId}",
                arguments = listOf(navArgument("groupId") { type = NavType.StringType })
            ) { entry ->
                val groupId = entry.arguments?.getString("groupId").orEmpty()
                GroupDetailScreen(
                    groupId = groupId,
                    viewModel = viewModel,
                    me = me,
                    onBack = { navController.popBackStack() }
                )
            }
            composable(
                route = "channel/{channelId}",
                arguments = listOf(navArgument("channelId") { type = NavType.StringType })
            ) { entry ->
                val channelId = entry.arguments?.getString("channelId").orEmpty()
                ChannelDetailScreen(
                    channelId = channelId,
                    viewModel = viewModel,
                    me = me,
                    onBack = { navController.popBackStack() }
                )
            }
            composable("profile_settings") {
                ProfileAndSettingsScreen(
                    viewModel = viewModel,
                    me = me,
                    prefsManager = prefsManager,
                    appPrefs = appPrefs,
                    isAdmin = isAdmin,
                    onOpenAdminPanel = { navController.navigate("admin_dashboard") },
                    onBack = { navController.popBackStack() }
                )
            }
            composable("admin_dashboard") {
                if (isAdmin) {
                    AdminDashboardScreen(
                        viewModel = viewModel,
                        me = me,
                        onBack = { navController.popBackStack() }
                    )
                } else {
                    ErrorStateView("Administrator privileges required.")
                }
            }
        }

        SnackbarHost(
            hostState = snackbarHostState,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 84.dp)
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun HomeShellScreen(
    viewModel: MainViewModel,
    me: UserProfile,
    isAdmin: Boolean,
    selectedTab: Int,
    onSelectTab: (Int) -> Unit,
    isDark: Boolean,
    onToggleTheme: () -> ThemeMode,
    prefsManager: PreferencesManager,
    onOpenChat: (String) -> Unit,
    onOpenGroup: (String) -> Unit,
    onOpenChannel: (String) -> Unit,
    onOpenProfileSettings: () -> Unit,
    onOpenAdminPanel: () -> Unit
) {
    val scope = rememberCoroutineScope()

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val useNavRail = maxWidth >= 700.dp

        Row(modifier = Modifier.fillMaxSize()) {
            if (useNavRail) {
                NavigationRail(
                    containerColor = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxHeight()
                ) {
                    Spacer(Modifier.size(12.dp))
                    homeTabs.forEachIndexed { index, tab ->
                        NavigationRailItem(
                            selected = selectedTab == index,
                            onClick = { onSelectTab(index) },
                            icon = {
                                Icon(
                                    if (selectedTab == index) tab.selectedIcon else tab.unselectedIcon,
                                    contentDescription = tab.label
                                )
                            },
                            label = { Text(tab.label) }
                        )
                    }
                }
            }

            Scaffold(
                contentWindowInsets = WindowInsets(0, 0, 0, 0),
                topBar = {
                    TopAppBar(
                        colors = TopAppBarDefaults.topAppBarColors(
                            containerColor = MaterialTheme.colorScheme.surface
                        ),
                        title = {
                            Column {
                                Text(
                                    text = "HASSAN X CHAT",
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    text = "@${me.username}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        },
                        actions = {
                            if (isAdmin) {
                                IconButton(
                                    onClick = onOpenAdminPanel,
                                    modifier = Modifier.testTag("top_admin_button")
                                ) {
                                    Icon(
                                        Icons.Rounded.AdminPanelSettings,
                                        contentDescription = "Admin Dashboard",
                                        tint = MaterialTheme.colorScheme.primary
                                    )
                                }
                            }
                            IconButton(
                                onClick = {
                                    val next = onToggleTheme()
                                    scope.launch { prefsManager.setThemeMode(next) }
                                }
                            ) {
                                Icon(
                                    if (isDark) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                    contentDescription = "Toggle theme"
                                )
                            }
                            Surface(
                                shape = RoundedCornerShape(50),
                                modifier = Modifier
                                    .padding(end = 12.dp)
                                    .clickable(onClick = onOpenProfileSettings)
                                    .testTag("profile_avatar_button")
                            ) {
                                UserAvatar(
                                    photoUrl = me.photoUrl,
                                    displayName = me.displayName,
                                    size = 38.dp,
                                    online = true
                                )
                            }
                        }
                    )
                },
                bottomBar = {
                    if (!useNavRail) {
                        NavigationBar(
                            containerColor = MaterialTheme.colorScheme.surface
                        ) {
                            homeTabs.forEachIndexed { index, tab ->
                                NavigationBarItem(
                                    selected = selectedTab == index,
                                    onClick = { onSelectTab(index) },
                                    icon = {
                                        Icon(
                                            if (selectedTab == index) tab.selectedIcon else tab.unselectedIcon,
                                            contentDescription = tab.label
                                        )
                                    },
                                    label = { Text(tab.label, maxLines = 1) },
                                    modifier = Modifier.testTag("nav_tab_${tab.label.lowercase()}")
                                )
                            }
                        }
                    }
                }
            ) { innerPadding ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                ) {
                    when (selectedTab) {
                        0 -> ChatsTabScreen(
                            viewModel = viewModel,
                            me = me,
                            onOpenChat = onOpenChat,
                            onOpenGroup = onOpenGroup,
                            onOpenFindUser = { onSelectTab(4) }
                        )
                        1 -> UpdatesScreen(
                            viewModel = viewModel,
                            me = me,
                            onOpenChat = onOpenChat
                        )
                        2 -> CommunitiesScreen(
                            viewModel = viewModel,
                            me = me,
                            onOpenGroup = onOpenGroup
                        )
                        3 -> ChannelsScreen(
                            viewModel = viewModel,
                            me = me,
                            onOpenChannel = onOpenChannel
                        )
                        else -> DiscoverScreen(
                            viewModel = viewModel,
                            me = me,
                            onOpenChat = onOpenChat,
                            onOpenGroup = onOpenGroup,
                            onOpenChannel = onOpenChannel
                        )
                    }
                }
            }
        }
    }
}
