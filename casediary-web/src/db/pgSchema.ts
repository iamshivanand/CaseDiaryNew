import {
  pgTable,
  serial,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  real,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// ============================================================================
// 1. MULTI-TENANT CHAMBERS & SUBSCRIPTION PLANS
// ============================================================================
export const chambers = pgTable("chambers", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(), // e.g., "Sharma & Associates"
  plan_tier: varchar("plan_tier", { length: 50 }).default("solo").notNull(), // "solo" | "chamber_pro" | "firm_enterprise"
  plan_status: varchar("plan_status", { length: 50 }).default("active").notNull(), // "active" | "trial" | "past_due" | "cancelled"
  max_seats: integer("max_seats").default(1).notNull(), // Solo: 1, Pro: 5, Enterprise: 25+
  storage_limit_mb: integer("storage_limit_mb").default(5120).notNull(), // 5GB default
  billing_cycle: varchar("billing_cycle", { length: 20 }).default("monthly").notNull(), // "monthly" | "yearly"
  trial_ends_at: timestamp("trial_ends_at"),
  subscription_expires_at: timestamp("subscription_expires_at"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

// ============================================================================
// 2. ADVOCATE USERS & AUTHENTICATION
// ============================================================================
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).unique(),
  phone: varchar("phone", { length: 20 }).unique(),
  password_hash: text("password_hash"), // Secure hash for web credentials
  barCouncilNumber: varchar("barCouncilNumber", { length: 100 }), // e.g. "D/1234/2018"
  chamberAddress: text("chamberAddress"),
  role: varchar("role", { length: 50 }).default("senior_advocate").notNull(), // "senior_advocate" | "junior_advocate" | "clerk" | "admin"
  avatar_url: text("avatar_url"),
  is_verified: boolean("is_verified").default(false).notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

// ============================================================================
// 3. CHAMBER TEAM MEMBERSHIP & ROLES
// ============================================================================
export const chamber_members = pgTable(
  "chamber_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamber_id: uuid("chamber_id")
      .references(() => chambers.id, { onDelete: "cascade" })
      .notNull(),
    user_id: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    role: varchar("role", { length: 50 }).default("Junior Advocate").notNull(), // "Senior Advocate", "Junior Advocate", "Court Clerk / Munshi"
    barCouncilNumber: varchar("barCouncilNumber", { length: 100 }),
    phone: varchar("phone", { length: 20 }),
    email: varchar("email", { length: 255 }),
    assigned_courts: text("assigned_courts"), // "Tis Hazari, High Court of Delhi"
    status: varchar("status", { length: 50 }).default("Active").notNull(), // "Active" | "On Leave" | "Invited"
    joined_at: timestamp("joined_at").defaultNow().notNull(),
  },
  (table) => ({
    chamberIdx: index("idx_chamber_members_chamber").on(table.chamber_id),
    userIdx: index("idx_chamber_members_user").on(table.user_id),
  })
);

// ============================================================================
// 4. CASES (100% PARITY WITH MOBILE SQLite + CLOUD SYNC METADATA)
// ============================================================================
export const cases = pgTable(
  "cases",
  {
    id: serial("id").primaryKey(),
    uniqueId: text("uniqueId").unique().notNull(), // Client UUID for non-conflicting sync
    chamber_id: uuid("chamber_id").references(() => chambers.id, {
      onDelete: "cascade",
    }),
    user_id: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    assigned_member_id: uuid("assigned_member_id").references(() => users.id, {
      onDelete: "set null",
    }),

    CaseTitle: text("CaseTitle"),
    ClientName: text("ClientName"),
    OnBehalfOf: text("OnBehalfOf"), // Petitioner / Respondent / Accused
    CNRNumber: text("CNRNumber"),
    case_number: text("case_number"),
    case_year: integer("case_year"),
    session_trial_number: text("session_trial_number"),

    court_id: integer("court_id"),
    court_name: text("court_name"),
    case_type_id: integer("case_type_id"),
    case_type_name: text("case_type_name"),

    dateFiled: text("dateFiled"),
    NextDate: text("NextDate"), // YYYY-MM-DD
    PreviousDate: text("PreviousDate"), // YYYY-MM-DD
    StatuteOfLimitations: text("StatuteOfLimitations"),

    crime_number: text("crime_number"),
    crime_year: integer("crime_year"),
    police_station_name: text("police_station_name"),
    district_name: text("district_name"),
    Undersection: text("Undersection"),

    FirstParty: text("FirstParty"),
    OppositeParty: text("OppositeParty"),
    Accussed: text("Accussed"),
    ClientContactNumber: text("ClientContactNumber"),

    JudgeName: text("JudgeName"),
    OpposingCounsel: text("OpposingCounsel"),
    OppositeAdvocate: text("OppositeAdvocate"),
    OppAdvocateContactNumber: text("OppAdvocateContactNumber"),

    CaseStatus: text("CaseStatus").default("Open"), // Open, In Progress, Reserved, Disposed
    Priority: text("Priority").default("Medium"), // High, Medium, Low
    case_stage: text("case_stage"), // Arguments, Evidence, Notice, etc.

    total_fee: integer("total_fee").default(0),
    fee_paid: integer("fee_paid").default(0),
    date_fee: real("date_fee").default(0),
    date_fee_collected: real("date_fee_collected").default(0),
    date_fee_paid: integer("date_fee_paid").default(0),

    CaseDescription: text("CaseDescription"),
    CaseNotes: text("CaseNotes"),

    // Cloud Sync & Integrity Flags
    is_deleted: boolean("is_deleted").default(false).notNull(), // Soft deletion for sync
    sync_version: integer("sync_version").default(1).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    uniqueIdIdx: index("idx_cases_unique_id").on(table.uniqueId),
    chamberIdx: index("idx_cases_chamber").on(table.chamber_id),
    userIdx: index("idx_cases_user").on(table.user_id),
    nextDateIdx: index("idx_cases_next_date").on(table.NextDate),
    updatedAtIdx: index("idx_cases_updated_at").on(table.updated_at),
  })
);

