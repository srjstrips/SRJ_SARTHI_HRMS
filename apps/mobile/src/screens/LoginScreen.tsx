import { useState } from "react";
import { View, StyleSheet } from "react-native";
import { TextInput, Button, Text } from "react-native-paper";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";
import type { Role } from "@sarthi/shared";

type LoginResp = {
  accessToken: string;
  refreshToken: string;
  user: { id: number; name: string; username: string; role: Role };
};

export default function LoginScreen({ navigation }: any) {
  const { signIn } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    setErr(null);
    setBusy(true);
    try {
      const data = await api<LoginResp>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      await signIn(data.accessToken, data.refreshToken, data.user);
      navigation.replace("Home");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text variant="headlineMedium">Sarthi HRMS</Text>
      <TextInput
        label="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        style={styles.input}
      />
      <TextInput
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        style={styles.input}
      />
      {err && <Text style={styles.err}>{err}</Text>}
      <Button mode="contained" onPress={onSubmit} loading={busy} style={styles.btn}>
        Sign in
      </Button>
      <Button mode="text" onPress={() => navigation.navigate("Signup")} style={{ marginTop: 8 }}>
        Create account
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: "center" },
  input: { marginTop: 12 },
  btn: { marginTop: 16 },
  err: { color: "red", marginTop: 8 },
});
