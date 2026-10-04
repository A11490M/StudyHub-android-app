import {
  View, Text, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, Modal, Linking
} from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthContext } from "@/lib/auth-context";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  getUserProfile, updateUserCoins,
  addCoinTransaction, getCoinTransactions,
  type CoinTransaction,
} from "@/lib/firestore-service";
import { useRouter } from "expo-router";

import { showRewardedAd } from "@/lib/admob";

// ── IAP packages ─────────────────────────────────────────────────────────
const IAP_PACKAGES = [
  { id: "coins_50",   coins: 50,   price: "₹29",  label: "Starter",  icon: "🪙", popular: false },
  { id: "coins_150",  coins: 150,  price: "₹79",  label: "Popular",  icon: "💰", popular: true  },
  { id: "coins_350",  coins: 350,  price: "₹149", label: "Value",    icon: "💎", popular: false },
  { id: "coins_800",  coins: 800,  price: "₹299", label: "Pro",      icon: "👑", popular: false },
];

// ── How to earn coins ─────────────────────────────────────────────────────
const EARN_WAYS = [
  { icon: "🎁", label: "Daily Bonus",      coins: "+5",  desc: "Login every day"            },
  { icon: "📺", label: "Watch Ad",         coins: "+1-3", desc: "Watch a short video"       },
  { icon: "⬆️", label: "Upload Document", coins: "+3",  desc: "Share study materia"      },
  { icon: "⭐", label: "Get 5-star Rating",coins: "+2",  desc: "When others rate your doc"  },
  { icon: "👥", label: "Invite a Friend",  coins: "+10", desc: "Coming soon"                },
];

// ── How to spend coins ────────────────────────────────────────────────────
const SPEND_WAYS = [
  { icon: "📝", label: "Download Notes",  coins: "6🪙",  desc: "Per document" },
  { icon: "📄", label: "Download Papers", coins: "8🪙",  desc: "Per document" },
  { icon: "📗", label: "Download Books",  coins: "10🪙", desc: "Per document" },
];

