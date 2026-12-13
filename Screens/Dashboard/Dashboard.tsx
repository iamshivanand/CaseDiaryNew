import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { format } from "date-fns";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState, useEffect, useCallback, useContext } from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  Platform,
  Pressable,
  DeviceEventEmitter,
  Alert,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  LinearTransition,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";

import * as db from "../../DataBase";
import { useTranslation } from "../../Providers/LanguageProvider";
import { CommunityFloatingBanner } from "../CommonComponents/CommunityFloatingBanner";
import { ThemeContext } from "../../Providers/ThemeProvider";
import { useToast } from "../../Providers/ToastContext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CaseData, CaseDataScreen } from "../../Types/appTypes";
import { CASE_UPDATED_EVENT } from "../../utils/caseEvents";
import { mapCaseDbToScreen } from "../../utils/caseMapper";
import {
  getCurrentUserId,
  formatDate,
  getLocalDateString,
  normalizeDateToYYYYMMDD,
} from "../../utils/commonFunctions";
import dbCacheManager from "../../utils/dbCacheManager";
import { exportDailyCauseListToPdf } from "../../utils/pdfExporter";
import { promptClientNotification } from "../../utils/whatsappNotifier";
import { emitter } from "../../utils/event-emitter";
import UpdateHearingPopup from "../CaseDetailsScreen/components/UpdateHearingPopup";
import { VoiceCaseNoteModal } from "../CommonComponents/VoiceCaseNoteModal";
import NewCaseCard from "../CasesList/components/NewCaseCard";
import { useAdTrigger } from "../CommonComponents/AdManager";
import { CauseListCustomizerModal } from "../CommonComponents/CauseListCustomizerModal";
import { SkeletonCard } from "../CommonComponents/SkeletonLoader";
import SectionHeader from "../CommonComponents/SectionHeader";
import VoiceSearchBar from "../CommonComponents/VoiceSearchBar";
import NotificationBellButton from "../CommonComponents/NotificationBellButton";

import { syncCasesToCloud } from "../../utils/cloudSyncService";

const WelcomeCard = () => {
  const { theme } = useContext(ThemeContext);
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const [userName, setUserName] = useState("User");
  const [isCloudLinked, setIsCloudLinked] = useState(false);
  const [chamberName, setChamberName] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const today = new Date();
  const formattedDate = format(today, "eeee, MMMM d, yyyy");

  const checkCloudStatus = async () => {
    try {
      const token = await AsyncStorage.getItem("@auth_token");
      const chamber = await AsyncStorage.getItem("@chamber_name");
      const user = await AsyncStorage.getItem("@user_name");
      setIsCloudLinked(!!token);
      setChamberName(chamber || null);
      if (user) setUserName(user);
    } catch (e) {
      console.warn("Failed checking cloud status:", e);
    }
  };

  useEffect(() => {
    checkCloudStatus();
    emitter.on("authChange", checkCloudStatus);
    return () => {
      emitter.off("authChange", checkCloudStatus);
    };
  }, []);

  const handleSyncPress = async () => {
    if (!isCloudLinked) {
      // Navigate to Login screen to link device
      navigation.navigate("Login");
      return;
    }

    setIsSyncing(true);
    try {
      const res = await syncCasesToCloud();
      if (res.success) {
        DeviceEventEmitter.emit(CASE_UPDATED_EVENT);
        Alert.alert(
          "Cloud Sync Complete",
          `All courtroom cases are safely backed up to ${chamberName || "your Chamber"}!`
        );
      } else {
        Alert.alert("Sync Issue", res.error || "Could not complete cloud sync.");
      }
    } catch (err: any) {
      Alert.alert("Offline", "Working in offline mode. Cases remain saved locally.");
    } finally {
      setIsSyncing(false);
    }
  };

  const getGreeting = () => {
    const hours = new Date().getHours();
    if (hours >= 5 && hours < 12) {
      return { text: t("dash_greeting_morning"), emoji: "☀️" };
    } else if (hours >= 12 && hours < 17) {
      return { text: t("dash_greeting_afternoon"), emoji: "🌤️" };
    } else if (hours >= 17 && hours < 21) {
      return { text: t("dash_greeting_evening"), emoji: "🌆" };
    } else {
      return { text: t("dash_greeting_evening"), emoji: "🌙" };
    }
  };

  const greeting = getGreeting();

  const welcomeGradient = theme.dark
    ? ["#312E81", "#0F172A"]
    : ["#6366F1", "#312E81"];

  return (
    <LinearGradient
      colors={welcomeGradient as [string, string]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[
        styles.welcomeCard,
        {
          borderBottomWidth: 0,
        },
      ]}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={[styles.welcomeTitle, { color: "#FFFFFF" }]}>
            {greeting.emoji} {greeting.text}, {userName}!
          </Text>
          <Text
            style={[
              styles.welcomeSubtitle,
              { color: "rgba(255, 255, 255, 0.85)" },
            ]}
          >
            {formattedDate}
          </Text>

          {/* Cloud Status Badge */}
          <TouchableOpacity
            onPress={handleSyncPress}
            disabled={isSyncing}
            activeOpacity={0.8}
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: isCloudLinked
                ? "rgba(16, 185, 129, 0.2)"
                : "rgba(245, 158, 11, 0.25)",
              borderColor: isCloudLinked
                ? "rgba(16, 185, 129, 0.4)"
                : "rgba(245, 158, 11, 0.5)",
              borderWidth: 1,
              borderRadius: 16,
              paddingHorizontal: 10,
              paddingVertical: 4,
              marginTop: 8,
              alignSelf: "flex-start",
            }}
          >
            {isSyncing ? (
              <ActivityIndicator
                size="small"
                color="#FFFFFF"
                style={{ marginRight: 6 }}
              />
            ) : (
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: isCloudLinked ? "#10B981" : "#F59E0B",
                  marginRight: 6,
                }}
              />
            )}
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 11,
                fontWeight: "600",
                letterSpacing: 0.2,
              }}
            >
              {isSyncing
                ? "Syncing Cases..."
                : isCloudLinked
                ? `Cloud Synced • ${chamberName || "Chamber"}`
                : "Courtroom Offline Mode • Tap to Link Cloud"}
            </Text>
          </TouchableOpacity>
        </View>
        <View
          style={{
            backgroundColor: "rgba(255, 255, 255, 0.2)",
            borderRadius: 20,
            padding: 2,
          }}
        >
          <NotificationBellButton color="#FFFFFF" size={22} />
        </View>
      </View>
    </LinearGradient>
  );
};

