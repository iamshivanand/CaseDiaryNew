import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { getDb } from "../DataBase/connection";
import { getCases } from "../DataBase";

// Auto-detect host URL:
// 1. AsyncStorage custom override (@custom_api_url)
// 2. EXPO_PUBLIC_API_URL environment variable if set
// 3. Expo packager host URI (e.g. 192.168.1.5 when running on device via LAN)
// 4. Default Android emulator loopback (10.0.2.2) vs Web/iOS (localhost)
export const getApiBaseUrl = async (): Promise<string> => {
  const customUrl = await AsyncStorage.getItem("@custom_api_url");
  if (customUrl) return customUrl;

  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest?.debuggerHost;
  if (hostUri) {
    const host = hostUri.split(":")[0];
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return `http://${host}:3000`;
    }
  }

  return Platform.OS === "android"
    ? "http://10.0.2.2:3000"
    : "http://localhost:3000";
};

export interface AuthResponse {
  success: boolean;
  message?: string;
  token?: string;
  user?: {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    role: string;
  };
  chamber?: {
    id: string;
    name: string;
    plan_tier: string;
    plan_status?: string;
    max_seats: number;
  };
  error?: string;
}

/**
 * 1. Log in advocate and connect device to Chamber Cloud
 */
export async function loginAdvocate(
  identifier: string,
  password: string
): Promise<AuthResponse> {
  const baseUrl = await getApiBaseUrl();
  try {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    });

    const data: AuthResponse = await response.json();

    if (data.success && data.token && data.user) {
      await AsyncStorage.setItem("@auth_token", data.token);
      await AsyncStorage.setItem("@user_id", data.user.id);
      await AsyncStorage.setItem("@user_name", data.user.name);

      if (data.chamber) {
        await AsyncStorage.setItem("@chamber_id", data.chamber.id);
        await AsyncStorage.setItem("@chamber_name", data.chamber.name);
        await AsyncStorage.setItem("@plan_tier", data.chamber.plan_tier);
        await AsyncStorage.setItem("@plan_status", data.chamber.plan_status || "pending_payment");

        const isPaid = data.chamber.plan_status === "active";
        await AsyncStorage.setItem("@user_is_premium", isPaid ? "true" : "false");
      }

      // Automatically link offline local cases to this user
      await claimUnassignedLocalCases(data.user.id);

      // Only trigger cloud sync for active paid subscriptions
      if (data.chamber?.plan_status === "active") {
        syncCasesToCloud().catch((err) =>
          console.warn("Background initial sync skipped:", err)
        );
      }
    }

    return data;
  } catch (error: any) {
    console.error("Login request failed:", error);
    return {
      success: false,
      error: "Unable to connect to server. Check network connection.",
    };
  }
}

/**
 * 2. Log in advocate via verified Google OAuth Token
 */
