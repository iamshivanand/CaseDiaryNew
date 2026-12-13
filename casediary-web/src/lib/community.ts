import { pgDb } from "@/db/pgClient";
import * as pgSchema from "@/db/pgSchema";
import { inArray, asc, desc, eq } from "drizzle-orm";

export type CommunityPostRow = typeof pgSchema.community_posts.$inferSelect;

export interface EnrichedPollOption {
  id: string;
  label: string;
  sortOrder: number;
  votes: number;
  percentage: number;
}

export interface EnrichedContribution {
  id: string;
  amountInr: number;
  paymentMethod: string;
  contributorName: string;
  isAnonymous: boolean;
  status: string;
  utrReference: string | null;
  createdAt: string;
}

export interface EnrichedCommunityPost {
  id: string;
  postType: string;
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
  updatedAt: string;
  author: {
    id: string;
    name: string;
    barCouncilNumber: string | null;
    isVerified: boolean;
  };
  pollOptions: EnrichedPollOption[];
  totalVotes: number;
  userVotedOptionIds: string[];
  recentContributions: EnrichedContribution[];
}

export async function enrichCommunityPosts(
  posts: CommunityPostRow[],
  viewerUserId?: string | null
): Promise<EnrichedCommunityPost[]> {
  if (posts.length === 0) return [];

  const postIds = posts.map((p) => p.id);
  const authorIds = Array.from(new Set(posts.map((p) => p.author_user_id)));

  const [authors, options, votes, contributions] = await Promise.all([
    pgDb
      .select({
        id: pgSchema.users.id,
        name: pgSchema.users.name,
        barCouncilNumber: pgSchema.users.barCouncilNumber,
        isVerified: pgSchema.users.is_verified,
      })
      .from(pgSchema.users)
      .where(inArray(pgSchema.users.id, authorIds)),
    pgDb
      .select()
      .from(pgSchema.community_poll_options)
      .where(inArray(pgSchema.community_poll_options.post_id, postIds))
      .orderBy(asc(pgSchema.community_poll_options.sort_order)),
    pgDb
      .select()
      .from(pgSchema.community_poll_votes)
      .where(inArray(pgSchema.community_poll_votes.post_id, postIds)),
    pgDb
      .select({
        id: pgSchema.community_contributions.id,
        postId: pgSchema.community_contributions.post_id,
        contributorUserId: pgSchema.community_contributions.contributor_user_id,
        amountInr: pgSchema.community_contributions.amount_inr,
        paymentMethod: pgSchema.community_contributions.payment_method,
        isAnonymous: pgSchema.community_contributions.is_anonymous,
        status: pgSchema.community_contributions.status,
        utrReference: pgSchema.community_contributions.utr_reference,
        createdAt: pgSchema.community_contributions.created_at,
      })
      .from(pgSchema.community_contributions)
      .where(inArray(pgSchema.community_contributions.post_id, postIds))
      .orderBy(desc(pgSchema.community_contributions.created_at)),
  ]);

  const contributorIds = Array.from(
    new Set(
      contributions
        .filter((c) => !c.isAnonymous && c.contributorUserId)
        .map((c) => c.contributorUserId as string)
    )
  );

  const contributorUsers =
    contributorIds.length > 0
      ? await pgDb
          .select({ id: pgSchema.users.id, name: pgSchema.users.name })
          .from(pgSchema.users)
          .where(inArray(pgSchema.users.id, contributorIds))
      : [];

  const authorMap = new Map(authors.map((a) => [a.id, a]));
  const contributorNameMap = new Map(contributorUsers.map((u) => [u.id, u.name]));

  return posts.map((post) => {
    const author = authorMap.get(post.author_user_id) || {
      id: post.author_user_id,
      name: "Advocate",
      barCouncilNumber: null,
      isVerified: false,
    };

    const postOptions = options.filter((o) => o.post_id === post.id);
    const postVotes = votes.filter((v) => v.post_id === post.id);
    const totalVotes = postVotes.length;

    const userVotedOptionIds = viewerUserId
      ? postVotes.filter((v) => v.user_id === viewerUserId).map((v) => v.option_id)
      : [];

    const pollOptions: EnrichedPollOption[] = postOptions.map((opt) => {
      const count = postVotes.filter((v) => v.option_id === opt.id).length;
      return {
        id: opt.id,
        label: opt.label,
        sortOrder: opt.sort_order,
        votes: count,
        percentage: totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0,
      };
    });

    const recentContributions: EnrichedContribution[] = contributions
      .filter((c) => c.postId === post.id && c.status !== "failed")
      .slice(0, 10)
      .map((c) => ({
        id: c.id,
        amountInr: c.amountInr,
        paymentMethod: c.paymentMethod,
        contributorName: c.isAnonymous
          ? "Anonymous Advocate"
          : (c.contributorUserId && contributorNameMap.get(c.contributorUserId)) ||
            "Fellow Advocate",
        isAnonymous: c.isAnonymous,
        status: c.status,
        utrReference: c.utrReference,
        createdAt: c.createdAt.toISOString(),
      }));

    return {
      id: post.id,
      postType: post.post_type,
      category: post.category,
      title: post.title,
      description: post.description,
      status: post.status,
      isPinned: post.is_pinned,
      isUrgent: post.is_urgent,
      targetAmountInr: post.target_amount_inr,
      raisedAmountInr: post.raised_amount_inr,
      upiId: post.upi_id,
      upiQrUrl: post.upi_qr_url,
      attachmentUrl: post.attachment_url,
      attachmentName: post.attachment_name,
      allowMultiSelect: post.allow_multi_select,
      expiresAt: post.expires_at ? post.expires_at.toISOString() : null,
      rejectionReason: post.rejection_reason,
      createdAt: post.created_at.toISOString(),
      updatedAt: post.updated_at.toISOString(),
      author,
      pollOptions,
      totalVotes,
      userVotedOptionIds,
      recentContributions,
    };
  });
}

