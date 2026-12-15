import { useEffect } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { PaperProvider, MD3LightTheme } from "react-native-paper";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "./auth/AuthContext";

// Auth screens
import LoginScreen from "./screens/LoginScreen";
import SignupScreen from "./screens/SignupScreen";

// App screens
import HomeScreen from "./screens/HomeScreen";
import LeavesScreen from "./screens/leaves/LeavesScreen";
import ApplyLeaveScreen from "./screens/leaves/ApplyLeaveScreen";
import TasksScreen from "./screens/tasks/TasksScreen";
import TaskDetailScreen from "./screens/tasks/TaskDetailScreen";
import NoticesScreen from "./screens/notices/NoticesScreen";
import NoticeDetailScreen from "./screens/notices/NoticeDetailScreen";
import KaizenScreen from "./screens/kaizen/KaizenScreen";
import KaizenSubmitScreen from "./screens/kaizen/KaizenSubmitScreen";
import ChecklistScreen from "./screens/checklist/ChecklistScreen";

const Stack = createNativeStackNavigator();

const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: "#2563eb",
    secondary: "#64748b",
  },
};

function AppNavigator() {
  const { user, loading } = useAuth();

  if (loading) return null;

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: "#1d4ed8" },
        headerTintColor: "#fff",
        headerTitleStyle: { fontWeight: "600" },
      }}
    >
      {user == null ? (
        // Auth stack
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Signup" component={SignupScreen} options={{ title: "Create Account" }} />
        </>
      ) : (
        // App stack
        <>
          <Stack.Screen name="Main" component={HomeScreen} options={{ title: "Sarthi HRMS", headerLeft: () => null }} />
          <Stack.Screen name="Leaves" component={LeavesScreen} options={{ title: "My Leaves" }} />
          <Stack.Screen name="ApplyLeave" component={ApplyLeaveScreen} options={{ title: "Apply for Leave" }} />
          <Stack.Screen name="Tasks" component={TasksScreen} options={{ title: "My Tasks" }} />
          <Stack.Screen name="TaskDetail" component={TaskDetailScreen} options={{ title: "Task Details" }} />
          <Stack.Screen name="Notices" component={NoticesScreen} options={{ title: "Notices" }} />
          <Stack.Screen name="NoticeDetail" component={NoticeDetailScreen} options={{ title: "Notice" }} />
          <Stack.Screen name="Kaizen" component={KaizenScreen} options={{ title: "Kaizen" }} />
          <Stack.Screen name="KaizenSubmit" component={KaizenSubmitScreen} options={{ title: "Submit Kaizen" }} />
          <Stack.Screen name="Checklist" component={ChecklistScreen} options={{ title: "Daily Checklist" }} />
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