const QuickActionButton = ({
  icon,
  text,
  onPress,
  color,
  badgeCount,
  badgeColor,
}: any) => {
  const { theme } = useContext(ThemeContext);
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: scale.value }],
    };
  });

  return (
    <Pressable
      onPressIn={() => {
        scale.value = withSpring(0.93, { damping: 15, stiffness: 200 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 15, stiffness: 200 });
      }}
      onPress={onPress}
      style={{ flex: 1 }}
    >
      <Animated.View
        style={[
          styles.quickAction,
          {
            backgroundColor: theme.colors.cardBackground,
            borderColor: theme.dark
              ? "rgba(255, 255, 255, 0.08)"
              : "rgba(0, 0, 0, 0.04)",
            borderWidth: 1,
            overflow: "hidden", // Clip absolute watermark within rounded borders
            margin: 0,
            width: "100%",
          },
          animatedStyle,
        ]}
      >
        {/* Notification badge with count */}
        {badgeCount !== undefined && badgeCount > 0 && (
          <View
            style={{
              position: "absolute",
              top: 5,
              right: 5,
              backgroundColor: badgeColor || "#EF4444",
              minWidth: 18,
              height: 18,
              borderRadius: 9,
              paddingHorizontal: 4,
              justifyContent: "center",
              alignItems: "center",
              zIndex: 10,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: 0.2,
              shadowRadius: 2,
              elevation: 3,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 9.5, fontWeight: "800" }}>
              {badgeCount > 99 ? "99+" : badgeCount}
            </Text>
          </View>
        )}

        {/* Subtle Background Watermark Icon */}
        <Ionicons
          name={icon}
          size={46}
          color={color}
          style={{
            position: "absolute",
            right: -6,
            bottom: -6,
            opacity: theme.dark ? 0.06 : 0.03,
          }}
        />

        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: `${color}12`,
            justifyContent: "center",
            alignItems: "center",
            marginBottom: 6,
            zIndex: 2,
          }}
        >
          <Ionicons name={icon} size={19} color={color} />
        </View>
        <Text
          style={[
            styles.quickActionText,
            { color: theme.colors.text, zIndex: 2 },
          ]}
          numberOfLines={2}
          ellipsizeMode="tail"
        >
          {text}
        </Text>
      </Animated.View>
    </Pressable>
  );
};

