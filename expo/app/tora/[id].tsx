import { Stack, useLocalSearchParams } from "expo-router";
import { Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Medida } from "@/components/florestal/Medida";
import { Plaqueta } from "@/components/florestal/Plaqueta";
import { space, useThemeColors } from "@/lib/theme";
import { arvoreSecao, torasExemplo } from "@/lib/toras-exemplo";
import { fmtDecimal, fmtM3 } from "@/lib/volume";

function Linha({ rotulo, valor, ultima = false }: { rotulo: string; valor: string; ultima?: boolean }) {
  return (
    <View>
      <View className="flex-row items-center justify-between gap-item px-inset" style={{ minHeight: 48 }}>
        <Text className="text-[17px] text-foreground">{rotulo}</Text>
        <Text style={{ fontVariant: ["tabular-nums"] }} className="flex-1 text-right text-[17px] text-muted-foreground">
          {valor}
        </Text>
      </View>
      {ultima ? null : <View className="ml-inset h-hairline bg-border" />}
    </View>
  );
}

export default function ToraScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const tora = torasExemplo.find((t) => t.id === id);

  const header = (
    <Stack.Screen
      options={{
        headerShown: true,
        title: tora ? `Plaqueta ${tora.plaqueta}` : "Tora",
        headerBackButtonDisplayMode: "minimal",
        headerShadowVisible: false,
        ...(Platform.OS === "web" ? { headerStyle: { backgroundColor: colors.background } } : {}),
      }}
    />
  );

  if (!tora) {
    return (
      <View className="flex-1 bg-background px-margin pt-group">
        {header}
        <Text className="text-[17px] text-muted-foreground">Esta tora não está mais no pátio.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      className="bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }}
    >
      {header}
      <View className="flex-row items-center gap-inset pt-inset">
        <Plaqueta numero={tora.plaqueta} tamanho="destaque" />
        <View className="flex-1">
          <Text className="text-[28px] font-extrabold text-foreground" style={{ lineHeight: 34 }}>
            {arvoreSecao(tora)}
          </Text>
          <Text className="mt-inline text-[15px] font-semibold text-muted-foreground">AUTEX {tora.autex}</Text>
        </View>
      </View>

      <View className="mt-group">
        <Text className="text-[22px] font-bold text-foreground">{tora.especie}</Text>
        <Text className="text-[15px] italic text-muted-foreground">{tora.nomeCientifico}</Text>
      </View>

      <View className="mt-group">
        <Medida grande valor={fmtM3(tora.volume)} unidade="m³" rotulo="Volume pela medida física" />
      </View>

      <View className="mt-group rounded-card bg-card">
        <Linha rotulo="Topo" valor={`${tora.dTopo1} × ${tora.dTopo2} cm`} />
        <Linha rotulo="Pé" valor={`${tora.dPe1} × ${tora.dPe2} cm`} />
        <Linha rotulo="Comprimento" valor={`${fmtDecimal(tora.comprimento, 2)} m`} />
        <Linha rotulo="Origem" valor={tora.origem === "manejo" ? "Manejo" : "Serraria"} ultima />
      </View>

      <Text className="mt-item text-[13px] text-muted-foreground">Tora de exemplo</Text>
    </ScrollView>
  );
}
