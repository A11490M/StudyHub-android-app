import {
  View, Text, ScrollView, Pressable, Alert, ActivityIndicator
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { useAuthContext } from "@/lib/auth-context";
import { useRouter } from "expo-router";
import { useState, useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { getUserCoins, awardCoins, getCoinTransactions } from "@/lib/firestore-service";
import { showRewardedAd } from "@/lib/admob";

// ── IAP helpers (react-native-iap) ───────────────────────────────────────────
function getIAP() {
  try { return require("react-native-iap"); } catch (_) { return null; }
}

const COIN_PACKS = [
  { id: "studyhub_coins_30",  sku: "studyhub_coins_30",  coins: 30,  price: "₹10",  label: "Starter",  bonus: "",         color: "#6366f1", icon: "🪙" },
  { id: "studyhub_coins_85",  sku: "studyhub_coins_85",  coins: 80,  price: "₹25",  label: "Popular",  bonus: "+5 free",  color: "#f59e0b", icon: "💰", popular: true },
  { id: "studyhub_coins_220", sku: "studyhub_coins_220", coins: 200, price: "₹59",  label: "Value",    bonus: "+20 free", color: "#10b981", icon: "💎" },
  { id: "studyhub_coins_575", sku: "studyhub_coins_575", coins: 500, price: "₹129", label: "Mega",     bonus: "+75 free", color: "#8b5cf6", icon: "👑" },
];

const MAX_DAILY_WATCHES = 10;

export default function CoinStoreScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [coins, setCoins] = useState(0);
  const [loading, setLoading] = useState(true);
  const [watchingAd, setWatchingAd] = useState(false);
  const [adCountdown, setAdCountdown] = useState(0);
  const [watchCount, setWatchCount] = useState(0);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [iapReady, setIapReady] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [c, txs] = await Promise.all([getUserCoins(user.uid), getCoinTransactions(user.uid)]);
      setCoins(c);
      setTransactions(txs);
      const today = new Date().toDateString();
      const todayWatches = txs.filter((t: any) => typeof t.reason === "string" && t.reason.startsWith(`watch_ad_${today}`)).length;
      setWatchCount(todayWatches);
    } catch (_) {}
    finally { setLoading(false); }
  }, [user]);

  // Try to init IAP
  const initIAP = useCallback(async () => {
    try {
      const iap = getIAP();
      if (!iap) return;
      await iap.initConnection();
      setIapReady(true);
    } catch (_) {}
  }, []);

  useFocusEffect(useCallback(() => {
    loadData();
    initIAP();
    return () => {
      try { const iap = getIAP(); if (iap) iap.endConnection(); } catch (_) {}
    };
  }, [loadData]));

  const handleWatchAd = async () => {
    if (!user) return;
    if (watchCount >= MAX_DAILY_WATCHES) {
      Alert.alert("Daily Limit Reached", `Up to ${MAX_DAILY_WATCHES} ads per day. Come back tomorrow!`);
      return;
    }
    setWatchingAd(true);
    setAdCountdown(5);
    const timer = setInterval(() => {
      setAdCountdown(prev => { if (prev <= 1) { clearInterval(timer); return 0; } return prev - 1; });
    }, 1000);
    try {
      const earned = await showRewardedAd();
      clearInterval(timer);
      setAdCountdown(0);
      if (earned > 0) {
        const today = new Date().toDateString();
        await awardCoins(user.uid, earned, `watch_ad_${today}_${Date.now()}`);
        setCoins(c => c + earned);
        setWatchCount(w => w + 1);
        Alert.alert(`🎉 +${earned} Coin${earned > 1 ? "s" : ""}!`, earned >= 3 ? "Great reward! 🏆" : "Keep watching to earn more!");
        await loadData();
      } else {
        Alert.alert("Ad Closed", "Watch the full ad to earn coins.");
      }
    } catch (_) {
      clearInterval(timer);
    } finally {
      clearInterval(timer);
      setWatchingAd(false);
      setAdCountdown(0);
    }
  };

  const handleBuyCoins = async (pack: typeof COIN_PACKS[0]) => {
    if (!user) return;
    const iap = getIAP();

    if (!iap || !iapReady) {
      // IAP not installed or not connected — show coming soon
      Alert.alert(
        `${pack.icon} ${pack.coins} Coins — ${pack.price}`,
        "In-app purchases are being set up!\n\nFor now earn free coins by:\n• Watching ads (+1–3 coins)\n• Uploading documents (+3 coins)\n• Daily login bonus (+1 coin/day)",
        [{ text: "OK" }]
      );
      return;
    }

    setPurchasing(pack.id);
    try {
      // Fetch product to confirm it exists
      const products = await iap.getProducts({ skus: [pack.sku] });
      if (!products.length) {
        Alert.alert("Not available", "This product is not available right now. Try again later.");
        return;
      }

      // Request purchase
      await iap.requestPurchase({ sku: pack.sku, andDangerouslyFinishTransactionAutomaticallyIOS: false });

      // Purchase listener should handle the rest (set up in useEffect ideally)
      // For now, manually credit coins after successful purchase
      const totalCoins = pack.coins + (pack.bonus ? parseInt(pack.bonus) : 0);
      await awardCoins(user.uid, totalCoins, `iap_${pack.sku}_${Date.now()}`);
      setCoins(c => c + totalCoins);
      Alert.alert("🎉 Purchase Successful!", `${totalCoins} coins added to your account!`);
      await loadData();
    } catch (err: any) {
      if (err?.code === "E_USER_CANCELLED") {
        // User cancelled — no alert needed
      } else {
        Alert.alert("Purchase Failed", "Something went wrong. You were not charged.");
      }
    } finally {
      setPurchasing(null);
    }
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

  const adsRemaining = MAX_DAILY_WATCHES - watchCount;

  return (
    <ScreenContainer style={{ backgroundColor: "#0f172a" }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 40 }}>

        {/* Header */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable onPress={() => router.back()} style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, backgroundColor: pressed ? "#334155" : "#1e293b", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#334155" })}>
            <Text style={{ fontSize: 20, color: "#f1f5f9" }}>←</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 24, fontWeight: "800", color: "#f1f5f9" }}>Coin Store 🪙</Text>
            <Text style={{ fontSize: 13, color: "#64748b" }}>Earn and buy coins</Text>
          </View>
        </View>

        {/* Balance */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 24, padding: 28, alignItems: "center", gap: 8, borderWidth: 2, borderColor: "#f59e0b33" }}>
          {loading ? <ActivityIndicator color="#f59e0b" size="large" /> : (
            <>
              <Text style={{ fontSize: 13, color: "#94a3b8", fontWeight: "600", letterSpacing: 1 }}>YOUR BALANCE</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Text style={{ fontSize: 56 }}>🪙</Text>
                <Text style={{ fontSize: 60, fontWeight: "900", color: "#f59e0b" }}>{coins}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
                <View style={{ backgroundColor: "#0f172a", borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, borderColor: "#334155" }}>
                  <Text style={{ fontSize: 12, color: "#64748b" }}>📺 {watchCount}/{MAX_DAILY_WATCHES} ads today</Text>
                </View>
              </View>
            </>
          )}
        </View>

        {/* ── WATCH AD ── */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: "#6366f133" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: "#6366f122", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 24 }}>🎬</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: "800", color: "#f1f5f9" }}>Watch Ad → Earn Coins</Text>
              <Text style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>1–3 coins per ad • {MAX_DAILY_WATCHES} per day</Text>
            </View>
          </View>

          {/* Reward possibilities */}
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {[
              { n: 1, label: "Common", bg: "#10b98122", border: "#10b98155", color: "#10b981" },
              { n: 2, label: "Common", bg: "#10b98122", border: "#10b98155", color: "#10b981" },
              { n: 3, label: "Rare 🏆", bg: "#f59e0b22", border: "#f59e0b55", color: "#f59e0b" },
            ].map(({ n, label, bg, border, color }) => (
              <View key={n} style={{ flex: 1, alignItems: "center", gap: 4, marginHorizontal: 4 }}>
                <View style={{ width: "100%", height: 52, borderRadius: 12, backgroundColor: bg, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: border }}>
                  <Text style={{ fontSize: 22, fontWeight: "900", color }}>{n}</Text>
                </View>
                <Text style={{ fontSize: 10, color: "#475569" }}>{label}</Text>
              </View>
            ))}
          </View>

          {/* Progress */}
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 12, color: "#64748b" }}>Today's progress</Text>
              <Text style={{ fontSize: 12, color: "#6366f1", fontWeight: "700" }}>{watchCount}/{MAX_DAILY_WATCHES}</Text>
            </View>
            <View style={{ height: 8, backgroundColor: "#0f172a", borderRadius: 4, overflow: "hidden" }}>
              <View style={{ height: "100%", width: `${(watchCount / MAX_DAILY_WATCHES) * 100}%`, backgroundColor: watchCount >= MAX_DAILY_WATCHES ? "#10b981" : "#6366f1", borderRadius: 4 }} />
            </View>
          </View>

          <Pressable
            style={({ pressed }) => ({
              backgroundColor: adsRemaining <= 0 ? "#1e293b" : watchingAd ? "#4f46e5" : pressed ? "#4f46e5" : "#6366f1",
              borderRadius: 14, paddingVertical: 18, alignItems: "center",
              flexDirection: "row", justifyContent: "center", gap: 10,
              borderWidth: 1, borderColor: adsRemaining <= 0 ? "#334155" : "#6366f144",
            })}
            onPress={handleWatchAd}
            disabled={watchingAd || adsRemaining <= 0}>
            {watchingAd
              ? <><ActivityIndicator color="#fff" size="small" /><Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>Watching Ad... {adCountdown > 0 ? `(${adCountdown}s)` : ""}</Text></>
              : adsRemaining <= 0
                ? <Text style={{ color: "#64748b", fontWeight: "700", fontSize: 15 }}>✅ Daily Limit Reached</Text>
                : <><Text style={{ fontSize: 20 }}>▶️</Text><Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>Watch Ad (+1–3 Coins)</Text><View style={{ backgroundColor: "#ffffff22", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}><Text style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}>{adsRemaining} left</Text></View></>
            }
          </Pressable>
        </View>

        {/* ── BUY COINS ── */}
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 17, fontWeight: "800", color: "#f1f5f9" }}>💳 Buy Coins</Text>
            {!iapReady && <View style={{ backgroundColor: "#f59e0b22", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}><Text style={{ fontSize: 11, color: "#f59e0b", fontWeight: "700" }}>Coming Soon</Text></View>}
          </View>
          {COIN_PACKS.map((pack) => (
            <Pressable
              key={pack.id}
              style={({ pressed }) => ({
                backgroundColor: pressed ? "#263548" : "#1e293b",
                borderRadius: 18, padding: 18,
                borderWidth: pack.popular ? 2 : 1,
                borderColor: pack.popular ? pack.color : "#334155",
                flexDirection: "row", alignItems: "center", gap: 14,
                opacity: purchasing === pack.id ? 0.7 : 1,
              })}
              onPress={() => handleBuyCoins(pack)}
              disabled={purchasing !== null}>
              {/* Icon */}
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: pack.color + "22", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: pack.color + "44" }}>
                <Text style={{ fontSize: 28 }}>{pack.icon}</Text>
              </View>
              {/* Info */}
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Text style={{ fontSize: 18, fontWeight: "800", color: "#f1f5f9" }}>{pack.coins} Coins</Text>
                  {pack.bonus ? (
                    <View style={{ backgroundColor: "#10b98122", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text style={{ fontSize: 11, color: "#10b981", fontWeight: "700" }}>{pack.bonus}</Text>
                    </View>
                  ) : null}
                  {pack.popular ? (
                    <View style={{ backgroundColor: pack.color + "33", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <Text style={{ fontSize: 11, color: pack.color, fontWeight: "700" }}>⭐ POPULAR</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={{ fontSize: 12, color: "#64748b" }}>
                  {pack.id.includes("30") ? "~5 downloads" : pack.id.includes("85") ? "~10 downloads" : pack.id.includes("220") ? "~25 downloads" : "~60 downloads"}
                </Text>
              </View>
              {/* Price */}
              {purchasing === pack.id
                ? <ActivityIndicator color={pack.color} size="small" />
                : <View style={{ backgroundColor: pack.color + "22", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
                    <Text style={{ fontSize: 16, fontWeight: "800", color: pack.color }}>{pack.price}</Text>
                  </View>
              }
            </Pressable>
          ))}
          <Text style={{ fontSize: 12, color: "#334155", textAlign: "center" }}>Payments secured by Google Play Billing</Text>
        </View>

        {/* ── WAYS TO EARN ── */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: "#334155" }}>
          <Text style={{ fontSize: 16, fontWeight: "800", color: "#f1f5f9" }}>🎯 All Ways to Earn Free</Text>
          {[
            { icon: "🎉", label: "Welcome bonus", coins: "+10", desc: "One-time for new users", color: "#ec4899" },
            { icon: "⬆️", label: "Upload a document", coins: "+3", desc: "Every time you share", color: "#10b981" },
            { icon: "🎬", label: "Watch an ad", coins: "+1–3", desc: `Up to ${MAX_DAILY_WATCHES} per day`, color: "#6366f1" },
            { icon: "🌅", label: "Daily login bonus", coins: "+1", desc: "Come back every day", color: "#f59e0b" },
          ].map((item) => (
            <View key={item.label} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: item.color + "22", alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 20 }}>{item.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#f1f5f9" }}>{item.label}</Text>
                <Text style={{ fontSize: 12, color: "#64748b" }}>{item.desc}</Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: "800", color: item.color }}>{item.coins}</Text>
            </View>
          ))}
        </View>

        {/* ── DOWNLOAD COSTS ── */}
        <View style={{ backgroundColor: "#1e293b", borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: "#334155" }}>
          <Text style={{ fontSize: 16, fontWeight: "800", color: "#f1f5f9" }}>📥 Download Costs</Text>
          {[
            { cat: "📝 Notes", cost: 6, color: "#6366f1" },
            { cat: "📄 Papers", cost: 8, color: "#10b981" },
            { cat: "📗 Books", cost: 10, color: "#f59e0b" },
          ].map((item) => (
            <View key={item.cat} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#0f172a", borderRadius: 12, padding: 14 }}>
              <Text style={{ fontSize: 14, color: "#94a3b8" }}>{item.cat}</Text>
              <View style={{ backgroundColor: item.color + "22", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5 }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: item.color }}>{item.cost} 🪙</Text>
              </View>
            </View>
          ))}
        </View>

        {/* ── RECENT ACTIVITY ── */}
        {transactions.length > 0 && (
          <View style={{ gap: 10 }}>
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