const BackupReminderBanner = () => {
  const navigation = useNavigation<any>();
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    const checkBackupStatus = async () => {
      try {
        const now = new Date();
        const todayStr = getLocalDateString(now);
        const lastBackup = await AsyncStorage.getItem("@last_backup_timestamp");
        if (!lastBackup) {
          setShowBanner(true);
          return;
        }
        const lastDate = new Date(lastBackup);
        const lastBackupDateStr = getLocalDateString(lastDate);
        // Daily backup reminder is shown if not backed up today
        if (todayStr !== lastBackupDateStr) {
          setShowBanner(true);
        } else {
          setShowBanner(false);
        }
      } catch (e) {
        console.warn("Failed to check backup timestamp:", e);
      }
    };
    checkBackupStatus();
  }, []);

  const handleBackupNow = async () => {
    navigation.navigate("SettingsScreen" as any);
  };

  if (!showBanner) return null;

  return (
    <View
      style={{
        backgroundColor: "#FEF3C7",
        borderColor: "#F59E0B",
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
        marginBottom: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          flex: 1,
          flexShrink: 1,
          marginRight: 10,
        }}
      >
        <Ionicons
          name="shield-checkmark"
          size={24}
          color="#D97706"
          style={{ marginRight: 10, flexShrink: 0 }}
        />
        <View style={{ flex: 1, flexShrink: 1 }}>
          <Text
            style={{
              fontWeight: "700",
              fontSize: 13,
              color: "#92400E",
              marginBottom: 2,
            }}
          >
            Daily Backup Reminder
          </Text>
          <Text
            style={{ fontSize: 11.5, color: "#B45309", lineHeight: 15 }}
            numberOfLines={2}
          >
            Keep your cases safe. Export a local backup daily.
          </Text>
        </View>
      </View>
      <TouchableOpacity
        onPress={handleBackupNow}
        style={{
          backgroundColor: "#D97706",
          paddingHorizontal: 14,
          paddingVertical: 7,
          borderRadius: 8,
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: "#FFF", fontWeight: "700", fontSize: 12 }}>
          Backup
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const QuickActionsGrid = () => {
  const { theme } = useContext(ThemeContext);
  const navigation = useNavigation<any>();
  const { t } = useTranslation();
  const [yesterdayCount, setYesterdayCount] = useState(0);
  const [undatedCount, setUndatedCount] = useState(0);

  const [countsLoaded, setCountsLoaded] = useState(false);

  const fetchCounts = async () => {
    try {
      const yCount = await db.getYesterdaysCasesCount();
      const uCount = await db.getUndatedCasesCount();
      setYesterdayCount(yCount);
      setUndatedCount(uCount);
      setCountsLoaded(true);
    } catch (e) {
      console.error("Error fetching quick action counts:", e);
    }
  };

  useFocusEffect(
    useCallback(() => {
      if (dbCacheManager.shouldRefreshCounts(countsLoaded)) {
        fetchCounts();
      }
    }, [countsLoaded])
  );

  useEffect(() => {
    let isMounted = true;
    const sub = DeviceEventEmitter.addListener(CASE_UPDATED_EVENT, () => {
      if (isMounted) fetchCounts();
    });
    return () => {
      isMounted = false;
      if (sub && typeof sub.remove === "function") sub.remove();
    };
  }, []);

  const actions = [
    {
      icon: "add-circle",
      text: t("dash_add_case"),
      onPress: () => navigation.navigate("AddCase" as any),
      color: "#00CC44",
    },
    {
      icon: "folder-open",
      text: t("dash_view_all_cases"),
      onPress: () => navigation.navigate("AllCases" as any),
      color: "#007BFF",
    },
    {
      icon: "briefcase",
      text: t("dash_drafts_hub") || "Document Hub",
      onPress: () => navigation.navigate("DraftsHub" as any),
      color: "#8B5CF6",
    },
    {
      icon: "camera",
      text: "PDF Scanner",
      onPress: () => navigation.navigate("PdfScanner" as any),
      color: "#EC4899",
    },
    {
      icon: "calendar",
      text: t("dash_yesterdays_cases"),
      onPress: () => navigation.navigate("YesterdaysCases" as any),
      color: "#007BFF",
      badgeCount: yesterdayCount,
      badgeColor: "#F97316",
    },
    {
      icon: "alert-circle",
      text: t("dash_undated_cases"),
      onPress: () => navigation.navigate("UndatedCases" as any),
      color: "#FF6B00",
      badgeCount: undatedCount,
      badgeColor: "#EF4444",
    },
  ];

  return (
    <View style={{ marginBottom: 8 }}>
      <BackupReminderBanner />
      <View style={{ marginTop: 12, marginBottom: 10, paddingHorizontal: 2 }}>
        <Text
          style={[
            styles.sectionTitle,
            { color: theme.colors.text, marginTop: 0, marginBottom: 0 },
          ]}
        >
          {t("dash_quick_actions")}
        </Text>
      </View>
      <View
        style={[
          styles.quickActionsContainer,
          { marginHorizontal: -4 },
        ]}
      >
        {actions.map((action) => (
          <View
            key={action.text}
            style={{ width: "50%", padding: 4 }}
          >
            <QuickActionButton {...action} />
          </View>
        ))}
      </View>
    </View>
  );
};

const AnimatedNewCaseCard = ({
  caseDetails,
  onUpdateHearingPress,
  onLongPress,
  index,
}: any) => {
  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      layout={LinearTransition.springify().damping(20)}
      style={{ marginVertical: 2 }}
    >
      <NewCaseCard
        caseDetails={caseDetails}
        onUpdateHearingPress={onUpdateHearingPress}
        onLongPress={onLongPress}
        marginHorizontal={0}
      />
    </Animated.View>
  );
};

