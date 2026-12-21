import type { RecallRating, Sm2Result } from "@/lib/sm2";

export type CertTrack = "CCNA" | "AWS";
export type CardType = "standard" | "match" | "cloze";
export type CardActionType = "bury" | "suspend" | "unsuspend" | "reset";

export interface Flashcard {
  id: string;
  track: CertTrack;
  domain: string;
  type: CardType;
  prompt: string;
  answer: string;
  note?: string;
  suspended: boolean;
  lapses: number;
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

export interface PreviousSm2Snapshot {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  lapses: number;
  nextReviewAt: string;
}

export interface FlashcardsPayload {
  cards: Flashcard[];
  todayStats: DailyReviewStats;
}

export interface ReviewResponsePayload {
  card: Flashcard;
  result: Omit<Sm2Result, "nextReviewAt"> & { nextReviewAt: string };
  todayStats: DailyReviewStats;
  reviewLogId: string;
  previousState: PreviousSm2Snapshot;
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

/** 16-card CCNA + AWS CLF-C02 starter deck used to seed an empty database. */
export const STARTER_DECK_SEEDS: FlashcardInput[] = [
  // CCNA (8 cards)
  {
    track: "CCNA",
    domain: "IP Connectivity",
    type: "match",
    prompt: "IOS command to verify OSPF adjacencies and neighbor states (FULL, 2WAY).",
    answer: "show ip ospf neighbor",
    note: "Check Dead Time and Neighbor ID to spot hello/area mismatches.",
  },
  {
    track: "CCNA",
    domain: "IP Connectivity",
    type: "standard",
    prompt: "What are the default Administrative Distances for Static, OSPF, and eBGP routes?",
    answer: "Static: 1 · OSPF: 110 · eBGP: 20",
    note: "Lower AD wins when two routing protocols learn the same prefix.",
  },
  {
    track: "CCNA",
    domain: "Network Access",
    type: "match",
    prompt: "IOS command to display VLAN IDs, names, statuses, and assigned access ports.",
    answer: "show vlan brief",
    note: "Trunk ports do not appear in show vlan brief — use show interfaces trunk.",
  },
  {
    track: "CCNA",
    domain: "Network Access",
    type: "standard",
    prompt: "In Rapid PVST+ (802.1w), which port role replaces STP's Blocking state as an immediate backup for the Root Port?",
    answer: "Alternate Port (Discarding state)",
    note: "Backup Port is the backup for a Designated Port on a shared segment.",
  },
  {
    track: "CCNA",
    domain: "IP Services",
    type: "match",
    prompt: "IOS command for a quick summary of all interfaces, IP addresses, and Layer 1/Layer 2 status.",
    answer: "show ip interface brief",
    note: "Look for Status=up and Protocol=up; administratively down means shutdown is configured.",
  },
  {
    track: "CCNA",
    domain: "IP Services",
    type: "standard",
    prompt: "Which DHCPv4 message does a client send as a broadcast to accept an offered IP lease?",
    answer: "DHCPREQUEST (DORA: Discover, Offer, Request, Ack)",
    note: "UDP ports 67 (server) and 68 (client); use ip helper-address on router subinterfaces.",
  },
  {
    track: "CCNA",
    domain: "Security Fundamentals",
    type: "match",
    prompt: "IOS command to inspect the active configuration currently running in RAM.",
    answer: "show running-config",
    note: "Save changes to NVRAM with copy running-config startup-config (or wr).",
  },
  {
    track: "CCNA",
    domain: "Security Fundamentals",
    type: "standard",
    prompt: "What does Dynamic ARP Inspection (DAI) rely on to validate ARP packets on untrusted switch ports?",
    answer: "The DHCP Snooping Binding Table",
    note: "Switchports default to untrusted under DAI; uplinks to routers/switches must be trusted.",
  },

  // AWS CLF-C02 (8 cards)
  {
    track: "AWS",
    domain: "Cloud Concepts",
    type: "standard",
    prompt: "Which AWS Well-Architected pillar focuses on recovering from infrastructure or service disruptions?",
    answer: "Reliability",
    note: "The 6 pillars: Operational Excellence, Security, Reliability, Performance Efficiency, Cost Optimization, Sustainability.",
  },
  {
    track: "AWS",
    domain: "Security & Compliance",
    type: "match",
    prompt: "AWS service that logs every API call and management event in your account for auditing.",
    answer: "AWS CloudTrail",
    note: "CloudTrail = Who did what, when, and from where. CloudWatch = metrics & logs.",
  },
  {
    track: "AWS",
    domain: "Security & Compliance",
    type: "match",
    prompt: "AWS service used to manage users, groups, roles, and least-privilege policies.",
    answer: "AWS IAM",
    note: "IAM is a global service; prefer IAM Roles over long-term access keys on EC2.",
  },
  {
    track: "AWS",
    domain: "Security & Compliance",
    type: "standard",
    prompt: "Under the AWS Shared Responsibility Model, who is responsible for patching the guest OS on an EC2 instance?",
    answer: "The Customer (Security IN the Cloud)",
    note: "AWS handles Security OF the Cloud (physical hardware, hypervisor, facilities).",
  },
  {
    track: "AWS",
    domain: "Cloud Technology & Services",
    type: "match",
    prompt: "Serverless AWS NoSQL key-value and document database with single-digit millisecond latency.",
    answer: "Amazon DynamoDB",
    note: "Use Amazon RDS or Aurora for relational workloads requiring SQL joins.",
  },
  {
    track: "AWS",
    domain: "Cloud Technology & Services",
    type: "match",
    prompt: "Highly available, scalable AWS DNS web service that also supports health checks and routing policies.",
    answer: "Amazon Route 53",
    note: "Supports Simple, Weighted, Latency, Failover, and Geolocation routing.",
  },
  {
    track: "AWS",
    domain: "Billing, Pricing & Support",
    type: "standard",
    prompt: "Which EC2 purchasing option offers up to 90% discount for fault-tolerant, interruptible workloads?",
    answer: "Spot Instances",
    note: "2-minute interruption notice; use Savings Plans or Reserved Instances for steady-state workloads.",
  },
  {
    track: "AWS",
    domain: "Billing, Pricing & Support",
    type: "standard",
    prompt: "What is the lowest AWS Support plan that provides 24/7 phone/chat access to Cloud Support Engineers and full Trusted Advisor checks?",
    answer: "Business Support",
    note: "Developer provides email-only access during business hours; Enterprise adds a Technical Account Manager (TAM).",
  },
  // Cloze Deletion starters (2 cards)
  {
    track: "CCNA",
    domain: "IP Connectivity",
    type: "cloze",
    prompt: "OSPF uses a default Administrative Distance of {{c1::110}} and sends Hello packets to multicast {{c2::224.0.0.5}}.",
    answer: "110 · 224.0.0.5",
    note: "DR/BDR routers listen on 224.0.0.6.",
  },
  {
    track: "AWS",
    domain: "Security & Compliance",
    type: "cloze",
    prompt: "AWS {{c1::IAM}} is a global service, while {{c2::Security Groups}} are stateful virtual firewalls scoped to a VPC.",
    answer: "IAM · Security Groups",
    note: "Network ACLs (NACLs) are stateless and operate at the subnet level.",
  },
];

/** Return local calendar date key in YYYY-MM-DD format. */
export function getTodayKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function readApiJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: { message?: string } })
    | null;

  if (!response.ok) {
    const message =
      data && typeof data === "object" && data.error?.message
        ? data.error.message
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }

  if (data === null) {
    throw new Error("Unexpected empty response from server.");
  }

  return data;
}

