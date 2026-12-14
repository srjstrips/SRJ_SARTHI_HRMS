import { View, StyleSheet } from "react-native";
import { Text, Button } from "react-native-paper";
import { useAuth } from "../auth/AuthContext";

export default function HomeScreen({ navigation }: any) {
  const { user, signOut } = useAuth();
  return (
    <View style={styles.container}>
      <Text variant="headlineSmall">Welcome {user?.name}</Text>
      <Text>Role: {user?.role}</Text>
      <Button
        mode="outlined"
        onPress={async () => {
          await signOut();
          navigation.replace("Login");
        }}
        style={{ marginTop: 16 }}
      >
        Sign out
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: "center" },
});