const TodaysCasesSection = () => {
  const { theme } = useContext(ThemeContext);
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [todaysCases, setTodaysCases] = useState<CaseDataScreen[]>([]);
  const [loading, setLoading] = useState(true);
  const navigation = useNavigation<any>();
  const { showAdWithPreload } = useAdTrigger();
  const [isPopupVisible, setPopupVisible] = useState(false);
  const [isNoteModalVisible, setNoteModalVisible] = useState(false);
  const [selectedCase, setSelectedCase] = useState<CaseDataScreen | null>(null);
  const [noteCase, setNoteCase] = useState<CaseDataScreen | null>(null);
  const [isCauseListModalVisible, setIsCauseListModalVisible] = useState(false);

  const fetchTodaysCases = async () => {
    try {
      const dbCases = await db.getCases(null, -1, 0, { dateFilter: "today" });
      const mappedCases: CaseDataScreen[] = dbCases.map(mapCaseDbToScreen);
      setTodaysCases(mappedCases);
    } catch (error) {
      console.error("Error fetching today's cases:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTodaysCases();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (dbCacheManager.shouldRefreshCases(!loading)) {
        fetchTodaysCases();
      }
    }, [loading])
  );

  useEffect(() => {
    let isMounted = true;
    const sub = DeviceEventEmitter.addListener(CASE_UPDATED_EVENT, () => {
      if (isMounted) fetchTodaysCases();
    });
    return () => {
      isMounted = false;
      if (sub && typeof sub.remove === "function") sub.remove();
    };
  }, []);

  const handleUpdateHearing = (caseDetails: CaseDataScreen) => {
    setSelectedCase(caseDetails);
    setPopupVisible(true);
  };

  const handleSaveHearing = async (
    notes: string,
    nextHearingDate: Date,
    userId: number,
    dateFeeCollectedToday?: number,
    totalFeeCollectedToday?: number,
    paymentMode?: string,
    paymentNotes?: string
  ) => {
    if (!selectedCase || !selectedCase.id) return;
    const caseId = parseInt(selectedCase.id.toString(), 10);
    if (isNaN(caseId)) return;

    try {
      const caseExists = await db.getCaseById(caseId);
      if (!caseExists) {
        console.error("Case not found");
        return;
      }

      const nowIso = new Date().toISOString();
      const modeTag = paymentMode ? paymentMode : "Cash";
      const noteTag =
        paymentNotes && paymentNotes.trim() ? ` - ${paymentNotes.trim()}` : "";

      if (notes && notes.trim()) {
        await db.addCaseTimelineEvent({
          case_id: caseId,
          hearing_date: nowIso,
          notes: notes.trim(),
          event_type: "hearing_proceeding",
        });
      }

      if (dateFeeCollectedToday && dateFeeCollectedToday > 0) {
        await db.addCaseTimelineEvent({
          case_id: caseId,
          hearing_date: nowIso,
          notes: `Fee Payment Received (Date Fee): ₹${dateFeeCollectedToday.toLocaleString("en-IN")} [Mode: ${modeTag}]${noteTag}`,
          event_type: "date_fee_payment",
          amount: dateFeeCollectedToday,
          payment_mode: modeTag,
        });
      }

      if (totalFeeCollectedToday && totalFeeCollectedToday > 0) {
        await db.addCaseTimelineEvent({
          case_id: caseId,
          hearing_date: nowIso,
          notes: `Fee Payment Received (Total Retainer): ₹${totalFeeCollectedToday.toLocaleString("en-IN")} [Mode: ${modeTag}]${noteTag}`,
          event_type: "total_fee_payment",
          amount: totalFeeCollectedToday,
          payment_mode: modeTag,
        });
      }

      const updatedDateFeeCollected =
        ((caseExists as any).date_fee_collected || 0) +
        (dateFeeCollectedToday || 0);
      const updatedTotalFeePaid =
        (caseExists.fee_paid || 0) + (totalFeeCollectedToday || 0);
      const targetDateFee = (caseExists as any).date_fee || 0;
      const isDateFeePaidNow =
        targetDateFee > 0 && updatedDateFeeCollected >= targetDateFee
          ? 1
          : (caseExists as any).date_fee_paid || 0;

      await db.updateCase(
        caseId,
        {
          NextDate: getLocalDateString(nextHearingDate),
          ...(dateFeeCollectedToday && dateFeeCollectedToday > 0
            ? {
                date_fee_collected: updatedDateFeeCollected,
                date_fee_paid: isDateFeePaidNow,
              }
            : {}),
          ...(totalFeeCollectedToday && totalFeeCollectedToday > 0
            ? { fee_paid: updatedTotalFeePaid }
            : {}),
        },
        userId
      );

      fetchTodaysCases();

      const formattedNextDate = formatDate(getLocalDateString(nextHearingDate));
      showToast({
        title: "Hearing Updated",
        message: `Next hearing set to ${formattedNextDate}`,
        type: "success",
      });

      setTimeout(() => {
        promptClientNotification(
          caseId,
          getLocalDateString(nextHearingDate),
          notes
        );
      }, 500);
    } catch (error) {
      console.error("Error updating hearing:", error);
    }
  };

  const handleShareCauseList = () => {
    if (todaysCases.length === 0) {
      Alert.alert(
        "Empty Cause List",
        "There are no cases scheduled for today to export."
      );
      return;
    }
    setIsCauseListModalVisible(true);
  };

  const handleGenerateCauseList = async (
    selectedFields: string[],
    sortField?: string,
    sortDirection?: "asc" | "desc"
  ) => {
    try {
      await showAdWithPreload("rewarded", async (success) => {
        if (success) {
          try {
            const todayStr = format(new Date(), "eeee, MMMM d, yyyy");
            const filteredDbCases = await db.getCases(null, -1, 0, {
              dateFilter: "today",
            });
            await exportDailyCauseListToPdf(
              filteredDbCases,
              todayStr,
              navigation,
              selectedFields,
              sortField,
              sortDirection
            );
          } catch (error) {
            Alert.alert(
              "Export Failed",
              "Could not compile the daily cause list PDF."
            );
          }
        }
      });
    } catch (adError) {
      console.warn("Ad preloading or display encountered an error:", adError);
    }
  };

  return (
    <View>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
          marginTop: 18,
          paddingHorizontal: 2,
        }}
      >
        <Text
          style={[
            styles.sectionTitle,
            { color: theme.colors.text, marginTop: 0, marginBottom: 0 },
          ]}
        >
          {t("dash_todays_cases")}
        </Text>
        {todaysCases.length > 0 && (
          <TouchableOpacity
            testID="share-today-list-btn"
            onPress={handleShareCauseList}
            activeOpacity={0.9}
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: theme.colors.primary,
              paddingVertical: 8,
              paddingHorizontal: 14,
              borderRadius: 20,
              shadowColor: theme.colors.primary,
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.15,
              shadowRadius: 4,
              elevation: 2,
            }}
          >
            <Ionicons
              name="share-social"
              size={16}
              color="#FFF"
              style={{ marginRight: 4 }}
            />
            <Text style={{ color: "#FFF", fontSize: 12, fontWeight: "bold" }}>
              {t("dash_share_list")}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      {loading ? (
        <View style={{ marginTop: 4 }}>
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : todaysCases.length > 0 ? (
        todaysCases.map((caseData, index) => (
          <AnimatedNewCaseCard
            key={`today-case-${caseData.id || index}`}
            caseDetails={caseData}
            onUpdateHearingPress={() => handleUpdateHearing(caseData)}
            onLongPress={() => {
              setNoteCase(caseData);
              setNoteModalVisible(true);
            }}
            index={index}
          />
        ))
      ) : (
        <View
          style={{
            padding: 24,
            alignItems: "center",
            backgroundColor: theme.colors.cardBackground,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: theme.colors.border,
            marginTop: 10,
          }}
        >
          <Ionicons
            name="calendar-outline"
            size={40}
            color={theme.colors.textSecondary}
            style={{ marginBottom: 8, opacity: 0.6 }}
          />
          <Text
            style={{
              color: theme.colors.textSecondary,
              textAlign: "center",
              fontSize: 15,
              fontWeight: "500",
            }}
          >
            {t("dash_no_cases")}
          </Text>
        </View>
      )}
      {selectedCase && (
        <UpdateHearingPopup
          visible={isPopupVisible}
          onClose={() => setPopupVisible(false)}
          currentNextDate={selectedCase.NextDate || selectedCase.nextHearing}
          onSave={async (
            notes,
            nextHearingDate,
            dateFeeCollectedToday,
            totalFeeCollectedToday,
            paymentMode,
            paymentNotes
          ) =>
            handleSaveHearing(
              notes,
              nextHearingDate,
              await getCurrentUserId(),
              dateFeeCollectedToday,
              totalFeeCollectedToday,
              paymentMode,
              paymentNotes
            )
          }
        />
      )}
      {noteCase && (
        <VoiceCaseNoteModal
          visible={isNoteModalVisible}
          caseId={parseInt(noteCase.id.toString(), 10)}
          caseTitle={noteCase.title || "Legal Matter"}
          existingNextHearingDate={noteCase.nextHearing}
          onClose={() => {
            setNoteModalVisible(false);
            setNoteCase(null);
          }}
          onSave={async (data) => {
            const caseId = parseInt(noteCase.id.toString(), 10);
            if (isNaN(caseId)) return;
            const nowIso = new Date().toISOString();
            if (data.notes && data.notes.trim()) {
              await db.addCaseTimelineEvent({
                case_id: caseId,
                hearing_date: nowIso,
                notes: data.notes.trim(),
                event_type: "hearing_note",
              });
            }
            if (data.updateNextDate && data.nextHearingDate) {
              await db.updateCase(
                caseId,
                { NextDate: data.nextHearingDate },
                await getCurrentUserId()
              );
            }
            setNoteModalVisible(false);
            setNoteCase(null);
            fetchTodaysCases();
          }}
        />
      )}
      <CauseListCustomizerModal
        visible={isCauseListModalVisible}
        onClose={() => setIsCauseListModalVisible(false)}
        onGenerate={handleGenerateCauseList}
        title="Customize Today's Cause List"
      />
    </View>
  );
};

