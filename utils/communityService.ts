import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiBaseUrl } from "./cloudSyncService";

export interface CommunityPost {
  id: string;
  postType: "monetary_aid" | "notice" | "poll";
  category: string;
  title: string;
  description: string;
  status: string;
  isPinned: boolean;
  isUrgent: boolean;
  targetAmountInr: number | null;
  raisedAmountInr: number;
  upiId: string | null;
  upiQrUrl: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  allowMultiSelect: boolean;
  expiresAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  author: {
    id: string;
    name: string;
    barCouncilNumber: string | null;
    isVerified: boolean;
  };
  pollOptions: Array<{
    id: string;
    label: string;
    sortOrder: number;
    votes: number;
    percentage: number;
  }>;
  totalVotes: number;
  userVotedOptionIds: string[];
  recentContributions: Array<{
    id: string;
    amountInr: number;
    paymentMethod: string;
    contributorName: string;
    isAnonymous: boolean;
    status: string;
  }>;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem("@auth_token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchCommunityFeed(params?: {
  type?: string;
  pinned?: boolean;
  mine?: boolean;
  search?: string;
}): Promise<CommunityPost[]> {
  const baseUrl = await getApiBaseUrl();
  const qs = new URLSearchParams();
  if (params?.type && params.type !== "all") qs.set("type", params.type);
  if (params?.pinned) qs.set("pinned", "true");
  if (params?.mine) qs.set("mine", "true");
  if (params?.search) qs.set("search", params.search);

  const headers = await getAuthHeaders();
  const res = await fetch(`${baseUrl}/api/community?${qs.toString()}`, {
    method: "GET",
    headers,
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Failed to load community feed");
  }
  return data.posts || [];
}

export async function uploadCommunityProof(file: {
  uri: string;
  name: string;
  mimeType?: string;
}): Promise<{ attachmentUrl: string; attachmentName: string }> {
  const baseUrl = await getApiBaseUrl();
  const token = await AsyncStorage.getItem("@auth_token");
  const formData = new FormData();
  formData.append("file", {
    uri: file.uri,
    name: file.name,
    type: file.mimeType || "application/pdf",
  } as any);

  const res = await fetch(`${baseUrl}/api/community/upload`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Failed to upload proof");
  }
  return {
    attachmentUrl: data.attachmentUrl,
    attachmentName: data.attachmentName,
  };
}

export async function submitCommunityPost(payload: {
  postType: "monetary_aid" | "notice" | "poll";
  category: string;
  title: string;
  description: string;
  targetAmountInr?: number | null;
  upiId?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  allowMultiSelect?: boolean;
  expiresAt?: string | null;
  pollOptions?: string[];
}): Promise<{ success: boolean; message?: string }> {
  const baseUrl = await getApiBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${baseUrl}/api/community`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Failed to submit community post");
  }
  return data;
}

export async function voteOnCommunityPoll(
  postId: string,
  optionIds: string[]
): Promise<CommunityPost | null> {
  const baseUrl = await getApiBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${baseUrl}/api/community/${postId}/vote`, {
    method: "POST",
    headers,
    body: JSON.stringify({ optionIds }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Failed to record vote");
  }
  return data.post || null;
}

export async function submitUpiContributionPledge(
  postId: string,
  payload: { amountInr: number; utrReference: string; isAnonymous: boolean }
): Promise<{ success: boolean; message?: string; post?: CommunityPost }> {
  const baseUrl = await getApiBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${baseUrl}/api/community/${postId}/contribute`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      mode: "upi_pledge",
      ...payload,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || "Failed to submit UPI pledge");
  }
  return data;
}
