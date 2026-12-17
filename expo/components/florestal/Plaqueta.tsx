import { Text, View } from "react-native";

import { radius } from "@/lib/theme";

type Props = { numero: number; tamanho?: "linha" | "destaque" };

// A plaqueta azul pregada na ponta da tora: a marca de cada registro do app.
export function Plaqueta({ numero, tamanho = "linha" }: Props) {
  const grande = tamanho === "destaque";
  return (
    <View
      accessibilityLabel={`Plaqueta ${numero}`}
      style={{ borderRadius: grande ? radius.card : radius.control, minWidth: grande ? 148 : 64 }}
      className={grande ? "items-center bg-plaqueta px-margin py-inset" : "items-center bg-plaqueta px-stack py-stack"}
    >
      <Text
        style={{ fontVariant: ["tabular-nums"], lineHeight: grande ? 68 : 26 }}
        className={grande ? "text-[56px] font-black text-plaqueta-foreground" : "text-[20px] font-black text-plaqueta-foreground"}
      >
        {numero}
      </Text>
    </View>
  );
}