const DashboardScreen = () => {
  const { theme } = useContext(ThemeContext);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearchStart = (query: string) => {
    setSearchQuery(query);
    if (query && query.length > 0) {
      navigation.navigate("SearchTab", {
        screen: "SearchScreen",
        params: { initialQuery: query, autoFocus: true, fromDashboard: true },
      });
    }
  };

  const handleFocus = () => {
    navigation.navigate("SearchTab", {
      screen: "SearchScreen",
      params: {
        initialQuery: searchQuery,
        autoFocus: true,
        fromDashboard: true,
      },
    });
  };

  return (
    <View
      style={[
        styles.safeArea,
        {
          backgroundColor: theme.colors.background,
          paddingTop: Math.max(insets.top, Platform.OS === "android" ? 10 : 0),
        },
      ]}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <CommunityFloatingBanner />
          <WelcomeCard />
          <VoiceSearchBar
            value={searchQuery}
            onChangeText={handleSearchStart}
            onFocus={handleFocus}
            placeholder="🎙️ Search cases by name, CNR, or client..."
            onClear={() => setSearchQuery("")}
          />
          <QuickActionsGrid />
          <TodaysCasesSection />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  welcomeCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
  welcomeTitle: {
    fontSize: 22,
    fontWeight: "bold",
  },
  welcomeSubtitle: {
    fontSize: 16,
    marginTop: 4,
  },
  quickActionsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  quickAction: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    minHeight: 88,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  quickActionIcon: {
    fontSize: 20,
  },
  quickActionText: {
    fontSize: 11.5,
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 15,
  },

  adLabel: {
    fontSize: 12,
    fontWeight: "bold",
    marginBottom: 8,
  },
  adMessage: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 12,
  },
  adButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  adButtonText: {
    fontWeight: "bold",
    fontSize: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 12,
    marginTop: 8,
  },
});

export default DashboardScreen;
