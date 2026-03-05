import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useRouter } from "expo-router";
import { useState, useEffect } from "react";
import { getUserCoins, getCoinTransactions, awardCoins } from "@/lib/firestore-service";
import { showRewardedAd, isAdMobAvailable, DOWNLOAD_COSTS } from "@/lib/admob";

const COIN_PACKS = [
  { id: "coins_20",  coins: 20,  price: "₹29",  label: "Starter",   icon: "🪙", popular: false },
  { id: "coins_50",  coins: 50,  price: "₹59",  label: "Popular",   icon: "💰", popular: true  },
  { id: "coins_120", coins: 120, price: "₹119", label: "Best Value", icon: "💎", popular: false },
  { id: "coins_300", coins: 300, price: "₹249", label: "Pro Pack",   icon: "👑", popular: false },
];

const HOW_TO_EARN = [
  { icon: "🎬", action: "Watch a short video ad",  coins: "1–5 coins", highlight: true },
  { icon: "⬆️", action: "Upload a document",       coins: "+3 coins",  highlight: false },
  { icon: "📅", action: "Daily login bonus",        coins: "+1 coin",   highlight: false },
  { icon: "⭐", action: "Get 5-star rating",        coins: "+2 coins",  highlight: false },
  { icon: "👥", action: "Create a study group",     coins: "+2 coins",  highlight: false },
];

