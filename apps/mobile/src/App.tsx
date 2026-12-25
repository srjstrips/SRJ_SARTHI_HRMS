import { Platform, View, Text, TextInput } from "react-native";
import { useFonts, Inter_400Regular, Inter_700Bold } from "@expo-google-fonts/inter";
import { C, FONT } from "./theme";
import MoreScreen from "./screens/MoreScreen";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { PaperProvider, MD3LightTheme } from "react-native-paper";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { AuthProvider, useAuth } from "./auth/AuthContext";

// Auth screens
import LoginScreen from "./screens/LoginScreen";
import SignupScreen from "./screens/SignupScreen";
import ForgotPasswordScreen from "./screens/ForgotPasswordScreen";
import ForgotUsernameScreen from "./screens/ForgotUsernameScreen";

// Tab screens
import HomeScreen from "./screens/HomeScreen";
import ProfileScreen from "./screens/ProfileScreen";

// Stack screens
import LeavesScreen from "./screens/leaves/LeavesScreen";
import ApplyLeaveScreen from "./screens/leaves/ApplyLeaveScreen";
import TasksScreen from "./screens/tasks/TasksScreen";
import TaskDetailScreen from "./screens/tasks/TaskDetailScreen";
import NewTaskScreen from "./screens/tasks/NewTaskScreen";
import EmployeeDetailScreen from "./screens/EmployeeDetailScreen";
import NoticeNewScreen from "./screens/notices/NoticeNewScreen";
import NoticesScreen from "./screens/notices/NoticesScreen";
import NoticeDetailScreen from "./screens/notices/NoticeDetailScreen";
import KaizenScreen from "./screens/kaizen/KaizenScreen";
import KaizenSubmitScreen from "./screens/kaizen/KaizenSubmitScreen";
import KaizenDetailScreen from "./screens/kaizen/KaizenDetailScreen";
import ChecklistScreen from "./screens/checklist/ChecklistScreen";
import ChecklistNewScreen from "./screens/checklist/ChecklistNewScreen";
import KraScreen from "./screens/KraScreen";
import KraHub from "./screens/kra/KraHub";
import ComplaintsScreen from "./screens/ComplaintsScreen";
import ReportsScreen from "./screens/ReportsScreen";
import EmployeesScreen from "./screens/EmployeesScreen";
import ProjectsScreen from "./screens/ProjectsScreen";
import ProjectDetailScreen from "./screens/ProjectDetailScreen";
import LeaveBalancesScreen from "./screens/leaves/LeaveBalancesScreen";
import MastersScreen from "./screens/admin/MastersScreen";
import AssignmentsScreen from "./screens/admin/AssignmentsScreen";
import SopsScreen from "./screens/SopsScreen";
import SopNewScreen from "./screens/sop/SopNewScreen";
import SopDetailScreen from "./screens/sop/SopDetailScreen";
import TrainingScreen from "./screens/TrainingScreen";
import ChatScreen from "./screens/ChatScreen";
import SecurityScreen from "./screens/SecurityScreen";
import PendingSignupsScreen from "./screens/PendingSignupsScreen";
import SignupApproversScreen from "./screens/admin/SignupApproversScreen";
import LeaveApproversScreen from "./screens/admin/LeaveApproversScreen";
import ChatAdminScreen from "./screens/admin/ChatAdminScreen";
import FilesScreen from "./screens/FilesScreen";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const BRAND = "#C2410C";

const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: BRAND,
    secondary: "#64748b",
    background: "#FBF8F3",
    primaryContainer: "#FFF1E6",
    onPrimaryContainer: "#C2410C",
    secondaryContainer: "#FFF1E6",
    onSecondaryContainer: "#C2410C",
    surfaceVariant: "#FBF8F3",
    outline: "#CBD5E1",
    elevation: { ...MD3LightTheme.colors.elevation, level1: "#FFFFFF", level2: "#FFFFFF", level3: "#FFFFFF" },
  },
};

