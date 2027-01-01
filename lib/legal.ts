// Privacy Policy and Terms, shown in the app and on the web at /privacy and
// /terms (the store listings link to those pages).
//
// Before launch: have these reviewed, fill in the legal owner's name and
// address, and make sure the support address is a real, monitored inbox.

export interface LegalSection {
  id?: string;
  heading: string;
  body: string[];
}

export const LEGAL_UPDATED = "January 1, 2027";

export const PRIVACY: LegalSection[] = [
  {
    heading: "The short version",
    body: [
      "Essense is a blind-date app. We ask you questions so we can suggest one person worth meeting. We never ask for photos, we never show anyone a profile of you, and we don't sell your data.",
    ],
  },
  {
    heading: "What we collect",
    body: [
      "Account: your email address and a password (stored by our authentication provider in hashed form).",
      "Basics: first name, date of birth (to confirm you're 21 or older and show your age), gender, who you'd like to meet, the age range you'd date, and the Atlanta area you're in. We do not collect your precise location.",
      "Your answers: everything you tell us during sign-up and in the daily questions, including typed and dictated answers. Dictation uses your phone's keyboard, so we never receive audio.",
      "A light description of your look: hair and eye color, and optionally height, build, style and what people notice first. We never ask about race or ethnicity.",
      "Dates: the dates we suggest, your responses and reasons, outfit notes you choose to share, check-ins, feedback after a date, messages in the 24-hour chat that opens when you both want a second date, and any reports you make or that are made about you.",
      "Basic technical data our hosting providers log to keep the service running and secure, such as IP address and device type.",
    ],
  },
  {
    heading: "How we use it",
    body: [
      "To understand what matters to you and who you'd get along with, to suggest dates, choose a public place and a time you're both free, and to write a short, friendly description of each person for their date.",
      "To keep people safe: to act on reports, block people from being matched again, and enforce our Terms.",
      "To run, secure and improve Essense. We don't use your data for advertising.",
    ],
  },
  {
    heading: "What other people see",
    body: [
      "Before a date is confirmed, the other person sees only a short description written from your answers, your age, interests you share, and the suggested time. After you both accept, they also see a light description of your look and the place. Your outfit note is shared about 2 hours before, and your first name about 15 minutes before. If you both want a second date, a chat opens between you for 24 hours. Nobody ever sees your answers, your email or your exact birthday.",
    ],
  },
  {
    heading: "Who we share it with",
    body: [
      "Service providers who process data for us under contract: Supabase (database, authentication and server functions), Vercel (web hosting) and Anthropic (the AI that writes questions and date descriptions). We send the AI only what it needs, such as your answers and our notes about you, never your email.",
      "Law enforcement or others when the law requires it, or when we believe it's needed to protect someone's safety.",
      "We do not sell or rent your personal information, and we don't share it for cross-context advertising.",
    ],
  },
  {
    heading: "Sensitive information",
    body: [
      "Some questions touch on things like faith or politics. Those are always optional, used only to suggest better dates, and never shown to anyone.",
    ],
  },
  {
    heading: "Keeping and deleting your data",
    body: [
      "We keep your data while your account is open. You can delete your account at any time in the app (You, then Delete account), which permanently deletes your profile, answers and dates. Reports involving you may be kept, without your account details, where needed for safety.",
      "You can also ask us for a copy of your data, or to correct or delete it, by emailing us.",
    ],
  },
  {
    heading: "Age",
    body: ["Essense is only for people 21 and older. We don't knowingly collect data from anyone younger, and we delete it if we learn we have."],
  },
  {
    heading: "Security",
    body: ["Data is encrypted in transit, and access to it is restricted. No system is perfectly secure, so please use a strong, unique password."],
  },
  {
    heading: "Changes and contact",
    body: [
      "If we change this policy in a meaningful way, we'll tell you in the app first.",
      "Questions or requests: support@essense.app.",
    ],
  },
];

export const TERMS: LegalSection[] = [
  {
    heading: "Who can use Essense",
    body: [
      "You must be 21 or older, single or otherwise free to date, and legally allowed to use the service. One account per person, and the information you give must be true.",
    ],
  },
  {
    heading: "How it works",
    body: [
      "We ask you questions and suggest dates. We can't promise a match, a date, chemistry or anything about another person's behavior. You pay for your own date unless we tell you otherwise.",
      "Essense doesn't run criminal background checks or verify every member's identity today. Use good judgment and follow the safety tips in the app.",
    ],
  },
  {
    id: "guidelines",
    heading: "Community guidelines",
    body: [
      "Be kind and respectful, before, during and after a date. Show up, or cancel in the app as early as you can.",
      "No harassment, threats, hate, or sexual content sent to anyone who didn't ask for it. No pretending to be someone else. No using Essense for commercial purposes, solicitation or anything illegal.",
      "Missing a date without cancelling: the first time is forgiven. The second time, your account is permanently closed.",
      "Anyone can report a date from the Safety center. We review reports and may pause or close accounts.",
    ],
  },
  {
    heading: "Your content",
    body: [
      "You own what you write. You give us permission to use it to run Essense, including to write the short description your date sees. We never publish your answers.",
    ],
  },
  {
    heading: "Ending things",
    body: [
      "You can delete your account at any time from the app. We can suspend or close accounts that break these terms or put others at risk.",
    ],
  },
  {
    heading: "The legal part",
    body: [
      "Essense is provided as is. To the fullest extent the law allows, we aren't liable for the conduct of any member, on or off the app, or for indirect or consequential damages. These terms are governed by the laws of the State of Georgia, USA.",
      "We may update these terms; if the change is meaningful, we'll tell you in the app first. Questions: support@essense.app.",
    ],
  },
];
