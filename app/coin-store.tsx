import {
  View, Text, ScrollView, Pressable, Alert, ActivityIndicator, Modal
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useRouter } from "expo-router";
import { useState, useEffect, useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { getUserCoins, awardCoins, getCoinTransactions } from "@/lib/firestore-service";
import { showRewardedAd } from "@/lib/admob";

// IAP Coin Packs — prices in INR
const COIN_PACKS = [
  { id: "coins_30",  coins: 30,  price: "₹10",  bonus: "",        popular: false, color: "#6366f1" },
  { id: "coins_80",  coins: 80,  price: "₹25",  bonus: "+5 free", popular: true,  color: "#f59e0b" },
  { id: "coins_200", coins: 200, price: "₹59",  bonus: "+20 free",popular: false, color: "#10b981" },
  { id: "coins_500", coins: 500, price: "₹129", bonus: "+75 free",popular: false, color: "#8b5cf6" },
];

const MAX_DAILY_WATCHES = 10;

export default function CoinStoreScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [coins, setCoins]             = useState(0);
  const [loading, setLoading]         = useState(true);
  const [watchingAd, setWatchingAd]   = useState(false);
  const [watchCount, setWatchCount]   = useState(0);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [showIAP, setShowIAP]         = useState(false);
  const [processing, setProcessing]   = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [c, txs] = await Promise.all([
        getUserCoins(user.uid),
        getCoinTransactions(user.uid),
      ]);
      setCoins(c);
      setTransactions(txs);
      // Count today's ad watches
      const today = new Date().toDateString();
      const todayWatches = txs.filter((t: any) =>
        typeof t.reason === "string" && t.reason.startsWith(`watch_ad_${today}`)
      ).length;
      setWatchCount(todayWatches);
    } catch (_) {}
    finally { setLoading(false); }
  }, [user]);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

  const handleWatchAd = async () => {
    if (!user) return;
    if (watchCount >= MAX_DAILY_WATCHES) {
      Alert.alert("Daily Limit Reached", `You can watch up to ${MAX_DAILY_WATCHES} ads per day. Come back tomorrow!`);
      return;
    }
    setWatchingAd(true);
    try {
      const earned = await showRewardedAd();
      if (earned > 0) {
        const today = new Date().toDateString();
        await awardCoins(user.uid, earned, `watch_ad_${today}_${Date.now()}`);
        setCoins(c => c + earned);
        setWatchCount(w => w + 1);
        Alert.alert(`🎉 +${earned} Coin${earned > 1 ? "s" : ""}!`,
          earned >= 3 ? "Great reward! Keep it up!" : "Nice! Watch more to earn more coins.");
        await loadData();
      } else {
        Alert.alert("No Ad Available", "No ad available right now. Try again in a moment.");
      }
    } catch (_) {
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setWatchingAd(false);
    }
  };

  const handleBuyCoins = async (pack: typeof COIN_PACKS[0]) => {
    // IAP not yet integrated with Play Store billing
    // Show payment instructions for now
    setShowIAP(false);
    Alert.alert(
      `Buy ${pack.coins} Coins for ${pack.price}`,
      `In-app purchases are coming soon!\n\nFor now, earn free coins by:\n• Watching ads (+1-3 coins)\n• Uploading documents (+3 coins)\n• Daily login bonus (+1 coin)`,
      [{ text: "OK" }]
    );
  };

  const formatReason = (reason: string) => {
    if (!reason) return "Transaction";
    if (reason.startsWith("watch_ad")) return "📺 Watched an ad";
    if (reason.startsWith("daily_")) return "🌅 Daily bonus";
    if (reason === "upload") return "⬆️ Uploaded document";
    if (reason === "download") return "⬇️ Downloaded document";
    if (reason === "welcome") return "🎉 Welcome bonus";
    if (reason.startsWith("iap_")) return "💳 Purchased coins";
    return "🪙 " + reason.replace(/_/g, " ");
  };

  if (!user) return null;

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: 40 }}>

        {/* Header */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable onPress={() => router.back()} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "#1e293b", alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 20, color: "#f1f5f9" }}>←</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 24, fontWeight: "800", color: "#f1f5f9" }}>Coin Store 🪙</Text>
            <Text style={{ fontSize: 13, color: "#64748b" }}>Earn and spend coins</Text>
          </View>
        </View>

        {/* Balance */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 24, alignItems: "center", gap: 8, borderWidth: 1, borderColor: "#f59e0b33" }}>
          {loading ? <ActivityIndicator color="#f59e0b" /> : (
            <>
              <Text style={{ fontSize: 56, fontWeight: "900", color: "#f59e0b" }}>{coins}</Text>
              <Text style={{ fontSize: 16, color: "#94a3b8", fontWeight: "600" }}>Your Coin Balance</Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                <View style={{ backgroundColor: "#0f172a", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 }}>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>📺 {watchCount}/{MAX_DAILY_WATCHES} ads today</Text>
                </View>
              </View>
            </>
          )}
        </View>

        {/* Watch Ad */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 20, gap: 16, borderWidth: 1, borderColor: "#6366f133" }}>
          <Text style={{ fontSize: 17, fontWeight: "800", color: "#f1f5f9" }}>📺 Watch Ad — Earn Coins</Text>
          <Text style={{ fontSize: 13, color: "#64748b", lineHeight: 20 }}>
            Watch a short video and earn 1–3 coins. Up to {MAX_DAILY_WATCHES} ads per day.
          </Text>

          {/* Progress bar */}
          <View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
              <Text style={{ fontSize: 12, color: "#64748b" }}>Today's progress</Text>
              <Text style={{ fontSize: 12, color: "#6366f1", fontWeight: "700" }}>{watchCount}/{MAX_DAILY_WATCHES}</Text>
            </View>
            <View style={{ height: 8, backgroundColor: "#0f172a", borderRadius: 4, overflow: "hidden" }}>
              <View style={{ height: "100%", width: `${(watchCount / MAX_DAILY_WATCHES) * 100}%`, backgroundColor: watchCount >= MAX_DAILY_WATCHES ? "#10b981" : "#6366f1", borderRadius: 4 }} />
            </View>
          </View>

          <Pressable
            style={({ pressed }) => ({
              backgroundColor: watchCount >= MAX_DAILY_WATCHES ? "#334155" : pressed ? "#4f46e5" : "#6366f1",
              borderRadius: 14, paddingVertical: 16, alignItems: "center",
              opacity: watchingAd ? 0.7 : 1,
            })}
            onPress={handleWatchAd}
            disabled={watchingAd || watchCount >= MAX_DAILY_WATCHES}
          >
            {watchingAd
              ? <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>Watching Ad...</Text>
                </View>
              : <Text style={{ color: watchCount >= MAX_DAILY_WATCHES ? "#64748b" : "#fff", fontWeight: "700", fontSize: 15 }}>
                  {watchCount >= MAX_DAILY_WATCHES ? "✅ Daily Limit Reached" : "▶️  Watch Ad (+1-3 Coins)"}
                </Text>
            }
          </Pressable>
        </View>

        {/* Buy Coins */}
        <View style={{ gap: 14 }}>
          <Text style={{ fontSize: 17, fontWeight: "800", color: "#f1f5f9" }}>💳 Buy Coins</Text>
          <View style={{ gap: 12 }}>
            {COIN_PACKS.map((pack) => (
              <Pressable
                key={pack.id}
                style={({ pressed }) => ({
                  backgroundColor: pressed ? "#263548" : "#1e293b",
                  borderRadius: 16, padding: 18,
                  borderWidth: pack.popular ? 2 : 1,
                  borderColor: pack.popular ? pack.color : "#334155",
                  flexDirection: "row", alignItems: "center", gap: 14,
                })}
                onPress={() => handleBuyCoins(pack)}
              >
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: pack.color + "22", alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 26 }}>🪙</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={{ fontSize: 18, fontWeight: "800", color: "#f1f5f9" }}>{pack.coins} Coins</Text>
                    {pack.bonus ? <View style={{ backgroundColor: "#10b98122", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text style={{ fontSize: 11, color: "#10b981", fontWeight: "700" }}>{pack.bonus}</Text>
                    </View> : null}
                    {pack.popular ? <View style={{ backgroundColor: pack.color + "33", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text style={{ fontSize: 11, color: pack.color, fontWeight: "700" }}>POPULAR</Text>
                    </View> : null}
                  </View>
                  <Text style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>
                    {pack.id === "coins_30" ? "~5 downloads" :
                     pack.id === "coins_80" ? "~10 downloads" :
                     pack.id === "coins_200" ? "~25 downloads" : "~60 downloads"}
                  </Text>
                </View>
                <Text style={{ fontSize: 18, fontWeight: "800", color: pack.color }}>{pack.price}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ fontSize: 12, color: "#334155", textAlign: "center" }}>💡 In-app purchases coming soon via Google Play</Text>
        </View>

        {/* Ways to earn */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: "#334155" }}>
          <Text style={{ fontSize: 16, fontWeight: "800", color: "#f1f5f9" }}>🎯 All Ways to Earn</Text>
          {[
            { icon: "🎉", label: "Welcome bonus", coins: "+10", desc: "One-time for new users" },
            { icon: "⬆️", label: "Upload a document", coins: "+3", desc: "Every time you share" },
            { icon: "📺", label: "Watch an ad", coins: "+1-3", desc: "Up to 10 per day" },
            { icon: "🌅", label: "Daily login bonus", coins: "+1", desc: "Come back every day" },
          ].map((item) => (
            <View key={item.label} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Text style={{ fontSize: 22 }}>{item.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9" }}>{item.label}</Text>
                <Text style={{ fontSize: 12, color: "#64748b" }}>{item.desc}</Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: "800", color: "#10b981" }}>{item.coins}</Text>
            </View>
          ))}
        </View>

        {/* Download costs */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: "#334155" }}>
          <Text style={{ fontSize: 16, fontWeight: "800", color: "#f1f5f9" }}>📥 Download Costs</Text>
          {[
            { cat: "📝 Notes",   cost: 6 },
            { cat: "📄 Papers",  cost: 8 },
            { cat: "📗 Books",   cost: 10 },
          ].map((item) => (
            <View key={item.cat} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 14, color: "#94a3b8" }}>{item.cat}</Text>
              <Text style={{ fontSize: 15, fontWeight: "700", color: "#f59e0b" }}>{item.cost} 🪙</Text>
            </View>
          ))}
        </View>

        {/* Recent transactions */}
        {transactions.length > 0 && (
          <View style={{ gap: 12 }}>
            <Text style={{ fontSize: 16, fontWeight: "800", color: "#f1f5f9" }}>📋 Recent Activity</Text>
            <View style={{ backgroundColor: "#1e293b", borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: "#334155" }}>
              {transactions.slice(0, 8).map((tx: any, i: number) => (
                <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: i < Math.min(transactions.length, 8) - 1 ? 1 : 0, borderBottomColor: "#334155" }}>
                  <Text style={{ fontSize: 13, color: "#94a3b8", flex: 1 }}>{formatReason(tx.reason)}</Text>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tx.amount > 0 ? "#10b981" : "#ef4444" }}>
                    {tx.amount > 0 ? "+" : ""}{tx.amount} 🪙
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

      </ScrollView>
    </ScreenContainer>
  );
}