// ============================================================================
// 5. CASE TIMELINE (HEARINGS, ORDERS, PROCEEDINGS, FEES)
// ============================================================================
export const case_timeline = pgTable(
  "case_timeline",
  {
    id: serial("id").primaryKey(),
    uniqueId: text("uniqueId").unique().notNull(), // Client UUID
    case_unique_id: text("case_unique_id")
      .references(() => cases.uniqueId, { onDelete: "cascade" })
      .notNull(),
    hearing_date: text("hearing_date").notNull(),
    notes: text("notes"),
    event_type: varchar("event_type", { length: 50 }).default("hearing"), // hearing | order | fee | adjournment
    amount: real("amount"),
    payment_mode: varchar("payment_mode", { length: 50 }),
    is_deleted: boolean("is_deleted").default(false).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    timelineCaseIdx: index("idx_timeline_case_unique").on(table.case_unique_id),
    timelineDateIdx: index("idx_timeline_date").on(table.hearing_date),
  })
);

// ============================================================================
// 6. CASE DOCUMENTS & VAULT
// ============================================================================
export const case_documents = pgTable(
  "case_documents",
  {
    id: serial("id").primaryKey(),
    uniqueId: text("uniqueId").unique().notNull(),
    case_unique_id: text("case_unique_id")
      .references(() => cases.uniqueId, { onDelete: "cascade" })
      .notNull(),
    stored_filename: text("stored_filename").notNull(),
    original_display_name: text("original_display_name").notNull(),
    file_type: varchar("file_type", { length: 50 }),
    file_size: integer("file_size"),
    file_url: text("file_url"), // S3 / MinIO / Local cloud storage URL
    category: varchar("category", { length: 50 }).default("general"),
    user_id: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    is_deleted: boolean("is_deleted").default(false).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    docCaseIdx: index("idx_documents_case_unique").on(table.case_unique_id),
  })
);

