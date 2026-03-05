import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useRouter } from "expo-router";
import { useState, useEffect } from "react";
import { getUserCoins, getCoinTransactions, awardCoins } from "@/lib/firestore-service";

const COIN_PACKS = [
  { id: "coins_20",  coins: 20,  price: "₹29",  priceUSD: "$0.49", label: "Starter",  icon: "🪙", popular: false },
  { id: "coins_50",  coins: 50,  price: "₹59",  priceUSD: "$0.99", label: "Popular",  icon: "💰", popular: true  },
  { id: "coins_120", coins: 120, price: "₹119", priceUSD: "$1.99", label: "Best Value",icon: "💎", popular: false },
  { id: "coins_300", coins: 300, price: "₹249", priceUSD: "$3.99", label: "Pro Pack",  icon: "👑", popular: false },
];

const HOW_TO_EARN = [
  { icon: "⬆️", action: "Upload a document",    coins: "+3 coins" },
  { icon: "📅", action: "Daily login bonus",     coins: "+1 coin"  },
  { icon: "⭐", action: "Get 5-star rating",     coins: "+2 coins" },
  { icon: "👥", action: "Create a study group",  coins: "+2 coins" },
];

export default function CoinStoreScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [coins, setCoins] = useState(0);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      getUserCoins(user.uid),
      getCoinTransactions(user.uid),
    ]).then(([c, t]) => {
      setCoins(c);
      setTransactions(t);
      setLoading(false);
    });
  }, [user?.uid]);

  const handleBuy = async (pack: typeof COIN_PACKS[0]) => {
    // In production: trigger IAP here via react-native-iap
    // For now: show coming soon with the price info
    Alert.alert(
      `Buy ${pack.coins} Coins`,
      `${pack.icon} ${pack.coins} coins for ${pack.price}\n\nIn-app purchase will be available once the app is published to the Play Store.\n\nFor now, earn free coins by uploading documents!`,
      [{ text: "Got it" }]
    );
  };

  // Daily login bonus — award 1 coin if not already claimed today
  const handleDailyBonus = async () => {
    if (!user) return;
    setBuying("daily");
    try {
      const today = new Date().toDateString();
      const lastClaim = transactions.find((t: any) => t.reason === `daily_${today}`);
      if (lastClaim) {
        Alert.alert("Already claimed!", "Come back tomorrow for another coin 😊");
        return;
      }
      await awardCoins(user.uid, 1, `daily_${today}`);
      setCoins((c) => c + 1);
      Alert.alert("🎉 +1 Coin!", "Daily login bonus claimed!");
      const newTx = await getCoinTransactions(user.uid);
      setTransactions(newTx);
    } catch (_) {} finally { setBuying(null); }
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

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={{ padding: 20, gap: 24, paddingBottom: 40 }}>

          {/* Header */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable
              style={({ pressed }) => ({ backgroundColor: pressed ? "#334155" : "#1e293b", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 })}
              onPress={() => router.back()}
            >
              <Text style={{ color: "#94a3b8", fontWeight: "700" }}>← Back</Text>
            </Pressable>
            <Text style={{ fontSize: 24, fontWeight: "800", color: "#f1f5f9" }}>Coin Store</Text>
          </View>

          {/* Coin Balance */}
          <View style={{ backgroundColor: "#1e293b", borderRadius: 24, padding: 24, alignItems: "center", gap: 8, borderWidth: 1, borderColor: "#f59e0b44" }}>
            <Text style={{ fontSize: 18, color: "#94a3b8", fontWeight: "600" }}>Your Balance</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text style={{ fontSize: 52 }}>🪙</Text>
              <Text style={{ fontSize: 56, fontWeight: "800", color: "#f59e0b" }}>{coins}</Text>
            </View>
            <Text style={{ fontSize: 14, color: "#64748b" }}>1 coin = 1 document download</Text>
            <Pressable
              style={({ pressed }) => ({ marginTop: 8, backgroundColor: pressed ? "#d97706" : "#f59e0b22", borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10, borderWidth: 1, borderColor: "#f59e0b55" })}
              onPress={handleDailyBonus}
              disabled={buying === "daily"}
            >
              {buying === "daily"
                ? <ActivityIndicator color="#f59e0b" size="small" />
                : <Text style={{ color: "#f59e0b", fontWeight: "700", fontSize: 14 }}>📅 Claim Daily Bonus (+1)</Text>
              }
            </Pressable>
          </View>

          {/* Coin Packs */}
          <View style={{ gap: 12 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>Buy Coins</Text>
            <Text style={{ fontSize: 13, color: "#64748b", marginTop: -6 }}>Available on Play Store after publishing</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {COIN_PACKS.map((pack) => (
                <Pressable
                  key={pack.id}
                  style={({ pressed }) => ({
                    width: "47%",
                    backgroundColor: pack.popular ? "#f59e0b11" : "#1e293b",
                    borderRadius: 18, padding: 18, alignItems: "center", gap: 8,
                    borderWidth: pack.popular ? 2 : 1,
                    borderColor: pack.popular ? "#f59e0b" : "#334155",
                    opacity: pressed ? 0.85 : 1,
                  })}
                  onPress={() => handleBuy(pack)}
                >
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

          {/* How to earn */}
          <View style={{ gap: 12 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>Earn Free Coins</Text>
            <View style={{ backgroundColor: "#1e293b", borderRadius: 16, borderWidth: 1, borderColor: "#334155", overflow: "hidden" }}>
              {HOW_TO_EARN.map((item, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "center", padding: 16, borderBottomWidth: i < HOW_TO_EARN.length - 1 ? 1 : 0, borderBottomColor: "#334155", gap: 14 }}>
                  <Text style={{ fontSize: 24 }}>{item.icon}</Text>
                  <Text style={{ flex: 1, fontSize: 14, color: "#f1f5f9" }}>{item.action}</Text>
                  <View style={{ backgroundColor: "#10b98122", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ color: "#10b981", fontWeight: "700", fontSize: 13 }}>{item.coins}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Transaction history */}
          {transactions.length > 0 && (
            <View style={{ gap: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#f1f5f9" }}>Recent Activity</Text>
              <View style={{ backgroundColor: "#1e293b", borderRadius: 16, borderWidth: 1, borderColor: "#334155", overflow: "hidden" }}>
                {transactions.slice(0, 8).map((tx: any, i: number) => (
                  <View key={tx.id} style={{ flexDirection: "row", alignItems: "center", padding: 14, borderBottomWidth: i < Math.min(transactions.length, 8) - 1 ? 1 : 0, borderBottomColor: "#334155", gap: 12 }}>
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
  if (reason.startsWith("daily_")) return "Daily login bonus";
  if (reason === "upload") return "Uploaded a document";
  if (reason === "download") return "Downloaded a document";
  if (reason === "welcome") return "Welcome bonus";
  if (reason === "rating_bonus") return "Received 5-star rating";
  if (reason.startsWith("buy_")) return "Purchased coin pack";
  return reason;
}
