import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Platform, ScrollView, SectionList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Medida } from "@/components/florestal/Medida";
import { Plaqueta } from "@/components/florestal/Plaqueta";
import { SegmentedControl } from "@/components/native";
import { ZoomLink } from "@/components/ui/ZoomLink";
import { space, useThemeColors } from "@/lib/theme";
import { arvoreSecao, porAutex, somaVolume, torasExemplo, volumePorEspecie, type Origem } from "@/lib/toras-exemplo";
import { fmtM3 } from "@/lib/volume";

type Filtro = "todas" | Origem;

const filtros: { value: Filtro; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "manejo", label: "Manejo" },
  { value: "serraria", label: "Serraria" },
];

export default function PatioScreen() {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [filtro, setFiltro] = useState<Filtro>("todas");

  const toras = useMemo(
    () => (filtro === "todas" ? torasExemplo : torasExemplo.filter((t) => t.origem === filtro)),
    [filtro],
  );
  const secoes = useMemo(() => porAutex(toras), [toras]);
  const especies = useMemo(() => volumePorEspecie(toras), [toras]);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Pátio",
          headerLargeTitleEnabled: true,
          headerShadowVisible: false,
          ...(Platform.OS === "web" ? { headerStyle: { backgroundColor: colors.background } } : {}),
        }}
      />
      <SectionList
        className="bg-background"
        contentInsetAdjustmentBehavior="automatic"
        sections={secoes}
        keyExtractor={(t) => t.id}
        stickySectionHeadersEnabled
        contentContainerStyle={{ paddingBottom: insets.bottom + space.group }}
        ListHeaderComponent={
          <View className="pb-item">
            <View className="flex-row items-end gap-group px-margin pt-stack">
              <Medida grande valor={fmtM3(somaVolume(toras))} unidade="m³" rotulo="no pátio" />
              <Medida valor={String(toras.length)} unidade="toras" rotulo="medidas" />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: space.margin, gap: space.item }}
              className="mt-group"
            >
              {especies.map((e) => (
                <View key={e.especie} className="rounded-card bg-card px-inset py-item" style={{ minWidth: 148 }}>
                  <Text className="text-[15px] font-semibold text-foreground">{e.especie}</Text>
                  <View style={{ flexDirection: "row", alignItems: "baseline" }} className="mt-inline">
                    <Text style={{ fontVariant: ["tabular-nums"] }} className="text-[17px] font-bold text-primary">
                      {fmtM3(e.volume)}
                    </Text>
                    <Text className="ml-inline text-[13px] text-muted-foreground">m³</Text>
                  </View>
                  <Text className="text-[13px] text-muted-foreground">
                    {e.toras === 1 ? "1 tora" : `${e.toras} toras`}
                  </Text>
                </View>
              ))}
            </ScrollView>

            <View className="mt-group px-margin">
              <SegmentedControl options={filtros} value={filtro} onChange={setFiltro} />
              <Text className="mt-item text-[13px] text-muted-foreground">Toras de exemplo</Text>
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View className="bg-background px-margin pb-stack pt-item">
            <Text className="text-[13px] font-semibold uppercase text-muted-foreground" style={{ letterSpacing: 0.6 }}>
              AUTEX {section.title}
            </Text>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <ZoomLink
            href={{ pathname: "/tora/[id]", params: { id: item.id } }}
            accessibilityLabel={`Plaqueta ${item.plaqueta}, ${item.especie}, ${arvoreSecao(item)}, ${fmtM3(item.volume)} metros cúbicos`}
          >
            <View className="flex-row items-center gap-item px-margin py-item active:bg-secondary" style={{ minHeight: 68 }}>
              <Plaqueta numero={item.plaqueta} />
              <View className="flex-1">
                <Text className="text-[17px] font-semibold text-foreground">{item.especie}</Text>
                <Text className="text-[15px] text-muted-foreground">{arvoreSecao(item)}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "baseline" }}>
                <Text style={{ fontVariant: ["tabular-nums"] }} className="text-[17px] font-semibold text-foreground">
                  {fmtM3(item.volume)}
                </Text>
                <Text className="ml-inline text-[13px] text-muted-foreground">m³</Text>
              </View>
            </View>
            {index < section.data.length - 1 ? (
              <View className="h-hairline bg-border" style={{ marginLeft: space.margin + 64 + space.item, marginRight: space.margin }} />
            ) : null}
          </ZoomLink>
        )}
        ListEmptyComponent={
          <View className="px-margin py-group">
            <Text className="text-[17px] text-muted-foreground">Nenhuma tora nesta origem.</Text>
          </View>
        }
      />
    </>
  );
}