// ============================================================================
// 7. LEGAL DRAFTING STUDIO (TIPTAP DOCUMENT DRAFTS)
// ============================================================================
export const document_drafts = pgTable("document_drafts", {
  id: text("id").primaryKey(), // UUID
  chamber_id: uuid("chamber_id").references(() => chambers.id, {
    onDelete: "cascade",
  }),
  user_id: uuid("user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  case_unique_id: text("case_unique_id"),
  case_title: text("case_title"),
  client_name: text("client_name"),
  case_number: text("case_number"),
  title: text("title").notNull(),
  template_type: text("template_type").notNull(), // bail, vakalatnama, petition, memo
  template_category: text("template_category").default("general"),
  html_content: text("html_content"),
  prosemirror_json: text("prosemirror_json"), // TipTap lossless JSON exchange format
  is_custom_template: boolean("is_custom_template").default(false),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

// ============================================================================
// 8. CASE ASSIGNMENTS (PASS-OVER BOARD & JUNIOR DELEGATION)
// ============================================================================
export const case_assignments = pgTable(
  "case_assignments",
  {
    id: serial("id").primaryKey(),
    uniqueId: text("uniqueId").unique().notNull(),
    chamber_id: uuid("chamber_id")
      .references(() => chambers.id, { onDelete: "cascade" })
      .notNull(),
    case_unique_id: text("case_unique_id")
      .references(() => cases.uniqueId, { onDelete: "cascade" })
      .notNull(),
    member_id: uuid("member_id")
      .references(() => chamber_members.id, { onDelete: "cascade" })
      .notNull(),
    duty_date: text("duty_date").notNull(), // YYYY-MM-DD
    duty_type: text("duty_type").default("Pass-Over Request"),
    status: text("status").default("Pending"), // Pending | Attended | Pass-Over Granted | Completed
    notes: text("notes"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    dutyDateIdx: index("idx_assignments_duty_date").on(table.duty_date),
    chamberAssignmentIdx: index("idx_assignments_chamber").on(table.chamber_id),
  })
);

// ============================================================================
// 9. CHAMBER INVITATIONS & QR CODES
// ============================================================================
export const chamber_invitations = pgTable(
  "chamber_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamber_id: uuid("chamber_id")
      .references(() => chambers.id, { onDelete: "cascade" })
      .notNull(),
    created_by_user_id: uuid("created_by_user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    role: varchar("role", { length: 50 }).default("Associate Advocate").notNull(),
    invite_token: varchar("invite_token", { length: 100 }).unique().notNull(),
    target_email: varchar("target_email", { length: 255 }),
    target_phone: varchar("target_phone", { length: 20 }),
    max_uses: integer("max_uses").default(1).notNull(),
    used_count: integer("used_count").default(0).notNull(),
    expires_at: timestamp("expires_at").notNull(),
    status: varchar("status", { length: 50 }).default("active").notNull(), // active | exhausted | revoked
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    inviteTokenIdx: index("idx_chamber_invitations_token").on(table.invite_token),
    inviteChamberIdx: index("idx_chamber_invitations_chamber").on(table.chamber_id),
  })
);

// ============================================================================
// 9B. JUNIOR JOIN REQUESTS & SENIOR APPROVAL QUEUE
// ============================================================================
export const chamber_join_requests = pgTable(
  "chamber_join_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamber_id: uuid("chamber_id")
      .references(() => chambers.id, { onDelete: "cascade" })
      .notNull(),
    user_id: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    senior_user_id: uuid("senior_user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    applied_role: varchar("applied_role", { length: 50 }).default("Associate Advocate").notNull(),
    barCouncilNumber: varchar("barCouncilNumber", { length: 100 }),
    phone: varchar("phone", { length: 20 }),
    assigned_courts: text("assigned_courts"),
    message: text("message"),
    status: varchar("status", { length: 20 }).default("pending").notNull(), // "pending" | "approved" | "declined"
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    requestChamberIdx: index("idx_join_req_chamber").on(table.chamber_id),
    requestUserIdx: index("idx_join_req_user").on(table.user_id),
    requestSeniorIdx: index("idx_join_req_senior").on(table.senior_user_id),
  })
);

// ============================================================================
// 10. ACTIVE SESSIONS & DEVICE CONCURRENCY RADAR
// ============================================================================
export const chamber_active_sessions = pgTable(
  "chamber_active_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamber_id: uuid("chamber_id")
      .references(() => chambers.id, { onDelete: "cascade" })
      .notNull(),
    user_id: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    session_token_hash: text("session_token_hash").notNull(),
    device_name: text("device_name").notNull(),
    ip_address: varchar("ip_address", { length: 100 }),
    is_active: boolean("is_active").default(true).notNull(),
    last_heartbeat_at: timestamp("last_heartbeat_at").defaultNow().notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    sessionChamberIdx: index("idx_chamber_sessions_chamber").on(table.chamber_id),
    sessionUserIdx: index("idx_chamber_sessions_user").on(table.user_id),
  })
);

