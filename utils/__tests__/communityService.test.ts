import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  fetchCommunityFeed,
  submitCommunityPost,
  voteOnCommunityPoll,
  submitUpiContributionPledge,
} from "../communityService";

jest.mock("../cloudSyncService", () => ({
  getApiBaseUrl: jest.fn().mockResolvedValue("http://localhost:3000"),
}));

describe("communityService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue("test-jwt-token");
    global.fetch = jest.fn();
  });

  it("fetches pinned community posts with auth header", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        posts: [{ id: "p1", title: "Relief Fund", isPinned: true }],
      }),
    });

    const posts = await fetchCommunityFeed({ pinned: true });
    expect(posts).toHaveLength(1);
    expect(posts[0].id).toBe("p1");
    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/community?pinned=true",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          Authorization: "Bearer test-jwt-token",
        }),
      })
    );
  });

  it("submits a monetary aid request for admin approval", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, message: "Submitted!" }),
    });

    const res = await submitCommunityPost({
      postType: "monetary_aid",
      category: "Medical",
      title: "Urgent Relief",
      description: "Hospital support",
      targetAmountInr: 50000,
      upiId: "adv@okaxis",
    });

    expect(res.success).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/community",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("records a poll vote and returns updated post", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        post: { id: "poll-1", userVotedOptionIds: ["opt-1"] },
      }),
    });

    const updated = await voteOnCommunityPoll("poll-1", ["opt-1"]);
    expect(updated?.userVotedOptionIds).toEqual(["opt-1"]);
  });

  it("submits a UPI pledge with UTR reference", async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, message: "Pledge recorded" }),
    });

    const res = await submitUpiContributionPledge("aid-1", {
      amountInr: 1000,
      utrReference: "UTR123456789",
      isAnonymous: true,
    });
    expect(res.success).toBe(true);
  });
});