export async function loginAdvocateWithGoogle(
  idToken: string
): Promise<AuthResponse> {
  const baseUrl = await getApiBaseUrl();
  try {
    const response = await fetch(`${baseUrl}/api/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });

    const data: AuthResponse = await response.json();

    if (data.success && data.token && data.user) {
      await AsyncStorage.setItem("@auth_token", data.token);
      await AsyncStorage.setItem("@user_id", data.user.id);
      await AsyncStorage.setItem("@user_name", data.user.name);

      if (data.chamber) {
        await AsyncStorage.setItem("@chamber_id", data.chamber.id);
        await AsyncStorage.setItem("@chamber_name", data.chamber.name);
        await AsyncStorage.setItem("@plan_tier", data.chamber.plan_tier);
        await AsyncStorage.setItem("@plan_status", data.chamber.plan_status || "pending_payment");

        const isPaid = data.chamber.plan_status === "active";
        await AsyncStorage.setItem("@user_is_premium", isPaid ? "true" : "false");
      }

      await claimUnassignedLocalCases(data.user.id);
      if (data.chamber?.plan_status === "active") {
        syncCasesToCloud().catch((err) =>
          console.warn("Background initial sync skipped:", err)
        );
      }
    }

    return data;
  } catch (error: any) {
    console.error("Google login request failed:", error);
    return {
      success: false,
      error: "Unable to connect to server. Check network connection.",
    };
  }
}

/**
 * 3. Register advocate and initialize new Chamber
 */
export async function registerAdvocate(payload: {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  chamberName?: string;
  barCouncilNumber?: string;
  planTier?: string;
}): Promise<AuthResponse> {
  const baseUrl = await getApiBaseUrl();
  try {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data: AuthResponse = await response.json();

    if (data.success && data.token && data.user) {
      await AsyncStorage.setItem("@auth_token", data.token);
      await AsyncStorage.setItem("@user_id", data.user.id);
      await AsyncStorage.setItem("@user_name", data.user.name);

      if (data.chamber) {
        await AsyncStorage.setItem("@chamber_id", data.chamber.id);
        await AsyncStorage.setItem("@chamber_name", data.chamber.name);
        await AsyncStorage.setItem("@plan_tier", data.chamber.plan_tier);
        await AsyncStorage.setItem("@plan_status", data.chamber.plan_status || "pending_payment");

        const isPaid = data.chamber.plan_status === "active";
        await AsyncStorage.setItem("@user_is_premium", isPaid ? "true" : "false");
      }

      // Link any existing offline cases created before registration
      await claimUnassignedLocalCases(data.user.id);

      // Free mobile registrations stay offline-only until subscribed
      if (data.chamber?.plan_status === "active") {
        syncCasesToCloud().catch((err) =>
          console.warn("Background initial sync skipped:", err)
        );
      }
    }

    return data;
  } catch (error: any) {
    console.error("Register request failed:", error);
    return {
      success: false,
      error: "Unable to connect to server. Check network connection.",
    };
  }
}

/**
 * 3. Safe Migration: Claim all local unassigned cases in SQLite
 * Ensures existing cases are linked to the newly logged-in advocate
 */
export async function claimUnassignedLocalCases(userId: string): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync("UPDATE Cases SET user_id = ? WHERE user_id IS NULL;", [
      userId,
    ]);
    console.log("Successfully linked unassigned local cases to user:", userId);
  } catch (error) {
    console.error("Failed to claim unassigned local cases:", error);
  }
}

/**
 * 4. Two-Way Sync: Push local cases to Cloud (PostgreSQL) and pull cloud cases down to SQLite
 */
export async function pullCasesFromCloud(): Promise<{
  success: boolean;
  pulledCount?: number;
  error?: string;
}> {
  const token = await AsyncStorage.getItem("@auth_token");
  if (!token) return { success: false, error: "Not logged in" };

  const planStatus = await AsyncStorage.getItem("@plan_status");
  if (planStatus !== "active") {
    return { success: false, error: "Cloud sync requires an active subscription." };
  }

  const baseUrl = await getApiBaseUrl();
  try {
    const response = await fetch(`${baseUrl}/api/sync`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    const result = await response.json();
    if (!result.success || !Array.isArray(result.cases)) {
      return { success: false, error: result.error || "Failed to pull cloud cases" };
    }

    const db = await getDb();
    let pulledCount = 0;

    for (const c of result.cases) {
      if (!c.uniqueId) continue;
      const existing = await db.getFirstAsync<{ id: number }>(
        "SELECT id FROM Cases WHERE uniqueId = ? LIMIT 1;",
        [c.uniqueId]
      );

      if (existing) {
        await db.runAsync(
          `UPDATE Cases SET
            CaseTitle = ?, ClientName = ?, OnBehalfOf = ?, CNRNumber = ?,
            case_number = ?, case_year = ?, court_name = ?, case_type_name = ?,
            dateFiled = ?, NextDate = ?, PreviousDate = ?,
            FirstParty = ?, OppositeParty = ?, ClientContactNumber = ?,
            JudgeName = ?, OppositeAdvocate = ?, CaseStatus = ?,
            Priority = ?, case_stage = ?, total_fee = ?, fee_paid = ?,
            CaseDescription = ?, CaseNotes = ?, updated_at = ?
          WHERE uniqueId = ?;`,
          [
            c.CaseTitle || "",
            c.ClientName || "",
            c.OnBehalfOf || "Petitioner",
            c.CNRNumber || "",
            c.case_number || "",
            c.case_year || new Date().getFullYear(),
            c.court_name || "",
            c.case_type_name || "",
            c.dateFiled || "",
            c.NextDate || "",
            c.PreviousDate || "",
            c.FirstParty || "",
            c.OppositeParty || "",
            c.ClientContactNumber || "",
            c.JudgeName || "",
            c.OppositeAdvocate || "",
            c.CaseStatus || "Active",
            c.Priority || "Normal",
            c.case_stage || "Hearing",
            c.total_fee ?? 0,
            c.fee_paid ?? 0,
            c.CaseDescription || "",
            c.CaseNotes || "",
            c.updated_at || new Date().toISOString(),
            c.uniqueId,
          ]
        );
      } else {
        await db.runAsync(
          `INSERT INTO Cases (
            uniqueId, CaseTitle, ClientName, OnBehalfOf, CNRNumber,
            case_number, case_year, court_name, case_type_name,
            dateFiled, NextDate, PreviousDate,
            FirstParty, OppositeParty, ClientContactNumber,
            JudgeName, OppositeAdvocate, CaseStatus,
            Priority, case_stage, total_fee, fee_paid,
            CaseDescription, CaseNotes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            c.uniqueId,
            c.CaseTitle || "Cloud Matter",
            c.ClientName || "",
            c.OnBehalfOf || "Petitioner",
            c.CNRNumber || "",
            c.case_number || "",
            c.case_year || new Date().getFullYear(),
            c.court_name || "",
            c.case_type_name || "",
            c.dateFiled || "",
            c.NextDate || "",
            c.PreviousDate || "",
            c.FirstParty || "",
            c.OppositeParty || "",
            c.ClientContactNumber || "",
            c.JudgeName || "",
            c.OppositeAdvocate || "",
            c.CaseStatus || "Active",
            c.Priority || "Normal",
            c.case_stage || "Hearing",
            c.total_fee ?? 0,
            c.fee_paid ?? 0,
            c.CaseDescription || "",
            c.CaseNotes || "",
          ]
        );
      }
      pulledCount++;
    }

    return { success: true, pulledCount };
  } catch (error: any) {
    console.error("Pull from cloud error:", error);
    return { success: false, error: error.message };
  }
}

