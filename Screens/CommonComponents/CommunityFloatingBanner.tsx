import React, { useContext, useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useNavigation } from "@react-navigation/native";
import { ThemeContext } from "../../Providers/ThemeProvider";
import { CommunityPost, fetchCommunityFeed } from "../../utils/communityService";

export const CommunityFloatingBanner: React.FC = () => {
  const { theme } = useContext(ThemeContext);
  const navigation = useNavigation<any>();
  const [pinnedPost, setPinnedPost] = useState<CommunityPost | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchCommunityFeed({ pinned: true })
      .then((posts) => {
        if (active && posts.length > 0) {
          setPinnedPost(posts[0]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (dismissed || !pinnedPost) {
    return (
      <TouchableOpacity
        style={[
          styles.compactBar,
          {
            backgroundColor: theme.colors.cardBackground,
            borderColor: theme.colors.border,
          },
        ]}
        onPress={() => navigation.navigate("CommunityBoard")}
      >
        <View style={styles.rowLeft}>
          <Ionicons name="megaphone-outline" size={18} color="#f59e0b" />
          <Text style={[styles.compactText, { color: theme.colors.text }]}>
            Bar Community & Aid Noticeboard
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={theme.colors.textSecondary} />
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.banner}>
      <TouchableOpacity
        style={styles.bannerContent}
        onPress={() => navigation.navigate("CommunityBoard")}
      >
        <View style={styles.badgeRow}>
          <Text style={styles.badgeText}>
            {pinnedPost.isUrgent ? "URGENT BAR NOTICE" : "PINNED NOTICE"}
          </Text>
          <Text style={styles.categoryText}>{pinnedPost.category}</Text>
        </View>
        <Text style={styles.titleText} numberOfLines={1}>
          {pinnedPost.title}
        </Text>
        <Text style={styles.descText} numberOfLines={1}>
          {pinnedPost.description}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => setDismissed(true)}
        style={styles.closeBtn}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="close" size={18} color="#92400e" />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  compactBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  compactText: {
    fontSize: 13,
    fontWeight: "600",
  },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#fef3c7",
    borderColor: "#f59e0b",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  bannerContent: {
    flex: 1,
    paddingRight: 8,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  badgeText: {
    backgroundColor: "#f59e0b",
    color: "#0f172a",
    fontSize: 10,
    fontWeight: "800",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  categoryText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#92400e",
  },
  titleText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0f172a",
  },
  descText: {
    fontSize: 12,
    color: "#451a03",
    marginTop: 2,
  },
  closeBtn: {
    padding: 2,
  },
});