// ============================================================================
// 11. CROSS-ADVOCATE & INTER-CHAMBER CASE SHARING (SCOPED ACCESS)
// ============================================================================
export const case_shares = pgTable(
  "case_shares",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    case_id: integer("case_id")
      .references(() => cases.id, { onDelete: "cascade" })
      .notNull(),
    case_unique_id: text("case_unique_id").notNull(),
    chamber_id: uuid("chamber_id")
      .references(() => chambers.id, { onDelete: "cascade" })
      .notNull(),
    shared_by_user_id: uuid("shared_by_user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    share_token: varchar("share_token", { length: 100 }).unique().notNull(),
    access_level: varchar("access_level", { length: 50 }).default("view_brief").notNull(), // "view_brief" | "co_counsel"
    shared_with_counsel_name: text("shared_with_counsel_name"),
    shared_with_email: varchar("shared_with_email", { length: 255 }),
    encrypted_brief_notes: text("encrypted_brief_notes"),
    expires_at: timestamp("expires_at"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    caseShareTokenIdx: index("idx_case_shares_token").on(table.share_token),
    caseShareCaseIdx: index("idx_case_shares_case").on(table.case_id),
  })
);

// ============================================================================
// 12. CHAMBER PAYMENTS & RAZORPAY SUBSCRIPTION TRANSACTIONS
// ============================================================================
export const chamber_payments = pgTable(
  "chamber_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chamber_id: uuid("chamber_id")
      .references(() => chambers.id, { onDelete: "cascade" })
      .notNull(),
    user_id: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    razorpay_order_id: varchar("razorpay_order_id", { length: 100 }).unique().notNull(),
    razorpay_payment_id: varchar("razorpay_payment_id", { length: 100 }),
    razorpay_signature: text("razorpay_signature"),
    plan_tier: varchar("plan_tier", { length: 50 }).notNull(), // "chamber_pro" | "firm_enterprise"
    billing_cycle: varchar("billing_cycle", { length: 20 }).default("yearly").notNull(), // "monthly" | "yearly"
    amount: integer("amount").notNull(), // Amount in paise (e.g. 399900 = ₹3,999)
    currency: varchar("currency", { length: 10 }).default("INR").notNull(),
    status: varchar("status", { length: 50 }).default("created").notNull(), // "created" | "paid" | "failed"
    receipt: varchar("receipt", { length: 100 }),
    notes: text("notes"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    paymentOrderIdx: index("idx_payments_order").on(table.razorpay_order_id),
    paymentChamberIdx: index("idx_payments_chamber").on(table.chamber_id),
    paymentStatusIdx: index("idx_payments_status").on(table.status),
  })
);