const HEADER = {
  headerStyle: { backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E7E1D8" },
  headerTintColor: "#1C1917",
  headerTitleStyle: { fontWeight: "700" as const, color: "#1C1917" },
  headerShadowVisible: false,
};

// Bottom tab navigator
function MainTabs() {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...HEADER,
        headerShown: false,
        sceneStyle: Platform.OS === "web" || route.name === "Home" ? undefined : { paddingTop: 40 },
        tabBarActiveTintColor: C.primaryDark,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { height: 72 + insets.bottom, paddingTop: 6, paddingBottom: 8 + insets.bottom, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: C.border },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: "600", marginTop: 2 },
        // Icon pill is 32px tall; give it that room so the label below is not pushed out of the bar.
        tabBarIconStyle: { width: 56, height: 32 },
        tabBarItemStyle: { paddingVertical: 0 },
        tabBarIcon: ({ focused, color }) => {
          const icons: Record<string, { active: any; inactive: any }> = {
            Home: { active: "home", inactive: "home-outline" },
            LeavesTab: { active: "calendar", inactive: "calendar-outline" },
            ExploreTab: { active: "compass", inactive: "compass-outline" },
            TasksTab: { active: "checkbox", inactive: "checkbox-outline" },
            More: { active: "menu", inactive: "menu-outline" },
          };
          const icon = icons[route.name];
          return (
            <View style={{ width: 56, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: focused ? C.tintStrong : "transparent" }}>
              <Ionicons name={focused ? icon?.active : icon?.inactive} size={24} color={color} />
            </View>
          );
        },
      })}
    >
      {/* Home renders its own full header (logo + avatar), so hide the native tab header here */}
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: "Home", tabBarLabel: "Home" }} />
      <Tab.Screen name="LeavesTab" component={LeavesScreen} options={{ title: "Leave", tabBarLabel: "Leave" }} />
      <Tab.Screen name="ExploreTab" component={NoticesScreen} options={{ title: "Explore", tabBarLabel: "Explore" }} />
      <Tab.Screen name="TasksTab" component={TasksScreen} options={{ title: "Tasks", tabBarLabel: "Tasks" }} />
      <Tab.Screen name="More" component={MoreScreen} options={{ title: "More", tabBarLabel: "More" }} />
    </Tab.Navigator>
  );
}

