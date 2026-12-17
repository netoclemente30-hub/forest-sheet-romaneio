import { Text, View } from "react-native";

type Props = { valor: string; unidade: string; rotulo: string; grande?: boolean };

// Um valor com a unidade pequena na mesma linha de base e o rótulo logo abaixo.
export function Medida({ valor, unidade, rotulo, grande = false }: Props) {
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        <Text
          style={{ fontVariant: ["tabular-nums"], lineHeight: grande ? 42 : 28 }}
          className={grande ? "text-[34px] font-extrabold text-foreground" : "text-[22px] font-bold text-foreground"}
        >
          {valor}
        </Text>
        <Text className="ml-inline text-[15px] font-semibold text-muted-foreground">{unidade}</Text>
      </View>
      <Text className="text-[13px] text-muted-foreground">{rotulo}</Text>
    </View>
  );
}
