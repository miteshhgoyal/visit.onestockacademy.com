import { dbConnect } from "../lib/db";
import { Lead } from "../lib/models/Lead";
import {
  OCCUPATION_OPTIONS,
  TRADING_CAPITAL_OPTIONS,
  TRADING_EXPERIENCE_OPTIONS,
  type LeadSource,
  type LeadStatus,
} from "../lib/lead-options";

const FIRST_NAMES = [
  "Aarav", "Aditi", "Amit", "Ananya", "Arjun", "Deepak", "Divya", "Ishaan",
  "Kavita", "Karan", "Manish", "Meera", "Neha", "Nikhil", "Pooja", "Prateek",
  "Priya", "Rahul", "Rajesh", "Rhea", "Rohan", "Rohit", "Sameer", "Sanjay",
  "Shreya", "Siddharth", "Sneha", "Tanvi", "Varun", "Vikram",
];

const LAST_NAMES = [
  "Agarwal", "Bhatia", "Chauhan", "Das", "Deshmukh", "Gupta", "Iyer", "Jain",
  "Joshi", "Kapoor", "Kumar", "Malhotra", "Mehta", "Mishra", "Nair", "Patel",
  "Rao", "Reddy", "Saxena", "Shah", "Sharma", "Singh", "Verma", "Yadav",
];

const CITIES = [
  "Mumbai", "Delhi", "Bengaluru", "Pune", "Hyderabad",
  "Ahmedabad", "Chennai", "Kolkata", "Jaipur", "Lucknow", "Surat", "Indore",
];

function pick<T>(arr: readonly T[] | T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    console.error("❌ Refusing to run demo seed script in production!");
    process.exit(1);
  }

  const isPurge = process.argv.includes("--purge");
  await dbConnect();

  if (isPurge) {
    console.log("Purging all demo leads (notes: '[DEMO]')...");
    const result = await Lead.deleteMany({ notes: "[DEMO]" });
    console.log(`✅ Successfully purged ${result.deletedCount} demo leads.`);
    process.exit(0);
  }

  console.log("Generating ~300 realistic demo leads spread over 60 days...");
  const leadsToInsert: any[] = [];
  const now = Date.now();
  const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;

  for (let i = 0; i < 300; i++) {
    const fn = pick(FIRST_NAMES);
    const ln = pick(LAST_NAMES);
    const name = `${fn} ${ln}`;
    const email = `${fn.toLowerCase()}.${ln.toLowerCase()}${randomInt(10, 999)}@gmail.com`;
    const phone = `+91${randomInt(6, 9)}${randomInt(100000000, 999999999)}`;
    const age = randomInt(18, 65);
    const city = pick(CITIES);
    const occupation = pick(OCCUPATION_OPTIONS);
    const tradingCapital = pick(TRADING_CAPITAL_OPTIONS);
    const tradingExperience = pick(TRADING_EXPERIENCE_OPTIONS);

    // Weighted source: 55% Online, 30% Offline, 15% null (No Source)
    const srcRand = Math.random();
    const source: LeadSource =
      srcRand < 0.55 ? "Online" : srcRand < 0.85 ? "Offline" : null;

    // Weighted status: 40% new, 25% contacted, 15% qualified, 12% converted, 8% lost
    const stRand = Math.random();
    const status: LeadStatus =
      stRand < 0.40 ? "new" : stRand < 0.65 ? "contacted" : stRand < 0.80 ? "qualified" : stRand < 0.92 ? "converted" : "lost";

    const fromMeta = Math.random() < 0.3;

    // Spread date over last 60 days with recency bias
    const ageOffset = Math.pow(Math.random(), 1.4) * sixtyDaysMs;
    const createdAt = new Date(now - ageOffset);

    const isDuplicate = Math.random() < 0.08;
    const duplicateCount = isDuplicate ? randomInt(1, 3) : 0;

    leadsToInsert.push({
      name,
      email,
      phone,
      age,
      city,
      occupation,
      tradingCapital,
      tradingExperience,
      source,
      consent: true,
      consentAt: createdAt,
      duplicateCount,
      lastSubmittedAt: isDuplicate ? new Date(createdAt.getTime() + 3600_000) : undefined,
      tracking: {
        utm_source: source === "Online" ? "meta_ads" : source === "Offline" ? "qr_flyer" : "seminar",
        utm_medium: source === "Online" ? "cpc" : "direct",
        utm_campaign: "q4_trading_masterclass",
        ip: `103.${randomInt(10, 250)}.${randomInt(1, 250)}.${randomInt(1, 250)}`,
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0",
      },
      fromMeta,
      status,
      notes: "[DEMO]",
      createdAt,
      updatedAt: createdAt,
    });
  }

  await Lead.insertMany(leadsToInsert);
  console.log(`✅ Seeded ${leadsToInsert.length} demo leads into collection 'leads'.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Seed error:", err);
  process.exit(1);
});