function AppNavigator() {
  const { user, loading } = useAuth();
  if (loading) return null;

  return (
    <Stack.Navigator screenOptions={HEADER}>
      {user == null ? (
        // Auth stack
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Signup" component={SignupScreen} options={{ headerShown: false }} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ headerShown: false }} />
          <Stack.Screen name="ForgotUsername" component={ForgotUsernameScreen} options={{ headerShown: false }} />
        </>
      ) : (
        // App stack — MainTabs is root
        <>
          <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Leaves" component={LeavesScreen} options={{ title: "My Leaves" }} />
          <Stack.Screen name="ApplyLeave" component={ApplyLeaveScreen} options={{ title: "Apply for Leave" }} />
          <Stack.Screen name="Tasks" component={TasksScreen} options={{ title: "My Tasks" }} />
          <Stack.Screen name="TaskDetail" component={TaskDetailScreen} options={{ title: "Task Details" }} />
          <Stack.Screen name="NewTask" component={NewTaskScreen} options={{ title: "New Task" }} />
          <Stack.Screen name="Notices" component={NoticesScreen} options={{ title: "Explore", headerShown: false }} />
          <Stack.Screen name="NoticeDetail" component={NoticeDetailScreen} options={{ title: "Post" }} />
          <Stack.Screen name="NoticeNew" component={NoticeNewScreen} options={{ title: "New post" }} />
          <Stack.Screen name="Kaizen" component={KaizenScreen} options={{ title: "Kaizen" }} />
          <Stack.Screen name="KaizenSubmit" component={KaizenSubmitScreen} options={{ title: "Submit Kaizen" }} />
          <Stack.Screen name="KaizenDetail" component={KaizenDetailScreen} options={{ title: "Kaizen" }} />
          <Stack.Screen name="Checklist" component={ChecklistScreen} options={{ title: "Daily Checklist" }} />
          <Stack.Screen name="ChecklistNew" component={ChecklistNewScreen} options={{ title: "New checklist" }} />
          <Stack.Screen name="KRA" component={KraScreen} options={{ title: "My KRA" }} />
          <Stack.Screen name="KraHub" component={KraHub} options={{ title: "KRA Team & Insights" }} />
          <Stack.Screen name="Complaints" component={ComplaintsScreen} options={{ title: "Complaints" }} />
          <Stack.Screen name="Reports" component={ReportsScreen} options={{ title: "Reports" }} />
          <Stack.Screen name="Employees" component={EmployeesScreen} options={{ title: "Employees" }} />
          <Stack.Screen name="EmployeeDetail" component={EmployeeDetailScreen} options={{ title: "Employee" }} />
          <Stack.Screen name="Projects" component={ProjectsScreen} options={{ title: "Projects" }} />
          <Stack.Screen name="ProjectDetail" component={ProjectDetailScreen} options={{ title: "Project" }} />
          <Stack.Screen name="LeaveBalances" component={LeaveBalancesScreen} options={{ title: "Leave balances" }} />
          <Stack.Screen name="Masters" component={MastersScreen} options={{ title: "Masters" }} />
          <Stack.Screen name="Assignments" component={AssignmentsScreen} options={{ title: "Assignments" }} />
          <Stack.Screen name="SOPs" component={SopsScreen} options={{ title: "SOPs" }} />
          <Stack.Screen name="SopNew" component={SopNewScreen} options={{ title: "New SOP" }} />
          <Stack.Screen name="SopDetail" component={SopDetailScreen} options={{ title: "SOP" }} />
          <Stack.Screen name="Training" component={TrainingScreen} options={{ title: "Training" }} />
          <Stack.Screen name="Chat" component={ChatScreen} options={{ title: "Chat" }} />
          <Stack.Screen name="Security" component={SecurityScreen} options={{ title: "Security Logs" }} />
          <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: "My profile" }} />
          <Stack.Screen name="PendingSignups" component={PendingSignupsScreen} options={{ title: "Pending Signups" }} />
          <Stack.Screen name="SignupApprovers" component={SignupApproversScreen} options={{ title: "Signup approvers" }} />
          <Stack.Screen name="LeaveApprovers" component={LeaveApproversScreen} options={{ title: "Leave approvers" }} />
          <Stack.Screen name="ChatAdmin" component={ChatAdminScreen} options={{ title: "Chat admin" }} />
          <Stack.Screen name="Files" component={FilesScreen} options={{ title: "My Files" }} />
        </>
      )}
    </Stack.Navigator>
  );
}

// Use Inter for all text. System font scaling stays ON (never set allowFontScaling={false}).
let fontApplied = false;
function applyDefaultFont() {
  if (fontApplied) return;
  fontApplied = true;
  const T: any = Text; const I: any = TextInput;
  T.defaultProps = { ...(T.defaultProps ?? {}), style: [{ fontFamily: FONT.regular }, T.defaultProps?.style] };
  I.defaultProps = { ...(I.defaultProps ?? {}), style: [{ fontFamily: FONT.regular }, I.defaultProps?.style] };
}

export default function App() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_700Bold });
  if (!fontsLoaded) return null;
  applyDefaultFont();
  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <AuthProvider>
          {/* On wide web screens keep the phone-style layout centred (max 480px). */}
          <View style={{ flex: 1, width: "100%", maxWidth: 480, alignSelf: "center" }}>
            <NavigationContainer>
              <AppNavigator />
              <StatusBar style="light" />
            </NavigationContainer>
          </View>
        </AuthProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
