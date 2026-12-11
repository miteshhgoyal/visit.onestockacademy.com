/**
 * One Stock Academy - Automated Verification Suite
 * Tests all 10 acceptance criteria from Phase 4.
 */

import mongoose from "mongoose";
import { dbConnect } from "../lib/db";
import { Lead } from "../lib/models/Lead";
import { parseSourceQuery } from "../lib/source";
import { hashPII, sha256 } from "../lib/meta/hash";
import { hit } from "../lib/rate-limit";
import { verifyCredentials, signAdminToken, ADMIN_COOKIE } from "../lib/admin-auth";
import { POST as submitLead } from "../app/api/leads/route";
import { GET as getAdminLeads } from "../app/api/admin/leads/route";
import { PATCH as updateAdminLead } from "../app/api/admin/leads/[id]/route";
import { POST as resendMeta } from "../app/api/admin/leads/[id]/resend-meta/route";
import { GET as exportLeads } from "../app/api/admin/leads/export/route";
import { GET as getStats } from "../app/api/admin/stats/route";

let passCount = 0;
let failCount = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passCount++;
  } else {
    console.error(`  ❌ FAIL: ${testName}${detail ? ` (${detail})` : ""}`);
    failCount++;
  }
}

async function run() {
  console.log("\n========================================================");
  console.log("🚀 STARTING E2E ACCEPTANCE VERIFICATION SUITE");
  console.log("========================================================\n");

  await dbConnect();

  // Test admin credentials from .env
  const adminEmail = process.env.ADMIN_EMAIL || "admin@onestockacademy.com";
  const adminPassword = process.env.ADMIN_PASSWORD || "OneStock#Admin2026";
  const adminToken = await signAdminToken({ email: adminEmail });

  // ----------------------------------------------------
  // TEST 1: Query source parser
  // ----------------------------------------------------
  console.log("👉 [Criterion 3] Query Source Parser Tests");
  assert(parseSourceQuery("?online") === "Online", "?online -> Online");
  assert(parseSourceQuery("?offline") === "Offline", "?offline -> Offline");
  assert(parseSourceQuery("?bootcamp") === null, "?bootcamp -> null (not active by default)");
  assert(parseSourceQuery("?ONLINE") === "Online", "?ONLINE (case-insensitive) -> Online");
  assert(parseSourceQuery("?source=online") === "Online", "?source=online -> Online");
  assert(parseSourceQuery("?source=BOOTCAMP") === null, "?source=BOOTCAMP -> null");
  assert(parseSourceQuery("?utm_source=meta&offline") === "Offline", "mixed params ?utm_source=meta&offline -> Offline");
  assert(parseSourceQuery("?foo=bar") === null, "?foo=bar -> null");
  assert(parseSourceQuery("") === null, "empty query -> null");

  // ----------------------------------------------------
  // TEST 2: Meta PII Hashing & Deduplication
  // ----------------------------------------------------
  console.log("\n👉 [Criterion 6] Meta Hashing & Event Deduplication");
  const testEmail = " Test.User@Example.Com ";
  const expectedEmailHash = sha256("test.user@example.com");
  assert(hashPII.email(testEmail) === expectedEmailHash, "Email normalisation & SHA-256 hash");

  const testPhone = "+91 98765-43210";
  const expectedPhoneHash = sha256("919876543210");
  assert(hashPII.phone(testPhone) === expectedPhoneHash, "Phone non-digit removal & SHA-256 hash");

  const testCity = " MUMBAI ";
  const expectedCityHash = sha256("mumbai");
  assert(hashPII.city(testCity) === expectedCityHash, "City trim, lowercase & SHA-256 hash");

  // ----------------------------------------------------
  // TEST 3: In-Memory Rate Limiter
  // ----------------------------------------------------
  console.log("\n👉 [Criterion 5] Rate Limiter Sliding Window");
  const testIp = `192.168.99.${Math.floor(Math.random() * 200 + 10)}`;
  for (let i = 1; i <= 5; i++) {
    const res = hit(`lead_submit_ip_${testIp}`, 5, 600);
    assert(res.ok === true, `Submission ${i}/5 within limit accepted`);
  }
  const sixthRes = hit(`lead_submit_ip_${testIp}`, 5, 600);
  assert(sixthRes.ok === false, "6th submission rejected with rate limit");
  assert(sixthRes.retryAfter > 0, "Rate limit returns retryAfter seconds");

  // ----------------------------------------------------
  // TEST 4: Public Lead Form - Invalid Inputs (Criterion 2)
  // ----------------------------------------------------
  console.log("\n👉 [Criterion 2] Public Lead Form - Validation Errors");
  const makeReq = (body: object, origin = "http://localhost:3000", ip?: string) => {
    const clientIp = ip || `10.0.${Math.floor(Math.random() * 200)}.${Math.floor(Math.random() * 200 + 10)}`;
    return new Request("http://localhost:3000/api/leads", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: origin,
        "x-forwarded-for": clientIp,
      },
      body: JSON.stringify(body),
    });
  };

  // Age < 16
  const ageUnderRes = await submitLead(
    makeReq({
      name: "Young Trader",
      email: "young@test-osa.local",
      phone: "+919876543210",
      age: 15,
      city: "Delhi",
      occupation: "Student",
      tradingCapital: "Below ₹10,000",
      tradingExperience: "Beginner",
      consent: true,
      source: "online",
    })
  );
  assert(ageUnderRes.status === 400, "Age 15 rejected with HTTP 400");
  const ageUnderJson = await ageUnderRes.json();
  assert(Boolean(ageUnderJson.errors?.age), "Age 15 contains error on age field");

  // Age > 80
  const ageOverRes = await submitLead(
    makeReq({
      name: "Elder Trader",
      email: "elder@test-osa.local",
      phone: "+919876543210",
      age: 85,
      city: "Delhi",
      occupation: "Other",
      tradingCapital: "Above ₹10,00,000",
      tradingExperience: "Above intermediate",
      consent: true,
      source: "online",
    })
  );
  assert(ageOverRes.status === 400, "Age 85 rejected with HTTP 400");

  // Invalid Phone: "12345"
  const shortPhoneRes = await submitLead(
    makeReq({
      name: "Short Phone",
      email: "short@test-osa.local",
      phone: "12345",
      age: 25,
      city: "Delhi",
      occupation: "Student",
      tradingCapital: "Below ₹10,000",
      tradingExperience: "Beginner",
      consent: true,
      source: "online",
    })
  );
  assert(shortPhoneRes.status === 400, "Phone 12345 rejected with HTTP 400");

  // Invalid Phone: +91 starting with 1
  const badStartPhoneRes = await submitLead(
    makeReq({
      name: "Bad Mobile",
      email: "badmobile@test-osa.local",
      phone: "+911234567890",
      age: 25,
      city: "Delhi",
      occupation: "Student",
      tradingCapital: "Below ₹10,000",
      tradingExperience: "Beginner",
      consent: true,
      source: "online",
    })
  );
  assert(badStartPhoneRes.status === 400, "Phone +911234567890 rejected (must start 6-9)");

  // Honeypot check
  const honeypotRes = await submitLead(
    makeReq({
      name: "Bot User",
      email: "bot@test-osa.local",
      phone: "+919876543210",
      age: 25,
      city: "Delhi",
      occupation: "Student",
      tradingCapital: "Below ₹10,000",
      tradingExperience: "Beginner",
      consent: true,
      website: "https://spam-bot.com",
    })
  );
  assert(honeypotRes.status === 200, "Honeypot returns 200 to trick bots");
  const botDoc = await Lead.findOne({ email: "bot@test-osa.local" });
  assert(botDoc === null, "Honeypot submission writes NOTHING to MongoDB");

  // ----------------------------------------------------
  // TEST 5: Public Lead Form - Valid Lead Submission (Criterion 1)
  // ----------------------------------------------------
  console.log("\n👉 [Criterion 1] Valid Lead Submission");
  const validEmail = `sharma.${Date.now()}@test-osa.local`;
  const validPhone = `+9198${Math.floor(10000000 + Math.random() * 90000000)}`;

  const validRes = await submitLead(
    makeReq({
      name: "Rohit Sharma",
      email: validEmail,
      phone: validPhone,
      age: 32,
      city: "Mumbai",
      occupation: "Salaried",
      tradingCapital: "₹2,00,000 to ₹10,00,000",
      tradingExperience: "Intermediate",
      consent: true,
      source: "online",
      utm_source: "meta_ads",
      utm_campaign: "masterclass_nov",
      fbclid: "IwAR123456789test",
    })
  );

  assert(validRes.status === 201, "Valid submission returns HTTP 201");
  const validJson = await validRes.json();
  assert(validJson.ok === true, "Response has ok: true");
  assert(Boolean(validJson.eventId), "Response returns Meta eventId");
  assert(validJson.source === "Online", "Response returns source: Online");

  const savedLead = await Lead.findOne({ email: validEmail });
  assert(savedLead !== null, "Lead saved to MongoDB collection 'leads'");
  assert(savedLead?.phone === validPhone, `Phone saved in E.164 format (${validPhone})`);
  assert(savedLead?.name === "Rohit Sharma", "Name matches");
  assert(savedLead?.city === "Mumbai", "City matches");
  assert(savedLead?.meta?.eventId === validJson.eventId, "Meta eventId in doc matches response");
  assert(savedLead?.tracking?.utm_campaign === "masterclass_nov", "Tracking UTMs persisted");

  // ----------------------------------------------------
  // TEST 6: Deduplication within 24 hours (Criterion 4)
  // ----------------------------------------------------
  console.log("\n👉 [Criterion 4] Deduplication within 24h");
  const dupRes = await submitLead(
    makeReq({
      name: "Rohit Sharma",
      email: validEmail,
      phone: validPhone,
      age: 32,
      city: "Mumbai",
      occupation: "Salaried",
      tradingCapital: "₹2,00,000 to ₹10,00,000",
      tradingExperience: "Intermediate",
      consent: true,
      source: "offline", // Different source attempted on second touch
      utm_source: "google_ads",
      utm_campaign: "retargeting",
    })
  );

  assert(dupRes.status === 200, "Duplicate submission returns HTTP 200");
  const dupJson = await dupRes.json();
  assert(dupJson.ok === true && dupJson.duplicate === true, "Returns ok: true, duplicate: true");

  const totalMatching = await Lead.countDocuments({ email: validEmail });
  assert(totalMatching === 1, "Exactly ONE doc exists (no duplicate document created)");

  const updatedLead = await Lead.findOne({ email: validEmail });
  assert(updatedLead?.duplicateCount === 1, "duplicateCount incremented to 1");
  assert(Boolean(updatedLead?.lastSubmittedAt), "lastSubmittedAt timestamp is set");
  assert(updatedLead?.source === "Online", "First-touch attribution preserved (source remains 'Online')");
  assert(updatedLead?.lastTracking?.utm_campaign === "retargeting", "lastTracking captures updated UTMs");

  // ----------------------------------------------------
  // TEST 7: Admin Authentication (Criterion 7)
  // ----------------------------------------------------
  console.log("\n👉 [Criterion 7] Admin Authentication");
  assert(
    verifyCredentials(adminEmail, adminPassword) === true,
    "Valid admin credentials accepted"
  );
  assert(
    verifyCredentials(adminEmail, "wrong-password-123") === false,
    "Invalid password rejected"
  );
  assert(
    verifyCredentials("intruder@unknown.com", adminPassword) === false,
    "Invalid email rejected"
  );

  // ----------------------------------------------------
  // TEST 8: Admin API Endpoints (Criterion 8)
  // ----------------------------------------------------
  console.log("\n👉 [Criterion 8] Admin APIs & Export");

  // Helper to create admin request with cookie
  const makeAdminReq = (url: string, method = "GET", body?: object) => {
    return new Request(url, {
      method,
      headers: {
        cookie: `${ADMIN_COOKIE}=${adminToken}`,
        "content-type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  };

  // GET /api/admin/leads
  const leadsReq = makeAdminReq("http://localhost:3000/api/admin/leads?page=1&limit=10&source=online");
  const leadsRes = await getAdminLeads(leadsReq as any);
  assert(leadsRes.status === 200, "GET /api/admin/leads returns 200");
  const leadsJson = await leadsRes.json();
  assert(leadsJson.ok === true && Array.isArray(leadsJson.leads), "Admin leads returns array of leads");
  assert(Boolean(leadsJson.pagination), "Admin leads returns pagination object");

  // PATCH /api/admin/leads/:id
  const patchReq = makeAdminReq(
    `http://localhost:3000/api/admin/leads/${savedLead!._id}`,
    "PATCH",
    { status: "contacted", notes: "Called candidate; very interested in masterclass" }
  );
  const patchRes = await updateAdminLead(patchReq as any, { params: Promise.resolve({ id: String(savedLead!._id) }) });
  assert(patchRes.status === 200, "PATCH /api/admin/leads/:id returns 200");
  const patchJson = await patchRes.json();
  assert(patchJson.lead?.status === "contacted", "Lead status updated to 'contacted'");
  assert(patchJson.lead?.notes?.includes("very interested"), "Lead notes updated");

  // POST /api/admin/leads/:id/resend-meta
  const resendReq = makeAdminReq(
    `http://localhost:3000/api/admin/leads/${savedLead!._id}/resend-meta`,
    "POST"
  );
  const resendRes = await resendMeta(resendReq as any, { params: Promise.resolve({ id: String(savedLead!._id) }) });
  assert(resendRes.status === 200, "POST /api/admin/leads/:id/resend-meta returns 200");
  const resendJson = await resendRes.json();
  assert(Boolean(resendJson.capiStatus), "Resend-meta returns capiStatus");

  // GET /api/admin/leads/export?format=csv
  const csvReq = makeAdminReq("http://localhost:3000/api/admin/leads/export?format=csv");
  const csvRes = await exportLeads(csvReq as any);
  assert(csvRes.status === 200, "Export CSV returns 200");
  const csvBytes = Buffer.from(await csvRes.arrayBuffer());
  const hasBom = csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf;
  assert(hasBom, "CSV export starts with UTF-8 BOM (0xEF, 0xBB, 0xBF)");
  const csvText = csvBytes.toString("utf-8");
  assert(csvText.includes('"Name"') && csvText.includes('"Email"'), "CSV contains expected header columns");

  // GET /api/admin/leads/export?format=xlsx
  const xlsxReq = makeAdminReq("http://localhost:3000/api/admin/leads/export?format=xlsx");
  const xlsxRes = await exportLeads(xlsxReq as any);
  assert(xlsxRes.status === 200, "Export XLSX returns 200");
  const xlsxBuffer = Buffer.from(await xlsxRes.arrayBuffer());
  // PK Zip header: 0x50, 0x4b, 0x03, 0x04
  const isZip = xlsxBuffer[0] === 0x50 && xlsxBuffer[1] === 0x4b && xlsxBuffer[2] === 0x03 && xlsxBuffer[3] === 0x04;
  assert(isZip, "Export XLSX produces valid ZIP/Office XML binary");

  // GET /api/admin/stats
  const statsReq = makeAdminReq("http://localhost:3000/api/admin/stats");
  const statsRes = await getStats(statsReq as any);
  assert(statsRes.status === 200, "GET /api/admin/stats returns 200");
  const statsJson = await statsRes.json();
  assert(typeof statsJson.kpis?.totalLeadsAllTime === "number", "Stats KPI totalLeadsAllTime is number");
  assert(Array.isArray(statsJson.bySource), "Stats returns bySource array");
  assert(Array.isArray(statsJson.statusFunnel), "Stats returns statusFunnel array");
  assert(Array.isArray(statsJson.timeSeries), "Stats returns timeSeries array");

  // ----------------------------------------------------
  // TEST 9: Database Sanity - ONLY 'leads' Collection (Criterion 9)
  // ----------------------------------------------------
  console.log("\n👉 [Criterion 9] Single Collection Constraint");
  const collections = await mongoose.connection.db!.listCollections().toArray();
  const collectionNames = collections.map((c) => c.name);
  console.log(`  Current collections: ${JSON.stringify(collectionNames)}`);
  assert(
    collectionNames.length === 1 && collectionNames[0] === "leads",
    "MongoDB database has EXCLUSIVELY ONE collection: 'leads'"
  );

  // Clean up the test lead created during test
  await Lead.deleteOne({ _id: savedLead!._id });

  // ----------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------
  console.log("\n========================================================");
  console.log(`🏁 VERIFICATION COMPLETE: ${passCount} PASSED, ${failCount} FAILED`);
  console.log("========================================================\n");

  if (failCount > 0) {
    process.exit(1);
  }
  process.exit(0);
}

run().catch((err) => {
  console.error("Unhandled error during verification:", err);
  process.exit(1);
});
