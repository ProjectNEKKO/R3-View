import { createInitialSm2State } from "@/lib/sm2";

// shortcut: localStorage persistence, swap to Prisma/PostgreSQL API routes when Proxmox server is ready
const CARDS_STORAGE_KEY = "ccc.flashcards.v1";
const STATS_STORAGE_KEY = "ccc.flashcard-stats.v1";

export type CertTrack = "CCNA" | "AWS";
export type CardType = "standard" | "match";

export interface Flashcard {
  id: string;
  track: CertTrack;
  domain: string;
  type: CardType;
  prompt: string;
  answer: string;
  note?: string;
  createdAt: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: string;
}

export interface FlashcardInput {
  track: CertTrack;
  domain: string;
  type: CardType;
  prompt: string;
  answer: string;
  note?: string;
}

export interface DailyReviewStats {
  dateKey: string;
  reviewedCount: number;
  againCount: number;
}

export const DEFAULT_DOMAINS: Record<CertTrack, string[]> = {
  CCNA: [
    "IP Connectivity",
    "Network Access",
    "Security Fundamentals",
    "IP Services",
  ],
  AWS: [
    "Cloud Concepts",
    "Security & Compliance",
    "Cloud Technology & Services",
    "Billing, Pricing & Support",
  ],
};

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `card-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Return local calendar date key in YYYY-MM-DD format. */
export function getTodayKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Build a new Flashcard with initial SM-2 scheduling state. */
export function createFlashcard(
  input: FlashcardInput,
  now = new Date(),
  id = generateId()
): Flashcard {
  const sm2 = createInitialSm2State(now);
  const trimmedNote = input.note?.trim();
  return {
    id,
    track: input.track,
    domain: input.domain.trim(),
    type: input.type,
    prompt: input.prompt.trim(),
    answer: input.answer.trim(),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    createdAt: now.toISOString(),
    intervalDays: sm2.intervalDays,
    easeFactor: sm2.easeFactor,
    repetitions: sm2.repetitions,
    nextReviewAt: sm2.nextReviewAt.toISOString(),
  };
}

/** Create the 16-card CCNA + AWS CLF-C02 starter deck, all due immediately. */
export function createStarterDeck(now = new Date()): Flashcard[] {
  const seeds: Array<{ id: string } & FlashcardInput> = [
    // CCNA (8 cards)
    {
      id: "seed-ccna-1",
      track: "CCNA",
      domain: "IP Connectivity",
      type: "match",
      prompt: "IOS command to verify OSPF adjacencies and neighbor states (FULL, 2WAY).",
      answer: "show ip ospf neighbor",
      note: "Check Dead Time and Neighbor ID to spot hello/area mismatches.",
    },
    {
      id: "seed-ccna-2",
      track: "CCNA",
      domain: "IP Connectivity",
      type: "standard",
      prompt: "What are the default Administrative Distances for Static, OSPF, and eBGP routes?",
      answer: "Static: 1 · OSPF: 110 · eBGP: 20",
      note: "Lower AD wins when two routing protocols learn the same prefix.",
    },
    {
      id: "seed-ccna-3",
      track: "CCNA",
      domain: "Network Access",
      type: "match",
      prompt: "IOS command to display VLAN IDs, names, statuses, and assigned access ports.",
      answer: "show vlan brief",
      note: "Trunk ports do not appear in show vlan brief — use show interfaces trunk.",
    },
    {
      id: "seed-ccna-4",
      track: "CCNA",
      domain: "Network Access",
      type: "standard",
      prompt: "In Rapid PVST+ (802.1w), which port role replaces STP's Blocking state as an immediate backup for the Root Port?",
      answer: "Alternate Port (Discarding state)",
      note: "Backup Port is the backup for a Designated Port on a shared segment.",
    },
    {
      id: "seed-ccna-5",
      track: "CCNA",
      domain: "IP Services",
      type: "match",
      prompt: "IOS command for a quick summary of all interfaces, IP addresses, and Layer 1/Layer 2 status.",
      answer: "show ip interface brief",
      note: "Look for Status=up and Protocol=up; administratively down means shutdown is configured.",
    },
    {
      id: "seed-ccna-6",
      track: "CCNA",
      domain: "IP Services",
      type: "standard",
      prompt: "Which DHCPv4 message does a client send as a broadcast to accept an offered IP lease?",
      answer: "DHCPREQUEST (DORA: Discover, Offer, Request, Ack)",
      note: "UDP ports 67 (server) and 68 (client); use ip helper-address on router subinterfaces.",
    },
    {
      id: "seed-ccna-7",
      track: "CCNA",
      domain: "Security Fundamentals",
      type: "match",
      prompt: "IOS command to inspect the active configuration currently running in RAM.",
      answer: "show running-config",
      note: "Save changes to NVRAM with copy running-config startup-config (or wr).",
    },
    {
      id: "seed-ccna-8",
      track: "CCNA",
      domain: "Security Fundamentals",
      type: "standard",
      prompt: "What does Dynamic ARP Inspection (DAI) rely on to validate ARP packets on untrusted switch ports?",
      answer: "The DHCP Snooping Binding Table",
      note: "Switchports default to untrusted under DAI; uplinks to routers/switches must be trusted.",
    },

    // AWS CLF-C02 (8 cards)
    {
      id: "seed-aws-1",
      track: "AWS",
      domain: "Cloud Concepts",
      type: "standard",
      prompt: "Which AWS Well-Architected pillar focuses on recovering from infrastructure or service disruptions?",
      answer: "Reliability",
      note: "The 6 pillars: Operational Excellence, Security, Reliability, Performance Efficiency, Cost Optimization, Sustainability.",
    },
    {
      id: "seed-aws-2",
      track: "AWS",
      domain: "Security & Compliance",
      type: "match",
      prompt: "AWS service that logs every API call and management event in your account for auditing.",
      answer: "AWS CloudTrail",
      note: "CloudTrail = Who did what, when, and from where. CloudWatch = metrics & logs.",
    },
    {
      id: "seed-aws-3",
      track: "AWS",
      domain: "Security & Compliance",
      type: "match",
      prompt: "AWS service used to manage users, groups, roles, and least-privilege policies.",
      answer: "AWS IAM",
      note: "IAM is a global service; prefer IAM Roles over long-term access keys on EC2.",
    },
    {
      id: "seed-aws-4",
      track: "AWS",
      domain: "Security & Compliance",
      type: "standard",
      prompt: "Under the AWS Shared Responsibility Model, who is responsible for patching the guest OS on an EC2 instance?",
      answer: "The Customer (Security IN the Cloud)",
      note: "AWS handles Security OF the Cloud (physical hardware, hypervisor, facilities).",
    },
    {
      id: "seed-aws-5",
      track: "AWS",
      domain: "Cloud Technology & Services",
      type: "match",
      prompt: "Serverless AWS NoSQL key-value and document database with single-digit millisecond latency.",
      answer: "Amazon DynamoDB",
      note: "Use Amazon RDS or Aurora for relational workloads requiring SQL joins.",
    },
    {
      id: "seed-aws-6",
      track: "AWS",
      domain: "Cloud Technology & Services",
      type: "match",
      prompt: "Highly available, scalable AWS DNS web service that also supports health checks and routing policies.",
      answer: "Amazon Route 53",
      note: "Supports Simple, Weighted, Latency, Failover, and Geolocation routing.",
    },
    {
      id: "seed-aws-7",
      track: "AWS",
      domain: "Billing, Pricing & Support",
      type: "standard",
      prompt: "Which EC2 purchasing option offers up to 90% discount for fault-tolerant, interruptible workloads?",
      answer: "Spot Instances",
      note: "2-minute interruption notice; use Savings Plans or Reserved Instances for steady-state workloads.",
    },
    {
      id: "seed-aws-8",
      track: "AWS",
      domain: "Billing, Pricing & Support",
      type: "standard",
      prompt: "What is the lowest AWS Support plan that provides 24/7 phone/chat access to Cloud Support Engineers and full Trusted Advisor checks?",
      answer: "Business Support",
      note: "Developer provides email-only access during business hours; Enterprise adds a Technical Account Manager (TAM).",
    },
  ];

  return seeds.map(({ id, ...rest }) => createFlashcard(rest, now, id));
}

function isFlashcardArray(value: unknown): value is Flashcard[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as Flashcard).id === "string" &&
      ((item as Flashcard).track === "CCNA" || (item as Flashcard).track === "AWS") &&
      typeof (item as Flashcard).prompt === "string" &&
      typeof (item as Flashcard).answer === "string"
  );
}

/** Load cards from localStorage, seeding the starter deck on first run. */
export function loadCards(): Flashcard[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(CARDS_STORAGE_KEY);
    if (!raw) {
      const seeded = createStarterDeck();
      saveCards(seeded);
      return seeded;
    }
    const parsed: unknown = JSON.parse(raw);
    if (isFlashcardArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fall back to starter deck if storage is corrupt or unavailable.
  }
  const fallback = createStarterDeck();
  saveCards(fallback);
  return fallback;
}

/** Persist cards to localStorage. */
export function saveCards(cards: Flashcard[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CARDS_STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
}

/** Replace stored cards with a fresh starter deck. */
export function resetStarterDeck(): Flashcard[] {
  const fresh = createStarterDeck();
  saveCards(fresh);
  return fresh;
}

/** Load today's review count stats, resetting automatically on a new day. */
export function loadTodayStats(now = new Date()): DailyReviewStats {
  const today = getTodayKey(now);
  const empty: DailyReviewStats = {
    dateKey: today,
    reviewedCount: 0,
    againCount: 0,
  };
  if (typeof window === "undefined") return empty;

  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<DailyReviewStats>;
    if (
      parsed.dateKey === today &&
      typeof parsed.reviewedCount === "number" &&
      typeof parsed.againCount === "number"
    ) {
      return {
        dateKey: today,
        reviewedCount: parsed.reviewedCount,
        againCount: parsed.againCount,
      };
    }
  } catch {
    // Ignore corrupt stats and start fresh for today.
  }
  return empty;
}

/** Persist today's review count stats. */
export function saveTodayStats(stats: DailyReviewStats): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors.
  }
}
