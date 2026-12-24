import { Alert, Platform } from "react-native";

/** Yes/Cancel question that works on phones (Alert) and in the browser build (window.confirm). */
export function confirmAsk(message: string, onYes: () => void, yesLabel = "Yes") {
  if (Platform.OS === "web") {
    if (window.confirm(message)) onYes();
    return;
  }
  Alert.alert("Please confirm", message, [
    { text: "Cancel", style: "cancel" },
    { text: yesLabel, style: "destructive", onPress: onYes },
  ]);
}
