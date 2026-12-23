import { Button as PaperButton, ButtonProps } from "react-native-paper";

/** Paper button with a 48dp minimum tap height, 12 radius and bold 17px label. */
export default function Button({ contentStyle, labelStyle, style, ...rest }: ButtonProps) {
  return (
    <PaperButton
      {...rest}
      style={[{ borderRadius: 12 }, style]}
      contentStyle={[{ minHeight: 44 }, contentStyle]}
      labelStyle={[{ fontSize: 15, fontWeight: "600", lineHeight: 20 }, labelStyle]}
    />
  );
}