export default function CoinCentreScreen() {
  const { user } = useAuthContext();
  const router = useRouter();
  const [coins, setCoins] = useState(0);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [txLoading, setTxLoading] = useState(true);
  const [adLoading, setAdLoading] = useState(false);
  const [lastBonus, setLastBonus] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"earn" | "spend" | "history" | "buy">("earn");
  const [buyModal, setBuyModal] = useState<typeof IAP_PACKAGES[0] | null>(null);


  const loadData = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const profile = await getUserProfile(user.uid);
      setCoins((profile as any)?.coins ?? 0);
      setLastBonus((profile as any)?.lastDailyBonus ?? null);
    } catch {}
    finally { setLoading(false); }

    try {
      const txs = await getCoinTransactions(user.uid);
      setTransactions(txs);
    } catch {}
    finally { setTxLoading(false); }
  }, [user]);

  useEffect(() => {
    loadData();
    return () => {};
  }, [loadData]);

  const canBonus = () => !lastBonus || new Date().toDateString() !== new Date(lastBonus).toDateString();

  const awardCoins = async (amount: number, reason: string) => {
    const nc = coins + amount;
    setCoins(nc);
    if (user?.uid) {
      await updateUserCoins(user.uid, nc).catch(() => {});
      await addCoinTransaction(user.uid, { type: "earn", amount, reason }).catch(() => {});
      setTransactions(prev => [{
        id: Date.now().toString(), userId: user.uid!, type: "earn",
        amount, reason, createdAt: { toDate: () => new Date() }
      }, ...prev]);
    }
  };

  const handleBonus = async () => {
    if (!canBonus()) { Alert.alert("Already Claimed ✅", "Come back tomorrow for another +5 coins!"); return; }
    await awardCoins(5, "Daily bonus");
    setLastBonus(new Date().toISOString());
    if (user?.uid) await updateUserCoins(user.uid, coins + 5, new Date().toISOString()).catch(() => {});
    Alert.alert("🎉 Daily Bonus!", "+5 coins added!");
  };

  const handleWatchAd = async () => {
    setAdLoading(true);
    try {
      const earned = await showRewardedAd();
      if (earned > 0) {
        await awardCoins(earned, "Watched ad");
        Alert.alert("🎉 Reward!", `+${earned} coin${earned > 1 ? "s" : ""} earned!`);
      } else {
        Alert.alert(
          "No Ad Available",
          "No ads available right now.\n\nThis can happen if:\n• AdMob is still reviewing your app\n• No ad fill in your region at this time\n\nTry again in a few minutes."
        );
      }
    } catch {
      Alert.alert("Error", "Something went wrong. Try again.");
    } finally {
      setAdLoading(false);
    }
  };

  const handleBuy = (pkg: typeof IAP_PACKAGES[0]) => {
    // Show confirmation — real IAP to be wired via Play Console
    Alert.alert(
      `Buy ${pkg.coins} Coins`,
      `You'll be charged ${pkg.price} for ${pkg.coins} coins.\n\nThis will open Google Play billing.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: `Pay ${pkg.price}`,
          onPress: () => {
            setBuyModal(null);
            Alert.alert(
              "Coming Soon 🚧",
              "In-app purchases will be available once the app is published to Google Play Store.\n\nFor now, earn coins by uploading documents, watching ads, and claiming daily bonuses!",
              [{ text: "OK" }]
            );
          },
        },
      ]
    );
  };

  const formatDate = (ts: any) => {
    try {
      const d = ts?.toDate ? ts.toDate() : new Date(ts);
      return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    } catch { return ""; }
  };

  const TABS = [
    { key: "earn",    label: "Earn",    icon: "⚡" },
    { key: "spend",   label: "Spend",   icon: "🛒" },
    { key: "buy",     label: "Buy",     icon: "💳" },
    { key: "history", label: "History", icon: "📋" },
  ] as const;

  if (loading) {
    return (
      <ScreenContainer className="items-center justify-center">
        <ActivityIndicator size="large" color="#0a7ea4" />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      {/* Header */}
      <View className="bg-surface border-b border-border px-4 pt-4 pb-4">
        <View className="flex-row items-center gap-3 mb-4">
          <TouchableOpacity onPress={() => router.back()} className="w-9 h-9 items-center justify-center rounded-full bg-background border border-border">
            <Text className="text-foreground text-base">←</Text>
          </TouchableOpacity>
          <Text className="text-xl font-bold text-foreground">Coin Centre</Text>
        </View>

        {/* Balance card */}
        <View className="bg-primary rounded-2xl p-5 items-center gap-1">
          <Text className="text-background/70 text-sm font-semibold">Your Balance</Text>
          <View className="flex-row items-center gap-2">
            <Text className="text-5xl font-bold text-background">{coins}</Text>
            <Text className="text-3xl">🪙</Text>
          </View>
          <Text className="text-background/60 text-xs mt-1">1 coin ≈ ₹0.10 value</Text>
        </View>

        {/* Quick actions */}
        <View className="flex-row gap-2 mt-3">
          <TouchableOpacity
            className={`flex-1 py-3 rounded-xl border items-center ${canBonus() ? "bg-success/10 border-success/40" : "bg-surface border-border"}`}
            onPress={handleBonus} activeOpacity={0.8}
          >
            <Text className="text-lg">{canBonus() ? "🎁" : "✅"}</Text>
            <Text className={`text-xs font-bold mt-0.5 ${canBonus() ? "text-success" : "text-muted"}`}>
              {canBonus() ? "Claim +5" : "Claimed"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            className={`flex-1 py-3 rounded-xl border items-center ${adLoading ? "bg-surface border-border" : "bg-primary/10 border-primary/30"}`}
            onPress={handleWatchAd} disabled={adLoading} activeOpacity={0.8}
          >
            {adLoading ? <ActivityIndicator size="small" color="#0a7ea4" /> : <Text className="text-lg">📺</Text>}
            <Text className="text-xs font-bold mt-0.5 text-primary">{adLoading ? "Loading..." : "Watch Ad"}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Tabs */}
      <View className="flex-row bg-surface border-b border-border">
        {TABS.map(tab => (
          <TouchableOpacity
            key={tab.key}
            className={`flex-1 py-3 items-center border-b-2 ${activeTab === tab.key ? "border-primary" : "border-transparent"}`}
            onPress={() => setActiveTab(tab.key)}
            activeOpacity={0.8}
          >
            <Text className="text-base">{tab.icon}</Text>
            <Text className={`text-xs font-bold mt-0.5 ${activeTab === tab.key ? "text-primary" : "text-muted"}`}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} showsVerticalScrollIndicator={false}>

        {/* ── EARN ── */}
        {activeTab === "earn" && (
          <View className="gap-3">
            <Text className="text-xs font-bold text-muted uppercase tracking-widest mb-1">Ways to Earn Coins</Text>

            {/* Daily bonus */}
            <TouchableOpacity
              className={`rounded-2xl p-4 border ${canBonus() ? "bg-success/10 border-success/30" : "bg-surface border-border"}`}
              onPress={handleBonus} activeOpacity={0.8}
            >
              <View className="flex-row items-center gap-4">
                <View className="w-12 h-12 bg-success/20 rounded-xl items-center justify-center"><Text className="text-2xl">🎁</Text></View>
                <View className="flex-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-base font-bold text-foreground">Daily Bonus</Text>
                    {canBonus() && <View className="bg-success px-2 py-0.5 rounded-full"><Text className="text-xs font-bold text-background">Available!</Text></View>}
                  </View>
                  <Text className="text-sm text-muted mt-0.5">Login every day to claim +5 coins</Text>
                </View>
                <Text className="text-base font-bold text-success">+5🪙</Text>
              </View>
            </TouchableOpacity>

            {/* Watch ad */}
            <TouchableOpacity
              className="bg-surface rounded-2xl p-4 border border-border"
              onPress={handleWatchAd} disabled={adLoading} activeOpacity={0.8}
            >
              <View className="flex-row items-center gap-4">
                <View className="w-12 h-12 bg-primary/10 rounded-xl items-center justify-center">
                  {adLoading ? <ActivityIndicator size="small" color="#0a7ea4" /> : <Text className="text-2xl">📺</Text>}
                </View>
                <View className="flex-1">
                  <Text className="text-base font-bold text-foreground">Watch a Video Ad</Text>
                  <Text className="text-sm text-muted mt-0.5">Watch a short 15–30 sec ad</Text>
                </View>
                <Text className="text-base font-bold text-primary">+1-3🪙</Text>
              </View>
            </TouchableOpacity>

            {/* Other earn ways */}
            {EARN_WAYS.slice(2).map(w => (
              <View key={w.label} className="bg-surface rounded-2xl p-4 border border-border">
                <View className="flex-row items-center gap-4">
                  <View className="w-12 h-12 bg-warning/10 rounded-xl items-center justify-center"><Text className="text-2xl">{w.icon}</Text></View>
                  <View className="flex-1">
                    <Text className="text-base font-bold text-foreground">{w.label}</Text>
                    <Text className="text-sm text-muted mt-0.5">{w.desc}</Text>
                  </View>
                  <Text className="text-base font-bold text-warning">{w.coins}🪙</Text>
                </View>
              </View>
            ))}

            <View className="bg-primary/10 border border-primary/20 rounded-xl p-4 mt-2">
              <Text className="text-sm font-bold text-primary mb-1">💡 Pro Tip</Text>
              <Text className="text-sm text-foreground leading-5">Upload quality study materials and earn +3 coins per upload. Get 5-star ratings to earn bonus coins too!</Text>
            </View>
          </View>
        )}

        {/* ── SPEND ── */}
        {activeTab === "spend" && (
          <View className="gap-3">
            <Text className="text-xs font-bold text-muted uppercase tracking-widest mb-1">How to Use Coins</Text>

            {SPEND_WAYS.map(s => (
              <View key={s.label} className="bg-surface rounded-2xl p-4 border border-border">
                <View className="flex-row items-center gap-4">
                  <View className="w-12 h-12 bg-error/10 rounded-xl items-center justify-center"><Text className="text-2xl">{s.icon}</Text></View>
                  <View className="flex-1">
                    <Text className="text-base font-bold text-foreground">{s.label}</Text>
                    <Text className="text-sm text-muted mt-0.5">{s.desc}</Text>
                  </View>
                  <Text className="text-base font-bold text-error">{s.coins}</Text>
                </View>
              </View>
            ))}

            {/* Balance indicator */}
            <View className="bg-surface rounded-2xl p-4 border border-border mt-2">
              <Text className="text-sm font-bold text-foreground mb-3">Your Balance</Text>
              <View className="flex-row items-center justify-between mb-2">
                <Text className="text-sm text-muted">Available coins</Text>
                <Text className="text-base font-bold text-foreground">{coins} 🪙</Text>
              </View>
              <View className="h-2 bg-border rounded-full overflow-hidden">
                <View className="h-full bg-primary rounded-full" style={{ width: `${Math.min((coins / 100) * 100, 100)}%` }} />
              </View>
              <Text className="text-xs text-muted mt-2">
                {coins >= 10 ? `You can download ${Math.floor(coins / 10)} books, ${Math.floor(coins / 8)} papers, or ${Math.floor(coins / 6)} notes` : "Earn more coins to download documents"}
              </Text>
            </View>

            <TouchableOpacity
              className="bg-primary rounded-2xl py-4 items-center"
              onPress={() => setActiveTab("buy")}
              activeOpacity={0.85}
            >
              <Text className="text-base font-bold text-background">💳 Buy More Coins</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── BUY ── */}
        {activeTab === "buy" && (
          <View className="gap-3">
            <Text className="text-xs font-bold text-muted uppercase tracking-widest mb-1">Buy Coins</Text>

            {IAP_PACKAGES.map(pkg => (
              <TouchableOpacity
                key={pkg.id}
                className={`rounded-2xl p-4 border ${pkg.popular ? "border-primary bg-primary/5" : "bg-surface border-border"}`}
                onPress={() => handleBuy(pkg)}
                activeOpacity={0.8}
              >
                <View className="flex-row items-center gap-4">
                  <View className={`w-14 h-14 rounded-xl items-center justify-center ${pkg.popular ? "bg-primary/20" : "bg-warning/10"}`}>
                    <Text className="text-3xl">{pkg.icon}</Text>
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-center gap-2">
                      <Text className="text-base font-bold text-foreground">{pkg.coins} Coins</Text>
                      {pkg.popular && <View className="bg-primary px-2 py-0.5 rounded-full"><Text className="text-xs font-bold text-background">Best Value</Text></View>}
                    </View>
                    <Text className="text-sm text-muted mt-0.5">{pkg.label} pack</Text>
                  </View>
                  <View className={`px-4 py-2 rounded-xl ${pkg.popular ? "bg-primary" : "bg-surface border border-border"}`}>
                    <Text className={`text-base font-bold ${pkg.popular ? "text-background" : "text-foreground"}`}>{pkg.price}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}

            <View className="bg-warning/10 border border-warning/20 rounded-xl p-4 mt-2">
              <Text className="text-sm font-bold text-warning mb-1">🚧 Coming Soon</Text>
              <Text className="text-sm text-foreground leading-5">
                In-app purchases will be activated once the app is live on Google Play Store. For now, earn coins for free through daily bonuses, ads, and uploads!
              </Text>
            </View>

            <View className="bg-surface rounded-xl p-4 border border-border">
              <Text className="text-xs font-bold text-muted uppercase tracking-widest mb-3">Why Buy Coins?</Text>
              {["🔓 Unlock premium study materials", "📥 Download without limits", "⚡ Skip the wait — access instantly", "💎 Support content creators"].map(f => (
                <Text key={f} className="text-sm text-foreground py-1">{f}</Text>
              ))}
            </View>
          </View>
        )}

        {/* ── HISTORY ── */}
        {activeTab === "history" && (
          <View className="gap-3">
            <Text className="text-xs font-bold text-muted uppercase tracking-widest mb-1">Transaction History</Text>

            {txLoading ? (
              <View className="py-12 items-center"><ActivityIndicator size="large" color="#0a7ea4" /></View>
            ) : transactions.length === 0 ? (
              <View className="items-center py-16 gap-3">
                <Text className="text-5xl">📋</Text>
                <Text className="text-base font-bold text-foreground">No transactions yet</Text>
                <Text className="text-sm text-muted text-center">Earn your first coins by claiming the daily bonus!</Text>
                <TouchableOpacity className="bg-primary px-6 py-3 rounded-xl mt-2" onPress={() => setActiveTab("earn")} activeOpacity={0.85}>
                  <Text className="text-sm font-bold text-background">Earn Coins →</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {/* Summary */}
                <View className="flex-row gap-3 mb-2">
                  {[
                    { label: "Total Earned", value: transactions.filter(t => t.type === "earn").reduce((s, t) => s + t.amount, 0), color: "text-success" },
                    { label: "Total Spent",  value: transactions.filter(t => t.type === "spend").reduce((s, t) => s + t.amount, 0), color: "text-error" },
                  ].map(s => (
                    <View key={s.label} className="flex-1 bg-surface rounded-xl p-3 border border-border items-center">
                      <Text className={`text-xl font-bold ${s.color}`}>{s.value}🪙</Text>
                      <Text className="text-xs text-muted mt-0.5">{s.label}</Text>
                    </View>
                  ))}
                </View>

                {transactions.map(tx => (
                  <View key={tx.id} className="bg-surface rounded-xl p-4 border border-border flex-row items-center gap-3">
                    <View className={`w-10 h-10 rounded-full items-center justify-center ${tx.type === "earn" ? "bg-success/15" : "bg-error/15"}`}>
                      <Text className="text-lg">{tx.type === "earn" ? "⬆️" : "⬇️"}</Text>
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-bold text-foreground">{tx.reason}</Text>
                      <Text className="text-xs text-muted mt-0.5">{formatDate(tx.createdAt)}</Text>
                    </View>
                    <Text className={`text-base font-bold ${tx.type === "earn" ? "text-success" : "text-error"}`}>
                      {tx.type === "earn" ? "+" : "-"}{tx.amount}🪙
                    </Text>
                  </View>
                ))}
              </>
            )}
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}