export default function CoinStoreScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [coins, setCoins] = useState(0);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [watchCount, setWatchCount] = useState(0); // track ads watched today

  useEffect(() => {
    if (!user) return;
    Promise.all([getUserCoins(user.uid), getCoinTransactions(user.uid)]).then(([c, t]) => {
      setCoins(c);
      setTransactions(t);
      // Count today's ad watches
      const today = new Date().toDateString();
      const todayWatches = t.filter((tx: any) => tx.reason?.startsWith(`watch_ad_${today}`)).length;
      setWatchCount(todayWatches);
      setLoading(false);
    });
  }, [user?.uid]);

  const handleWatchAd = async () => {
    if (!user) return;
    const MAX_DAILY_WATCHES = 10;
    if (watchCount >= MAX_DAILY_WATCHES) {
      Alert.alert("Daily limit reached", `You can watch up to ${MAX_DAILY_WATCHES} ads per day. Come back tomorrow!`);
      return;
    }
    setBusy("watch");
    try {
      const earned = await showRewardedAd();
      if (earned > 0) {
        const today = new Date().toDateString();
        await awardCoins(user.uid, earned, `watch_ad_${today}_${Date.now()}`);
        setCoins((c) => c + earned);
        setWatchCount((w) => w + 1);
        Alert.alert(
          `🎉 You earned ${earned} coin${earned > 1 ? "s" : ""}!`,
          `${earned === 5 ? "🏆 Maximum reward!" : earned >= 3 ? "🎯 Great reward!" : "Keep watching to earn more!"}\n\nYou can watch ${MAX_DAILY_WATCHES - watchCount - 1} more ads today.`
        );
        const newTx = await getCoinTransactions(user.uid);
        setTransactions(newTx);
      } else {
        Alert.alert("Ad not available", "No ad available right now. Try again in a moment.");
      }
    } catch (_) {
      Alert.alert("Error", "Could not load ad. Try again.");
    } finally { setBusy(null); }
  };

  const handleDailyBonus = async () => {
    if (!user) return;
    setBusy("daily");
    try {
      const today = new Date().toDateString();
      const lastClaim = transactions.find((t: any) => t.reason === `daily_${today}`);
      if (lastClaim) { Alert.alert("Already claimed!", "Come back tomorrow for another coin 😊"); return; }
      await awardCoins(user.uid, 1, `daily_${today}`);
      setCoins((c) => c + 1);
      Alert.alert("🎉 +1 Coin!", "Daily login bonus claimed!");
      const newTx = await getCoinTransactions(user.uid);
      setTransactions(newTx);
    } catch (_) {} finally { setBusy(null); }
  };

  const handleBuy = (pack: typeof COIN_PACKS[0]) => {
    Alert.alert(
      `Buy ${pack.coins} Coins`,
      `${pack.icon} ${pack.coins} coins for ${pack.price}\n\nIn-app purchase coming soon! For now, earn coins by watching ads or uploading documents.`,
      [{ text: "OK" }]
    );
  };

  if (loading) {
    return (
      <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color="#f59e0b" />
        </View>
      </ScreenContainer>
    );
  }

  const MAX_DAILY_WATCHES = 10;
  const adsRemaining = MAX_DAILY_WATCHES - watchCount;

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={{ padding: 20, gap: 24, paddingBottom: 40 }}>

          {/* Header */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 })}
              onPress={() => router.back()}>
              <Text style={{ color: "#94a3b8", fontWeight: "700" }}>← Back</Text>
            </Pressable>
            <Text style={{ fontSize: 24, fontWeight: "800", color: "#f1f5f9" }}>Coin Store 🪙</Text>
          </View>

          {/* Balance */}
          <View style={{ backgroundColor: "#1e293b", borderRadius: 24, padding: 24, alignItems: "center", gap: 8, borderWidth: 1, borderColor: "#f59e0b44" }}>
            <Text style={{ fontSize: 16, color: "#94a3b8", fontWeight: "600" }}>Your Balance</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text style={{ fontSize: 52 }}>🪙</Text>
              <Text style={{ fontSize: 56, fontWeight: "800", color: "#f59e0b" }}>{coins}</Text>
            </View>
            <Pressable
              style={({ pressed }) => ({ marginTop: 4, backgroundColor: pressed ? "#d97706" : "#f59e0b22", borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 1, borderColor: "#f59e0b55" })}
              onPress={handleDailyBonus} disabled={busy === "daily"}>
              {busy === "daily" ? <ActivityIndicator color="#f59e0b" size="small" />
                : <Text style={{ color: "#f59e0b", fontWeight: "700", fontSize: 14 }}>📅 Claim Daily Bonus (+1)</Text>}
            </Pressable>
          </View>

          {/* Download costs reference */}
          <View style={{ backgroundColor: "#1e293b", borderRadius: 16, padding: 18, gap: 12, borderWidth: 1, borderColor: "#334155" }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: "#f1f5f9" }}>📥 Download Costs</Text>
            {[
              { cat: "📝 Notes",          cost: DOWNLOAD_COSTS.notes,  color: "#6366f1" },
              { cat: "📄 Research Papers", cost: DOWNLOAD_COSTS.papers, color: "#10b981" },
              { cat: "📗 Books",           cost: DOWNLOAD_COSTS.books,  color: "#f59e0b" },
            ].map((item) => (
              <View key={item.cat} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 14, color: "#94a3b8" }}>{item.cat}</Text>
                <View style={{ backgroundColor: item.color + "22", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4 }}>
                  <Text style={{ color: item.color, fontWeight: "800", fontSize: 14 }}>{item.cost} 🪙</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Watch Ad — HERO feature */}
          <View style={{ backgroundColor: "#6366f111", borderRadius: 20, padding: 20, gap: 14, borderWidth: 2, borderColor: "#6366f155" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text style={{ fontSize: 32 }}>🎬</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, fontWeight: "800", color: "#f1f5f9" }}>Watch & Earn</Text>
                <Text style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>Watch a short video ad and earn 1–5 coins randomly</Text>
              </View>
            </View>

            {/* Progress bar */}
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ fontSize: 12, color: "#64748b" }}>Today's watches</Text>
                <Text style={{ fontSize: 12, color: "#6366f1", fontWeight: "700" }}>{watchCount}/{MAX_DAILY_WATCHES}</Text>
              </View>
              <View style={{ height: 6, backgroundColor: "#1e293b", borderRadius: 3, overflow: "hidden" }}>
                <View style={{ height: "100%", width: `${(watchCount / MAX_DAILY_WATCHES) * 100}%`, backgroundColor: "#6366f1", borderRadius: 3 }} />
              </View>
            </View>

            {/* Possible rewards */}
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <View key={n} style={{ alignItems: "center", gap: 4 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: n <= 2 ? "#10b98122" : n <= 4 ? "#f59e0b22" : "#ef444422", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: n <= 2 ? "#10b98144" : n <= 4 ? "#f59e0b44" : "#ef444444" }}>
                    <Text style={{ fontSize: 14, fontWeight: "800", color: n <= 2 ? "#10b981" : n <= 4 ? "#f59e0b" : "#ef4444" }}>{n}</Text>
                  </View>
                  <Text style={{ fontSize: 10, color: "#475569" }}>{n <= 2 ? "Common" : n <= 4 ? "Rare" : "Epic"}</Text>
                </View>
              ))}
            </View>

            <Pressable
              style={({ pressed }) => ({
                backgroundColor: adsRemaining <= 0 ? "#334155" : busy === "watch" ? "#4f46e5" : pressed ? "#4f46e5" : "#6366f1",
                borderRadius: 14, paddingVertical: 16, alignItems: "center",
                flexDirection: "row", justifyContent: "center", gap: 10,
              })}
              onPress={handleWatchAd}
              disabled={busy === "watch" || adsRemaining <= 0}
            >
              {busy === "watch"
                ? <><ActivityIndicator color="#fff" size="small" /><Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>Loading Ad...</Text></>
                : adsRemaining <= 0
                  ? <Text style={{ color: "#64748b", fontWeight: "700", fontSize: 15 }}>Daily limit reached 🔒</Text>
                  : <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>🎬 Watch Ad — Earn Coins ({adsRemaining} left today)</Text>
              }
            </Pressable>
          </View>

          {/* Earn free coins guide */}
          <View style={{ gap: 10 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>All Ways to Earn</Text>
            <View style={{ backgroundColor: "#1e293b", borderRadius: 16, borderWidth: 1, borderColor: "#334155", overflow: "hidden" }}>
              {HOW_TO_EARN.map((item, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "center", padding: 16, borderBottomWidth: i < HOW_TO_EARN.length - 1 ? 1 : 0, borderBottomColor: "#334155", gap: 14, backgroundColor: item.highlight ? "#6366f108" : "transparent" }}>
                  <Text style={{ fontSize: 24 }}>{item.icon}</Text>
                  <Text style={{ flex: 1, fontSize: 14, color: item.highlight ? "#c7d2fe" : "#f1f5f9" }}>{item.action}</Text>
                  <View style={{ backgroundColor: item.highlight ? "#6366f133" : "#10b98122", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ color: item.highlight ? "#818cf8" : "#10b981", fontWeight: "700", fontSize: 13 }}>{item.coins}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Buy coins */}
          <View style={{ gap: 12 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>Buy Coins</Text>
            <Text style={{ fontSize: 13, color: "#64748b", marginTop: -6 }}>Coming soon on Play Store</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {COIN_PACKS.map((pack) => (
                <Pressable key={pack.id}
                  style={({ pressed }) => ({ width: "47%", backgroundColor: pack.popular ? "#f59e0b11" : "#1e293b", borderRadius: 18, padding: 18, alignItems: "center", gap: 8, borderWidth: pack.popular ? 2 : 1, borderColor: pack.popular ? "#f59e0b" : "#334155", opacity: pressed ? 0.85 : 1 })}
                  onPress={() => handleBuy(pack)}>
                  {pack.popular && (
                    <View style={{ backgroundColor: "#f59e0b", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3, position: "absolute", top: -10 }}>
                      <Text style={{ fontSize: 11, fontWeight: "800", color: "#000" }}>MOST POPULAR</Text>
                    </View>
                  )}
                  <Text style={{ fontSize: 32 }}>{pack.icon}</Text>
                  <Text style={{ fontSize: 28, fontWeight: "800", color: "#f59e0b" }}>{pack.coins}</Text>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>coins</Text>
                  <View style={{ backgroundColor: "#f59e0b", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8, marginTop: 4, width: "100%", alignItems: "center" }}>
                    <Text style={{ fontSize: 16, fontWeight: "800", color: "#000" }}>{pack.price}</Text>
                  </View>
                  <Text style={{ fontSize: 11, color: "#475569" }}>{pack.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Transaction history */}
          {transactions.length > 0 && (
            <View style={{ gap: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>Recent Activity</Text>
              <View style={{ backgroundColor: "#1e293b", borderRadius: 16, borderWidth: 1, borderColor: "#334155", overflow: "hidden" }}>
                {transactions.slice(0, 8).map((tx: any, i: number) => (
                  <View key={tx.id} style={{ flexDirection: "row", alignItems: "center", padding: 14, borderBottomWidth: i < 7 ? 1 : 0, borderBottomColor: "#334155", gap: 12 }}>
                    <Text style={{ fontSize: 20 }}>{tx.amount > 0 ? "📈" : "📉"}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, color: "#f1f5f9", fontWeight: "600" }}>{formatReason(tx.reason)}</Text>
                    </View>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: tx.amount > 0 ? "#10b981" : "#ef4444" }}>
                      {tx.amount > 0 ? "+" : ""}{tx.amount} 🪙
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          <Text style={{ textAlign: "center", fontSize: 12, color: "#334155" }}>Made with ❤️ by Aniket • StudyHub v1.0</Text>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

function formatReason(reason: string): string {
  if (!reason) return "Transaction";
  if (reason.startsWith("watch_ad_")) return "🎬 Watched video ad";
  if (reason.startsWith("daily_")) return "📅 Daily login bonus";
  if (reason === "upload") return "⬆️ Uploaded a document";
  if (reason === "download") return "⬇️ Downloaded a document";
  if (reason === "welcome") return "🎉 Welcome bonus";
  if (reason === "rating_bonus") return "⭐ Received 5-star rating";
  return reason;
}
