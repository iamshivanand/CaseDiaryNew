import React, { useContext, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Modal,
  Alert,
  Linking,
  ActivityIndicator,
  Switch,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import * as DocumentPicker from "expo-document-picker";
import { ThemeContext } from "../../Providers/ThemeProvider";
import {
  CommunityPost,
  fetchCommunityFeed,
  submitCommunityPost,
  submitUpiContributionPledge,
  uploadCommunityProof,
  voteOnCommunityPoll,
} from "../../utils/communityService";
import { getApiBaseUrl } from "../../utils/cloudSyncService";

export const CommunityBoardScreen: React.FC = () => {
  const { theme } = useContext(ThemeContext);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | "monetary_aid" | "notice" | "poll" | "mine">(
    "all"
  );

  // Submit modal state
  const [submitVisible, setSubmitVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [postType, setPostType] = useState<"monetary_aid" | "notice" | "poll">("monetary_aid");
  const [category, setCategory] = useState("Medical");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [upiId, setUpiId] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [allowMultiSelect, setAllowMultiSelect] = useState(false);
  const [multiSelections, setMultiSelections] = useState<Record<string, string[]>>({});

  // Contribute modal state
  const [contribPost, setContribPost] = useState<CommunityPost | null>(null);
  const [contribAmount, setContribAmount] = useState("500");
  const [utrRef, setUtrRef] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [contribLoading, setContribLoading] = useState(false);

  const loadFeed = async () => {
    setLoading(true);
    try {
      const data = await fetchCommunityFeed(
        activeTab === "mine" ? { mine: true } : { type: activeTab }
      );
      setPosts(data);
    } catch (err: any) {
      Alert.alert("Community Board", err?.message || "Unable to load posts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, [activeTab]);

  const handlePickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/*"],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const uploaded = await uploadCommunityProof({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
      });
      setAttachmentUrl(uploaded.attachmentUrl);
      setAttachmentName(uploaded.attachmentName);
      Alert.alert("Uploaded", `Attached ${uploaded.attachmentName}`);
    } catch (err: any) {
      Alert.alert("Upload Failed", err?.message || "Could not upload document");
    }
  };

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) {
      Alert.alert("Required", "Please enter a title and description.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitCommunityPost({
        postType,
        category,
        title: title.trim(),
        description: description.trim(),
        targetAmountInr: targetAmount ? Number(targetAmount) : null,
        upiId: upiId.trim() || undefined,
        attachmentUrl: attachmentUrl || undefined,
        attachmentName: attachmentName || undefined,
        allowMultiSelect: postType === "poll" ? allowMultiSelect : false,
        pollOptions: postType === "poll" ? pollOptions.filter((o) => o.trim()) : undefined,
      });
      Alert.alert("Submitted", res.message || "Sent for Admin approval.");
      setSubmitVisible(false);
      setTitle("");
      setDescription("");
      setTargetAmount("");
      setUpiId("");
      setAttachmentUrl("");
      setAttachmentName("");
      setActiveTab("mine");
      loadFeed();
    } catch (err: any) {
      Alert.alert("Submission Failed", err?.message || "Unable to submit");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (postId: string, optionIds: string[]) => {
    if (optionIds.length === 0) return;
    try {
      const updated = await voteOnCommunityPoll(postId, optionIds);
      if (updated) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      }
    } catch (err: any) {
      Alert.alert("Vote", err?.message || "Unable to record vote");
    }
  };

  const handlePayViaUpiApp = async () => {
    if (!contribPost?.upiId) {
      Alert.alert("UPI Unavailable", "No UPI ID listed. Use Web Razorpay checkout below.");
      return;
    }
    const url = `upi://pay?pa=${encodeURIComponent(contribPost.upiId)}&pn=${encodeURIComponent(
      contribPost.author.name
    )}&am=${encodeURIComponent(contribAmount || "500")}&cu=INR`;
    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
    } else {
      Alert.alert("UPI App", `Send ₹${contribAmount} to ${contribPost.upiId} and enter UTR below.`);
    }
  };

  const handleOpenWebRazorpay = async () => {
    const baseUrl = await getApiBaseUrl();
    Linking.openURL(`${baseUrl}/community`);
  };

  const handleSubmitUtr = async () => {
    if (!contribPost) return;
    setContribLoading(true);
    try {
      const res = await submitUpiContributionPledge(contribPost.id, {
        amountInr: Number(contribAmount || 0),
        utrReference: utrRef.trim(),
        isAnonymous,
      });
      Alert.alert("Thank You", res.message || "UPI pledge submitted for verification.");
      setContribPost(null);
      setUtrRef("");
      loadFeed();
    } catch (err: any) {
      Alert.alert("Contribution", err?.message || "Failed to submit pledge");
    } finally {
      setContribLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.headerRow}>
        <Text style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}>
          Admin-verified Aid, Notices & Polls
        </Text>
        <TouchableOpacity style={styles.submitBtn} onPress={() => setSubmitVisible(true)}>
          <Ionicons name="add-circle-outline" size={16} color="#0f172a" />
          <Text style={styles.submitBtnText}>Submit Request</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll}>
        {[
          { id: "all", label: "All" },
          { id: "monetary_aid", label: "Monetary Aid" },
          { id: "notice", label: "Notices" },
          { id: "poll", label: "Polls" },
          { id: "mine", label: "My Requests" },
        ].map((t) => (
          <TouchableOpacity
            key={t.id}
            onPress={() => setActiveTab(t.id as any)}
            style={[
              styles.tabPill,
              {
                backgroundColor:
                  activeTab === t.id ? "#f59e0b" : theme.colors.cardBackground,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: activeTab === t.id ? "#0f172a" : theme.colors.text,
              }}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#f59e0b" />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.feedContent}>
          {posts.map((post) => {
            const pct =
              post.targetAmountInr && post.targetAmountInr > 0
                ? Math.min(100, Math.round((post.raisedAmountInr / post.targetAmountInr) * 100))
                : 0;
            const hasVoted = (post.userVotedOptionIds || []).length > 0;

            return (
              <View
                key={post.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.colors.cardBackground,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.cardTop}>
                  <Text style={styles.typeTag}>{post.postType.replace("_", " ").toUpperCase()}</Text>
                  <Text style={[styles.catText, { color: theme.colors.textSecondary }]}>
                    {post.category}
                  </Text>
                </View>

                <Text style={[styles.cardTitle, { color: theme.colors.text }]}>{post.title}</Text>
                <Text style={[styles.cardDesc, { color: theme.colors.textSecondary }]}>
                  {post.description}
                </Text>

                {post.postType === "monetary_aid" && post.targetAmountInr && (
                  <View style={styles.aidBox}>
                    <Text style={[styles.aidText, { color: theme.colors.text }]}>
                      Raised ₹{post.raisedAmountInr.toLocaleString("en-IN")} / ₹
                      {post.targetAmountInr.toLocaleString("en-IN")} ({pct}%)
                    </Text>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${pct}%` }]} />
                    </View>
                    {post.status === "approved" && (
                      <TouchableOpacity
                        style={styles.contribBtn}
                        onPress={() => setContribPost(post)}
                      >
                        <Text style={styles.contribBtnText}>Contribute Now</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {post.postType === "poll" && post.pollOptions.length > 0 && (
                  <View style={{ gap: 8, marginTop: 10 }}>
                    {post.pollOptions.map((opt) => {
                      const selectedMulti = multiSelections[post.id] || [];
                      const isSelected =
                        post.userVotedOptionIds.includes(opt.id) ||
                        selectedMulti.includes(opt.id);
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          disabled={hasVoted || post.status !== "approved"}
                          onPress={() => {
                            if (post.allowMultiSelect) {
                              setMultiSelections((prev) => {
                                const cur = prev[post.id] || [];
                                return {
                                  ...prev,
                                  [post.id]: cur.includes(opt.id)
                                    ? cur.filter((x) => x !== opt.id)
                                    : [...cur, opt.id],
                                };
                              });
                            } else {
                              handleVote(post.id, [opt.id]);
                            }
                          }}
                          style={[
                            styles.pollBtn,
                            {
                              borderColor: isSelected ? "#f59e0b" : theme.colors.border,
                            },
                          ]}
                        >
                          <Text style={{ color: theme.colors.text, fontWeight: "600", fontSize: 13 }}>
                            {opt.label}
                          </Text>
                          {hasVoted && (
                            <Text style={{ color: "#f59e0b", fontWeight: "700", fontSize: 12 }}>
                              {opt.percentage}% ({opt.votes})
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                    {post.allowMultiSelect &&
                      !hasVoted &&
                      (multiSelections[post.id] || []).length > 0 && (
                        <TouchableOpacity
                          style={styles.submitBtn}
                          onPress={() => handleVote(post.id, multiSelections[post.id] || [])}
                        >
                          <Text style={styles.submitBtnText}>Submit Multi-Choice Vote</Text>
                        </TouchableOpacity>
                      )}
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Submit Modal */}
      <Modal visible={submitVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.cardBackground }]}>
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              Submit for Admin Approval
            </Text>
            <View style={styles.rowGap}>
              {(["monetary_aid", "notice", "poll"] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => setPostType(t)}
                  style={[
                    styles.miniPill,
                    { backgroundColor: postType === t ? "#f59e0b" : theme.colors.background },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700" }}>
                    {t === "monetary_aid" ? "Aid" : t.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              placeholder="Title"
              placeholderTextColor="#94a3b8"
              value={title}
              onChangeText={setTitle}
              style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
            />
            <TextInput
              placeholder="Description & details..."
              placeholderTextColor="#94a3b8"
              value={description}
              onChangeText={setDescription}
              multiline
              style={[
                styles.input,
                { height: 80, color: theme.colors.text, borderColor: theme.colors.border },
              ]}
            />
            {postType === "monetary_aid" && (
              <>
                <TextInput
                  placeholder="Target Amount (INR)"
                  placeholderTextColor="#94a3b8"
                  keyboardType="numeric"
                  value={targetAmount}
                  onChangeText={setTargetAmount}
                  style={[
                    styles.input,
                    { color: theme.colors.text, borderColor: theme.colors.border },
                  ]}
                />
                <TextInput
                  placeholder="UPI ID (e.g. advocate@okaxis)"
                  placeholderTextColor="#94a3b8"
                  value={upiId}
                  onChangeText={setUpiId}
                  style={[
                    styles.input,
                    { color: theme.colors.text, borderColor: theme.colors.border },
                  ]}
                />
              </>
            )}
            {postType === "poll" && (
              <>
                <View style={styles.switchRow}>
                  <Text style={{ color: theme.colors.text, fontSize: 12 }}>
                    Allow multiple choices
                  </Text>
                  <Switch value={allowMultiSelect} onValueChange={setAllowMultiSelect} />
                </View>
                {pollOptions.map((opt, idx) => (
                  <TextInput
                    key={idx}
                    placeholder={`Option ${idx + 1}`}
                    placeholderTextColor="#94a3b8"
                    value={opt}
                    onChangeText={(txt) => {
                      const next = [...pollOptions];
                      next[idx] = txt;
                      setPollOptions(next);
                    }}
                    style={[
                      styles.input,
                      { color: theme.colors.text, borderColor: theme.colors.border },
                    ]}
                  />
                ))}
                {pollOptions.length < 6 && (
                  <TouchableOpacity
                    onPress={() => setPollOptions((prev) => [...prev, ""])}
                  >
                    <Text style={{ color: "#f59e0b", fontWeight: "700", fontSize: 12 }}>
                      + Add Option
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}
            {postType !== "poll" && (
              <TouchableOpacity style={styles.attachBtn} onPress={handlePickDocument}>
                <Ionicons name="document-attach-outline" size={16} color="#f59e0b" />
                <Text style={{ color: theme.colors.text, fontSize: 12, fontWeight: "600" }}>
                  {attachmentName || "Attach Supporting Proof (PDF/Image)"}
                </Text>
              </TouchableOpacity>
            )}
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setSubmitVisible(false)}>
                <Text style={{ color: theme.colors.textSecondary, fontWeight: "600" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleSubmit}
                disabled={submitting}
              >
                <Text style={styles.submitBtnText}>
                  {submitting ? "Sending..." : "Submit"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Contribute Modal */}
      <Modal visible={Boolean(contribPost)} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.cardBackground }]}>
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              Contribute to Relief Fund
            </Text>
            <TextInput
              placeholder="Amount (INR)"
              keyboardType="numeric"
              value={contribAmount}
              onChangeText={setContribAmount}
              style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
            />
            <View style={styles.switchRow}>
              <Text style={{ color: theme.colors.text, fontSize: 12 }}>Contribute anonymously</Text>
              <Switch value={isAnonymous} onValueChange={setIsAnonymous} />
            </View>
            <TouchableOpacity style={styles.upiBtn} onPress={handlePayViaUpiApp}>
              <Text style={styles.submitBtnText}>Open UPI App ({contribPost?.upiId || "UPI"})</Text>
            </TouchableOpacity>
            <TextInput
              placeholder="Enter UTR / Transaction Ref after UPI payment"
              placeholderTextColor="#94a3b8"
              value={utrRef}
              onChangeText={setUtrRef}
              style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
            />
            <TouchableOpacity
              style={styles.contribBtn}
              onPress={handleSubmitUtr}
              disabled={contribLoading}
            >
              <Text style={styles.contribBtnText}>
                {contribLoading ? "Submitting..." : "Submit UPI Pledge"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.rzpLink} onPress={handleOpenWebRazorpay}>
              <Text style={{ color: "#f59e0b", fontWeight: "700", fontSize: 12 }}>
                Or Pay via Razorpay on Web Portal →
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setContribPost(null)} style={{ alignSelf: "center" }}>
              <Text style={{ color: theme.colors.textSecondary }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  headerSubtitle: { fontSize: 12, fontWeight: "600" },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#f59e0b",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  submitBtnText: { color: "#0f172a", fontWeight: "800", fontSize: 12 },
  tabScroll: { maxHeight: 48, paddingHorizontal: 16, marginTop: 10 },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
    alignSelf: "center",
  },
  centerBox: { flex: 1, justifyContent: "center", alignItems: "center" },
  feedContent: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  typeTag: { fontSize: 10, fontWeight: "800", color: "#f59e0b" },
  catText: { fontSize: 11, fontWeight: "600" },
  cardTitle: { fontSize: 15, fontWeight: "700" },
  cardDesc: { fontSize: 13, marginTop: 4 },
  aidBox: { marginTop: 12, gap: 8 },
  aidText: { fontSize: 12, fontWeight: "700" },
  progressTrack: {
    height: 8,
    backgroundColor: "#e2e8f0",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: "#10b981" },
  contribBtn: {
    backgroundColor: "#059669",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  contribBtnText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  pollBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: { borderRadius: 16, padding: 18, gap: 10 },
  modalTitle: { fontSize: 16, fontWeight: "800" },
  rowGap: { flexDirection: "row", gap: 8 },
  miniPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  attachBtn: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 16 },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  upiBtn: { backgroundColor: "#f59e0b", paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  rzpLink: { alignSelf: "center", paddingVertical: 4 },
});
