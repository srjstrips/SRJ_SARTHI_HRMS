import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { PaperProvider, MD3LightTheme } from "react-native-paper";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { AuthProvider, useAuth } from "./auth/AuthContext";

// Auth screens
import LoginScreen from "./screens/LoginScreen";
import SignupScreen from "./screens/SignupScreen";
import ForgotPasswordScreen from "./screens/ForgotPasswordScreen";

// Tab screens
import HomeScreen from "./screens/HomeScreen";
import AttendanceScreen from "./screens/AttendanceScreen";
import ProfileScreen from "./screens/ProfileScreen";

// Stack screens
import LeavesScreen from "./screens/leaves/LeavesScreen";
import ApplyLeaveScreen from "./screens/leaves/ApplyLeaveScreen";
import TasksScreen from "./screens/tasks/TasksScreen";
import TaskDetailScreen from "./screens/tasks/TaskDetailScreen";
import NoticesScreen from "./screens/notices/NoticesScreen";
import NoticeDetailScreen from "./screens/notices/NoticeDetailScreen";
import KaizenScreen from "./screens/kaizen/KaizenScreen";
import KaizenSubmitScreen from "./screens/kaizen/KaizenSubmitScreen";
import ChecklistScreen from "./screens/checklist/ChecklistScreen";
import KraScreen from "./screens/KraScreen";
import ComplaintsScreen from "./screens/ComplaintsScreen";
import ReportsScreen from "./screens/ReportsScreen";
import EmployeesScreen from "./screens/EmployeesScreen";
import ProjectsScreen from "./screens/ProjectsScreen";
import SopsScreen from "./screens/SopsScreen";
import TrainingScreen from "./screens/TrainingScreen";
import ChatScreen from "./screens/ChatScreen";
import SecurityScreen from "./screens/SecurityScreen";
import PendingSignupsScreen from "./screens/PendingSignupsScreen";

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: "#1d4ed8",
    secondary: "#64748b",
    background: "#f5f5f5",
  },
};

const HEADER = {
  headerStyle: { backgroundColor: "#1d4ed8" },
  headerTintColor: "#fff",
  headerTitleStyle: { fontWeight: "600" as const },
};

// Bottom tab navigator
function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...HEADER,
        tabBarActiveTintColor: "#1d4ed8",
        tabBarInactiveTintColor: "#9ca3af",
        tabBarStyle: { paddingBottom: 4 },
        tabBarIcon: ({ focused, color, size }) => {
          const icons: Record<string, { active: any; inactive: any }> = {
            Home: { active: "home", inactive: "home-outline" },
            Attendance: { active: "time", inactive: "time-outline" },
            Profile: { active: "person", inactive: "person-outline" },
          };
          const icon = icons[route.name];
          return <Ionicons name={focused ? icon?.active : icon?.inactive} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: "Dashboard" }} />
      <Tab.Screen name="Attendance" component={AttendanceScreen} options={{ title: "Attendance" }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: "My Profile" }} />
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
        </>
      ) : (
        // App stack — MainTabs is root
        <>
          <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Leaves" component={LeavesScreen} options={{ title: "My Leaves" }} />
          <Stack.Screen name="ApplyLeave" component={ApplyLeaveScreen} options={{ title: "Apply for Leave" }} />
          <Stack.Screen name="Tasks" component={TasksScreen} options={{ title: "My Tasks" }} />
          <Stack.Screen name="TaskDetail" component={TaskDetailScreen} options={{ title: "Task Details" }} />
          <Stack.Screen name="Notices" component={NoticesScreen} options={{ title: "Notices" }} />
          <Stack.Screen name="NoticeDetail" component={NoticeDetailScreen} options={{ title: "Notice" }} />
          <Stack.Screen name="Kaizen" component={KaizenScreen} options={{ title: "Kaizen" }} />
          <Stack.Screen name="KaizenSubmit" component={KaizenSubmitScreen} options={{ title: "Submit Kaizen" }} />
          <Stack.Screen name="Checklist" component={ChecklistScreen} options={{ title: "Daily Checklist" }} />
          <Stack.Screen name="KRA" component={KraScreen} options={{ title: "My KRA" }} />
          <Stack.Screen name="Complaints" component={ComplaintsScreen} options={{ title: "Complaints" }} />
          <Stack.Screen name="Reports" component={ReportsScreen} options={{ title: "Reports" }} />
          <Stack.Screen name="Employees" component={EmployeesScreen} options={{ title: "Employees" }} />
          <Stack.Screen name="Projects" component={ProjectsScreen} options={{ title: "Projects" }} />
          <Stack.Screen name="SOPs" component={SopsScreen} options={{ title: "SOPs" }} />
          <Stack.Screen name="Training" component={TrainingScreen} options={{ title: "Training" }} />
          <Stack.Screen name="Chat" component={ChatScreen} options={{ title: "Chat" }} />
          <Stack.Screen name="Security" component={SecurityScreen} options={{ title: "Security Logs" }} />
          <Stack.Screen name="PendingSignups" component={PendingSignupsScreen} options={{ title: "Pending Signups" }} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <AuthProvider>
          <NavigationContainer>
            <AppNavigator />
            <StatusBar style="light" />
          </NavigationContainer>
        </AuthProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
