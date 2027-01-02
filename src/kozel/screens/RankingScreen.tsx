// Ranking: 🌐 Online (por jogador), 👥 Duplas reais (2X2 só com 4 pessoas, sem bot — duplas e jogadores), 🤖 Contra bots e 🎓 Curso.
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import FaceAvatar from "../components/avatars";
import {
  CourseRow,
  fetchCourseDone,
  fetchRanking,
  RankKind,
  RankMode,
  RankRow,
  REAL_RANK_SINCE,
} from "../online";

const TABS: { key: RankKind; label: string; icon: string }[] = [
  { key: "pairs", label: "Duplas", icon: "🤝" },
  { key: "winners", label: "Maiores vencedores", icon: "🏆" },
  { key: "losers", label: "Maiores perdedores", icon: "😭" },
  { key: "games", label: "Mais jogaram", icon: "🔥" },
];
const MEDAL = ["🥇", "🥈", "🥉"];

export default function RankingScreen({
  uid,
  onBack,
  loader = (k, m) => fetchRanking(k, 30, m),
}: {
  uid: string | null;
  onBack: () => void;
  loader?: (k: RankKind, m: RankMode) => Promise<RankRow[]>;
}) {
  const { height: H } = useWindowDimensions();
  const [mode, setMode] = useState<RankMode>("online");
  const [tab, setTab] = useState<RankKind>("winners");
  // a aba de duplas fica só nas Duplas reais (2X2 com 4 pessoas); Online e Contra bots: por jogador
  const solo = mode !== "reais";
  const tabs = solo ? TABS.filter((t) => t.key !== "pairs") : TABS;
  const pickMode = (m: RankMode) => {
    setMode(m);
    if (m === "reais") setTab("pairs"); // Duplas reais abre direto nas duplas
    else if (tab === "pairs") setTab("winners");
  };
  const [rows, setRows] = useState<RankRow[] | null>(null);
  const [course, setCourse] = useState<CourseRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let alive = true;
    // demorou demais (internet lenta): mostra o erro com "Tentar de novo" em vez de girar para sempre
    const slow = setTimeout(() => alive && setError((e) => e ?? 'a internet está lenta'), 15000);
    setRows(null);
    setError(null);
    if (mode === "curso") {
      setCourse(null);
      fetchCourseDone()
        .then((r) => alive && (setCourse(r), setRows([])))
        .catch((e) => alive && setError(e?.message ?? "Sem conexão"))
        .finally(() => clearTimeout(slow));
      return () => {
        alive = false;
        clearTimeout(slow);
      };
    }
    loader(solo && tab === "pairs" ? "winners" : tab, mode)
      .then((r) => alive && (setError(null), setRows(r)))
      .catch((e) => alive && setError(e?.message ?? "Sem conexão"))
      .finally(() => clearTimeout(slow));
    return () => {
      alive = false;
      clearTimeout(slow);
    };
  }, [tab, mode, retry]);

  const losers = tab === "losers";
  const av = Math.min(H * 0.075, 34); // cartões mais compactos

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={styles.back}>
          <Text style={styles.backTxt}>‹ Voltar</Text>
        </Pressable>
        <Text style={styles.title}>Ranking</Text>
        <View style={styles.modes}>
          {(["online", "reais", "bots", "curso"] as RankMode[]).map((m) => (
            <Pressable
              key={m}
              onPress={() => pickMode(m)}
              hitSlop={6}
              style={[styles.mode, mode === m && styles.modeOn]}
            >
              <Text
                style={[styles.modeTxt, mode === m && { color: "#2b1838" }]}
                numberOfLines={1}
              >
                {m === "online"
                  ? "🌐 Online"
                  : m === "reais"
                    ? "👥 Duplas reais"
                    : m === "bots"
                    ? "🤖 Contra bots"
                    : "🎓 Curso"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {mode !== "curso" && (
        <View style={styles.tabs}>
          {tabs.map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              hitSlop={6}
              style={[styles.tab, tab === t.key && styles.tabOn]}
            >
              <Text
                style={[styles.tabTxt, tab === t.key && { color: "#fff" }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {t.icon} {t.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {(mode === "curso" ? !course : !rows) && !error && (
        <ActivityIndicator color="#ffd84a" style={{ marginTop: 30 }} />
      )}
      {error && (
        <View style={{ alignItems: "center" }}>
          <Text style={styles.empty}>
            Não consegui carregar o ranking ({error}).
          </Text>
          <Pressable
            onPress={() => setRetry((n) => n + 1)}
            accessibilityRole="button"
            style={{ backgroundColor: "#2f8fe6", borderRadius: 8, paddingHorizontal: 18, paddingVertical: 8, marginTop: 8 }}
          >
            <Text style={{ color: "#fff", fontWeight: "900" }}>Tentar de novo</Text>
          </Pressable>
        </View>
      )}
      {mode === "curso" && course && (
        <FlatList
          data={course}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={
            <Text
              style={[
                styles.sub,
                { textAlign: "center", fontSize: 13, marginVertical: 6 },
              ]}
            >
              🎓 Quem já concluiu o Curso Dominó (por ordem de chegada)
            </Text>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              Ninguém concluiu o curso ainda. Seja o primeiro: 🎓 CURSO DOMINÓ
              na tela inicial!
            </Text>
          }
          contentContainerStyle={{ paddingHorizontal: "6%", paddingBottom: 20 }}
          renderItem={({ item, index }) => {
            const mine = uid !== null && item.id === uid;
            const d = new Date(item.doneAt);
            const data = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
            return (
              <View style={[styles.row, mine && styles.rowMine]}>
                <Text style={styles.pos}>
                  {index < 3 ? MEDAL[index] : `${index + 1}º`}
                </Text>
                <View
                  style={{
                    borderRadius: av,
                    borderWidth: 2,
                    borderColor: "#1d5a63",
                  }}
                >
                  <FaceAvatar id={item.avatar} photo={item.photo} size={av} />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text
                    style={styles.name}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.55}
                  >
                    {item.name}
                    {mine ? "  (você)" : ""}
                  </Text>
                  <Text style={styles.sub}>
                    Concluiu em {data}
                    {item.times > 1 ? ` · fez ${item.times} vezes` : ""}
                  </Text>
                </View>
                <Text style={{ fontSize: 22 }}>🎓</Text>
              </View>
            );
          }}
        />
      )}
      {mode !== "curso" && rows && rows.length === 0 && (
        <Text style={styles.empty}>
          Ainda não tem ninguém aqui.{" "}
          {mode === "bots"
            ? "Termine uma partida contra bots (raio de 4) para entrar aqui!"
            : mode === "reais"
              ? "Conta as partidas 2X2 jogando em dupla com outra pessoa. Junte 3 amigos e seja o primeiro!"
              : "Termine uma partida online (raio de 4) para entrar no ranking!"}
        </Text>
      )}
      {mode !== "curso" && rows && rows.length > 0 && (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={
            mode === "reais" ? (
              <Text style={[styles.sub, { textAlign: "center", marginVertical: 4 }]}>
                {tab === "pairs"
                  ? "🤝 Todas as duplas do 2X2 online (histórico completo)"
                  : `👥 Só 2X2 com 4 pessoas de verdade, sem bot · desde ${REAL_RANK_SINCE}`}
              </Text>
            ) : undefined
          }
          contentContainerStyle={{
            paddingHorizontal: "6%",
            paddingBottom: 20,
            paddingTop: 2,
          }}
          renderItem={({ item, index }) => {
            const mine = uid !== null && item.id.split("__").includes(uid);
            const pct = item.games
              ? Math.round(
                  ((losers ? item.losses : item.wins) / item.games) * 100,
                )
              : 0;
            return (
              <View style={[styles.row, mine && styles.rowMine]}>
                <Text style={styles.pos}>
                  {index < 3 ? MEDAL[index] : `${index + 1}º`}
                </Text>
                <View style={{ flexDirection: "row" }}>
                  {item.avatars.map((a, i) => (
                    <View
                      key={i}
                      style={{
                        marginLeft: i ? -av * 0.25 : 0,
                        borderRadius: av,
                        borderWidth: 2,
                        borderColor: "#1d5a63",
                      }}
                    >
                      <FaceAvatar id={a} photo={item.photos?.[i]} size={av} />
                    </View>
                  ))}
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text
                    style={styles.name}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.55}
                  >
                    {item.names.join(" e ")}
                    {mine ? "  (você)" : ""}
                  </Text>
                  <Text style={styles.sub}>
                    {item.games} {item.games === 1 ? "jogo" : "jogos"} · {pct}%{" "}
                    {losers ? "de derrotas" : "de vitórias"}
                    {item.lambretasDadas
                      ? ` · 🛵 deu ${item.lambretasDadas}`
                      : ""}
                    {item.lambretasLevadas
                      ? ` · levou ${item.lambretasLevadas} lambreta${item.lambretasLevadas > 1 ? "s" : ""}`
                      : ""}
                  </Text>
                </View>
                <View style={{ alignItems: "center", minWidth: 58 }}>
                  <Text style={[styles.big, losers && { color: "#ff8a7a" }]}>
                    {tab === "games"
                      ? item.games
                      : losers
                        ? item.losses
                        : item.wins}
                  </Text>
                  <Text style={styles.sub}>
                    {tab === "games"
                      ? "jogos"
                      : losers
                        ? "derrotas"
                        : "vitórias"}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#04212c" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: "4%",
    paddingTop: 12,
    paddingBottom: 6,
    backgroundColor: "rgba(0,14,20,0.55)",
  },
  back: { paddingVertical: 8, paddingRight: 16 },
  backTxt: { color: "#cfc6e6", fontWeight: "800", fontSize: 16 },
  title: { color: "#ffd84a", fontWeight: "900", fontSize: 22, marginRight: 16 },
  modes: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 22,
    padding: 3,
  },
  mode: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 20 },
  modeOn: { backgroundColor: "#ffd84a" },
  modeTxt: { color: "#e6dff5", fontWeight: "900", fontSize: 13 },
  tabs: {
    flexDirection: "row",
    paddingHorizontal: "3%",
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: "rgba(0,14,20,0.35)",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 10,
    marginHorizontal: 4,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  tabOn: { backgroundColor: "#2f8fe6" },
  tabTxt: { color: "#c9c2dc", fontWeight: "800", fontSize: 15 },
  empty: {
    color: "#d9d2ea",
    textAlign: "center",
    marginTop: 40,
    paddingHorizontal: 40,
    fontSize: 15,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.07)",
    borderRadius: 10,
    paddingVertical: 5,
    paddingHorizontal: 8,
    marginTop: 5,
  },
  rowMine: { borderWidth: 2, borderColor: "#ffd84a" },
  pos: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 16,
    width: 36,
    textAlign: "center",
  },
  name: { color: "#fff", fontWeight: "900", fontSize: 14 },
  sub: { color: "#b9b2cc", fontSize: 11, marginTop: 1 },
  big: { color: "#7fe39a", fontWeight: "900", fontSize: 19 },
});
