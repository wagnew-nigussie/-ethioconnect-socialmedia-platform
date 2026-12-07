import { Router } from "express";

export const legalRouter = Router();

const DOCS: Record<
  string,
  {
    version: string;
    en: { title: string; updatedAt: string; sections: Array<{ heading: string; body: string }> };
    am: { title: string; updatedAt: string; sections: Array<{ heading: string; body: string }> };
  }
> = {
  terms: {
    version: "1.0",
    en: {
      title: "Terms of Service",
      updatedAt: "2026-12-01",
      sections: [
        {
          heading: "1. Eligibility & Accounts",
          body: "You must be at least 13 years old and provide accurate account information. One email address may be associated with one active account.",
        },
        {
          heading: "2. Content & Copyright",
          body: "You retain ownership of the content you publish on EthioConnect. By uploading music or audio, you confirm you own or have permission to distribute it.",
        },
        {
          heading: "3. Safety & Moderation",
          body: "Content that violates our Community Guidelines may be hidden or removed, and accounts may be temporarily or permanently suspended.",
        },
      ],
    },
    am: {
      title: "የአገልግሎት ውሎች",
      updatedAt: "2026-12-01",
      sections: [
        {
          heading: "1. ብቁነት እና መለያዎች",
          body: "ቢያንስ 13 ዓመት ሊሞላዎት እና ትክክለኛ መረጃ ማቅረብ አለብዎት። አንድ ኢሜይል ከአንድ ንቁ መለያ ጋር ብቻ ሊያያዝ ይችላል።",
        },
        {
          heading: "2. ይዘት እና የቅጂ መብት",
          body: "በኢትዮኮኔክት ላይ የሚያትሙት ይዘት ባለቤትነት የእርስዎ ነው። ሙዚቃ ወይም ድምጽ ሲሰቅሉ የባለቤትነት ወይም የስርጭት ፈቃድ እንዳለዎት ማረጋገጥ አለብዎት።",
        },
        {
          heading: "3. ደህንነት እና ቁጥጥር",
          body: "የማህበረሰብ መመሪያዎቻችንን የሚጥስ ይዘት ሊደበቅ ወይም ሊወገድ፣ መለያዎችም ለጊዜው ወይም በቋሚነት ሊታገዱ ይችላሉ።",
        },
      ],
    },
  },
  privacy: {
    version: "1.0",
    en: {
      title: "Privacy Policy",
      updatedAt: "2026-12-01",
      sections: [
        {
          heading: "1. Data We Collect",
          body: "We collect only the information needed to run your account, deliver posts, messages, and keep the platform safe. GPS location metadata is stripped from uploaded photos.",
        },
        {
          heading: "2. Your Controls",
          body: "You can set your profile and posts to Public, Followers-only, or Private, control who can message you, export your data in JSON format, or request permanent account deletion with a 30-day grace period.",
        },
      ],
    },
    am: {
      title: "የግላዊነት ፖሊሲ",
      updatedAt: "2026-12-01",
      sections: [
        {
          heading: "1. የምንሰበስበው መረጃ",
          body: "መለያዎን ለማስተዳደር፣ ልጥፎችን እና መልዕክቶችን ለማድረስ እና ደህንነትን ለመጠበቅ የሚያስፈልገውን መረጃ ብቻ እንሰበስባለን። ከሚሰቀሉ ፎቶዎች የጂፒኤስ መረጃ ይወገዳል።",
        },
        {
          heading: "2. የእርስዎ ቁጥጥሮች",
          body: "መገለጫዎን እና ልጥፎችዎን ለህዝብ፣ ለተከታዮች ብቻ ወይም ለግል ማድረግ፣ ውሂብዎን በJSON ማውረድ ወይም መለያዎን መሰረዝ ይችላሉ።",
        },
      ],
    },
  },
  guidelines: {
    version: "1.0",
    en: {
      title: "Community Guidelines",
      updatedAt: "2026-12-01",
      sections: [
        {
          heading: "1. Respectful Community",
          body: "Harassment, hate speech, threats, impersonation, and non-consensual sharing of private information are prohibited.",
        },
        {
          heading: "2. Original Creators & Attribution",
          body: "Upload only audio, video, and images you created or have permission to share. Use the report tool to flag violations.",
        },
      ],
    },
    am: {
      title: "የማህበረሰብ መመሪያዎች",
      updatedAt: "2026-12-01",
      sections: [
        {
          heading: "1. የተከበረ ማህበረሰብ",
          body: "ትንኮሳ፣ የጥላቻ ንግግር፣ ዛቻ፣ ማስመሰል እና የግል መረጃን ያለፈቃድ ማጋራት የተከለከለ ነው።",
        },
        {
          heading: "2. ኦሪጅናል ፈጣሪዎች",
          body: "የፈጠሩትን ወይም የማጋራት ፈቃድ ያለዎትን ድምጽ፣ ቪዲዮ እና ምስሎች ብቻ ይስቀሉ።",
        },
      ],
    },
  },
};

legalRouter.get("/:doc", (req, res) => {
  const docKey = String(req.params.doc ?? "").toLowerCase();
  const doc = DOCS[docKey];
  if (!doc) {
    return res.status(404).json({ error: { message: "Legal document not found", status: 404 } });
  }
  const lang = req.query.lang === "am" ? "am" : "en";
  return res.status(200).json({
    doc: docKey,
    version: doc.version,
    language: lang,
    ...doc[lang],
  });
});