export async function fetchFlashcardsData(): Promise<FlashcardsPayload> {
  const res = await fetch("/api/flashcards", { cache: "no-store" });
  return readApiJson<FlashcardsPayload>(res);
}

export async function createFlashcardRequest(
  input: FlashcardInput
): Promise<Flashcard> {
  const res = await fetch("/api/flashcards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await readApiJson<{ card: Flashcard }>(res);
  return data.card;
}

export async function updateFlashcardRequest(
  id: string,
  input: FlashcardInput
): Promise<Flashcard> {
  const res = await fetch(`/api/flashcards/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await readApiJson<{ card: Flashcard }>(res);
  return data.card;
}

export async function deleteFlashcardRequest(id: string): Promise<void> {
  const res = await fetch(`/api/flashcards/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  await readApiJson<{ deleted: true; id: string }>(res);
}

export async function reviewFlashcardRequest(
  id: string,
  rating: RecallRating
): Promise<ReviewResponsePayload> {
  const res = await fetch(
    `/api/flashcards/${encodeURIComponent(id)}/review`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    }
  );
  return readApiJson<ReviewResponsePayload>(res);
}

export async function resetFlashcardsRequest(): Promise<FlashcardsPayload> {
  const res = await fetch("/api/flashcards/reset", {
    method: "POST",
  });
  return readApiJson<FlashcardsPayload>(res);
}

export async function undoReviewRequest(
  id: string,
  payload: { reviewLogId: string; previousState: PreviousSm2Snapshot }
): Promise<{ card: Flashcard; todayStats: DailyReviewStats }> {
  const res = await fetch(`/api/flashcards/${encodeURIComponent(id)}/undo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return readApiJson<{ card: Flashcard; todayStats: DailyReviewStats }>(res);
}

export async function cardActionRequest(
  id: string,
  action: CardActionType
): Promise<Flashcard> {
  const res = await fetch(
    `/api/flashcards/${encodeURIComponent(id)}/action`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }
  );
  const data = await readApiJson<{ card: Flashcard }>(res);
  return data.card;
}

export async function bulkImportFlashcardsRequest(
  cards: FlashcardInput[]
): Promise<{ createdCount: number; cards: Flashcard[] }> {
  const res = await fetch("/api/flashcards/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cards }),
  });
  return readApiJson<{ createdCount: number; cards: Flashcard[] }>(res);
}

export type ApkgDomainMode = "subdecks" | "single";

export interface ApkgImportOptions {
  track: CertTrack;
  domain: string;
  domainMode: ApkgDomainMode;
  preserveScheduling: boolean;
  skipDuplicates: boolean;
}

export interface ApkgPreviewPayload {
  format: "anki21b" | "anki21" | "anki2";
  suggestedTrack: CertTrack | null;
  totalParsed: number;
  importableCount: number;
  duplicateCount: number;
  skippedCount: number;
  mediaCount: number;
  countsByType: { standard: number; match: number; cloze: number };
  decks: Array<{ ankiDeck: string; resolvedDomain: string; count: number }>;
  sampleCards: Array<{
    domain: string;
    type: CardType;
    prompt: string;
    answer: string;
  }>;
  warnings: string[];
}

export interface ApkgImportResponse {
  createdCount: number;
  skippedDuplicates: number;
  mediaUploaded: number;
  warnings: string[];
  cards: Flashcard[];
}

function buildApkgFormData(
  file: File,
  mode: "preview" | "import",
  options: ApkgImportOptions
): FormData {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("mode", mode);
  formData.append("track", options.track);
  formData.append("domain", options.domain);
  formData.append("domainMode", options.domainMode);
  formData.append("preserveScheduling", String(options.preserveScheduling));
  formData.append("skipDuplicates", String(options.skipDuplicates));
  return formData;
}

export async function previewApkgRequest(
  file: File,
  options: ApkgImportOptions
): Promise<ApkgPreviewPayload> {
  const res = await fetch("/api/flashcards/import-apkg", {
    method: "POST",
    body: buildApkgFormData(file, "preview", options),
  });
  return readApiJson<ApkgPreviewPayload>(res);
}

export async function importApkgRequest(
  file: File,
  options: ApkgImportOptions
): Promise<ApkgImportResponse> {
  const res = await fetch("/api/flashcards/import-apkg", {
    method: "POST",
    body: buildApkgFormData(file, "import", options),
  });
  return readApiJson<ApkgImportResponse>(res);
}