// ============================================================================
// 13. ADVOCATE COMMUNITY NOTICEBOARD (MONETARY AID, NOTICES & POLLS)
// ============================================================================
export const community_posts = pgTable(
  "community_posts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    author_user_id: uuid("author_user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    chamber_id: uuid("chamber_id").references(() => chambers.id, {
      onDelete: "set null",
    }),
    post_type: varchar("post_type", { length: 30 }).notNull(), // "monetary_aid" | "notice" | "poll"
    category: varchar("category", { length: 80 }).notNull(), // "Medical" | "Hardship" | "Bereavement" | "Bar Notice" | "Court Update" | "General Poll"
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    status: varchar("status", { length: 30 }).default("pending").notNull(), // "pending" | "approved" | "rejected" | "closed"
    is_pinned: boolean("is_pinned").default(false).notNull(),
    is_urgent: boolean("is_urgent").default(false).notNull(),
    target_amount_inr: integer("target_amount_inr"),
    raised_amount_inr: integer("raised_amount_inr").default(0).notNull(),
    upi_id: varchar("upi_id", { length: 120 }),
    upi_qr_url: text("upi_qr_url"),
    attachment_url: text("attachment_url"),
    attachment_name: varchar("attachment_name", { length: 255 }),
    allow_multi_select: boolean("allow_multi_select").default(false).notNull(),
    expires_at: timestamp("expires_at"),
    reviewed_by: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewed_at: timestamp("reviewed_at"),
    rejection_reason: text("rejection_reason"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index("idx_community_posts_status").on(table.status),
    typeIdx: index("idx_community_posts_type").on(table.post_type),
    pinnedIdx: index("idx_community_posts_pinned").on(table.is_pinned),
    authorIdx: index("idx_community_posts_author").on(table.author_user_id),
  })
);

export const community_poll_options = pgTable(
  "community_poll_options",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    post_id: uuid("post_id")
      .references(() => community_posts.id, { onDelete: "cascade" })
      .notNull(),
    label: varchar("label", { length: 255 }).notNull(),
    sort_order: integer("sort_order").default(0).notNull(),
  },
  (table) => ({
    postIdx: index("idx_poll_options_post").on(table.post_id),
  })
);

export const community_poll_votes = pgTable(
  "community_poll_votes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    post_id: uuid("post_id")
      .references(() => community_posts.id, { onDelete: "cascade" })
      .notNull(),
    option_id: uuid("option_id")
      .references(() => community_poll_options.id, { onDelete: "cascade" })
      .notNull(),
    user_id: uuid("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    uniqueVoteIdx: uniqueIndex("idx_poll_votes_unique").on(
      table.post_id,
      table.option_id,
      table.user_id
    ),
    postIdx: index("idx_poll_votes_post").on(table.post_id),
  })
);

export const community_contributions = pgTable(
  "community_contributions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    post_id: uuid("post_id")
      .references(() => community_posts.id, { onDelete: "cascade" })
      .notNull(),
    contributor_user_id: uuid("contributor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    payment_method: varchar("payment_method", { length: 30 }).notNull(), // "razorpay" | "upi_direct"
    amount_inr: integer("amount_inr").notNull(),
    is_anonymous: boolean("is_anonymous").default(false).notNull(),
    razorpay_order_id: varchar("razorpay_order_id", { length: 100 }),
    razorpay_payment_id: varchar("razorpay_payment_id", { length: 100 }),
    utr_reference: varchar("utr_reference", { length: 100 }),
    status: varchar("status", { length: 30 }).default("pending_verification").notNull(), // "pending_verification" | "verified" | "failed"
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    postIdx: index("idx_contributions_post").on(table.post_id),
    orderIdx: index("idx_contributions_order").on(table.razorpay_order_id),
    statusIdx: index("idx_contributions_status").on(table.status),
  })
);

// ============================================================================
// 14. DYNAMIC SUBSCRIPTION PLANS (SUPERADMIN-CONTROLLED PRICING)
// ============================================================================
export const subscription_plans = pgTable("subscription_plans", {
  id: varchar("id", { length: 50 }).primaryKey(), // "solo" | "chamber_pro" | "firm_enterprise"
  name: varchar("name", { length: 120 }).notNull(),
  name_hindi: varchar("name_hindi", { length: 120 }).notNull(),
  max_seats: integer("max_seats").notNull(),
  monthly_amount: integer("monthly_amount").notNull(), // in INR
  yearly_amount: integer("yearly_amount").notNull(), // in INR
  features: text("features").notNull(), // JSON array of strings
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

