import { useState } from "react";
import { Text, TouchableOpacity } from "react-native";

// Two-tap delete: first tap asks "Confirm?", second tap runs the action.
export default function ConfirmButton({ label = "Delete", onConfirm, disabled }: { label?: string; onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  return (
    <TouchableOpacity disabled={disabled} onPress={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}
      onBlur={() => setArmed(false)} style={{ paddingVertical: 4, paddingHorizontal: 8, opacity: disabled ? 0.5 : 1 }}>
      <Text style={{ color: "#DC2626", fontSize: 12, fontWeight: "600" }}>{armed ? "Confirm?" : label}</Text>
    </TouchableOpacity>
  );
}