export async function syncCasesToCloud(): Promise<{
  success: boolean;
  insertedCount?: number;
  updatedCount?: number;
  pulledCount?: number;
  error?: string;
}> {
  const token = await AsyncStorage.getItem("@auth_token");
  if (!token) {
    return { success: false, error: "Not logged in" };
  }

  const planStatus = await AsyncStorage.getItem("@plan_status");
  if (planStatus !== "active") {
    return {
      success: false,
      error: "Free mobile tier is offline-only. Subscribe on the Web Portal (from ₹99/mo) to enable Cloud Sync.",
    };
  }

  const baseUrl = await getApiBaseUrl();

  try {
    // 1. Get all local cases from SQLite
    const localCases = await getCases();

    // 2. Push to /api/sync
    const response = await fetch(`${baseUrl}/api/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ cases: localCases }),
    });

    const result = await response.json();
    if (!result.success) {
      return result;
    }

    // 3. Pull cloud cases down to local SQLite so web/other-device changes appear on mobile
    const pullResult = await pullCasesFromCloud();
    return {
      ...result,
      pulledCount: pullResult.pulledCount ?? 0,
    };
  } catch (error: any) {
    console.error("Sync to cloud error:", error);
    return { success: false, error: error.message };
  }
}

/**
 * 5. Log out advocate from device
 */
export async function logoutAdvocate(): Promise<void> {
  await AsyncStorage.multiRemove([
    "@auth_token",
    "@user_id",
    "@user_name",
    "@chamber_id",
    "@chamber_name",
    "@plan_tier",
    "@plan_status",
    "@user_is_premium",
  ]);
}