export const DEMO_COMMUNITY_POSTS: EnrichedCommunityPost[] = [
  {
    id: "demo-aid-1",
    postType: "monetary_aid",
    category: "Medical",
    title: "Medical Relief Fund for Adv. Suresh Verma (Tis Hazari)",
    description:
      "Senior Bar colleagues are raising support for emergency cardiac surgery for Adv. Suresh Verma's family. Verified medical records attached.",
    status: "approved",
    isPinned: true,
    isUrgent: true,
    targetAmountInr: 250000,
    raisedAmountInr: 142500,
    upiId: "suresh.verma@okaxis",
    upiQrUrl: null,
    attachmentUrl: null,
    attachmentName: "hospital_estimate.pdf",
    allowMultiSelect: false,
    expiresAt: null,
    rejectionReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    author: {
      id: "demo-senior-id",
      name: "Adv. Rajesh Sharma",
      barCouncilNumber: "D/1248/2012",
      isVerified: true,
    },
    pollOptions: [],
    totalVotes: 0,
    userVotedOptionIds: [],
    recentContributions: [
      {
        id: "demo-c1",
        amountInr: 5000,
        paymentMethod: "razorpay",
        contributorName: "Adv. Meera Nair",
        isAnonymous: false,
        status: "verified",
        utrReference: null,
        createdAt: new Date().toISOString(),
      },
      {
        id: "demo-c2",
        amountInr: 2500,
        paymentMethod: "upi_direct",
        contributorName: "Anonymous Advocate",
        isAnonymous: true,
        status: "verified",
        utrReference: "UTR412990112",
        createdAt: new Date().toISOString(),
      },
    ],
  },
  {
    id: "demo-poll-1",
    postType: "poll",
    category: "General Poll",
    title: "Bar Association Poll: Preferred Timing for Digital Cause-List Briefing?",
    description:
      "Vote on the daily chamber briefing slot for High Court & District Court updates.",
    status: "approved",
    isPinned: false,
    isUrgent: false,
    targetAmountInr: null,
    raisedAmountInr: 0,
    upiId: null,
    upiQrUrl: null,
    attachmentUrl: null,
    attachmentName: null,
    allowMultiSelect: false,
    expiresAt: null,
    rejectionReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    author: {
      id: "demo-admin-id",
      name: "Bar Welfare Admin",
      barCouncilNumber: "D/0001/2005",
      isVerified: true,
    },
    pollOptions: [
      { id: "opt-1", label: "08:30 AM (Pre-Court)", sortOrder: 0, votes: 42, percentage: 60 },
      { id: "opt-2", label: "01:30 PM (Lunch Recess)", sortOrder: 1, votes: 18, percentage: 26 },
      { id: "opt-3", label: "05:30 PM (Evening Review)", sortOrder: 2, votes: 10, percentage: 14 },
    ],
    totalVotes: 70,
    userVotedOptionIds: [],
    recentContributions: [],
  },
];
