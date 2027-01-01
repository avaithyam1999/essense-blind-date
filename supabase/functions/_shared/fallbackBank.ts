// Hand-written, playful fallbacks for the daily questions: used whenever the
// AI's question for a slot doesn't pass the checks. Each one is a vivid
// everyday moment with one-tap answers; `value` places the answer on the
// trait's 0-100 scale (0 = the trait's `low` pole in traits.ts).
//
// Rules for new entries: specific scenes, not abstractions; no option is the
// "right" one; never about race, weight, income, health or sex.

export interface BankQuestion {
  text: string;
  options: { label: string; value: number }[];
}

export const FALLBACK_BANK: Record<string, BankQuestion[]> = {
  family_closeness: [
    { text: "Your mom calls while you're out with friends. You…", options: [{ label: "Pick up, obviously", value: 85 }, { label: "Text “call you later ❤️”", value: 55 }, { label: "Call back sometime this week", value: 20 }] },
    { text: "The family group chat is…", options: [{ label: "Pinging all day and I love it", value: 90 }, { label: "Muted, but I catch up", value: 50 }, { label: "What group chat?", value: 15 }] },
  ],
  faith_importance: [
    { text: "Sunday morning, most weeks, looks like…", options: [{ label: "Service or some kind of practice", value: 85 }, { label: "Depends on the week", value: 50 }, { label: "Brunch and the couch", value: 15 }] },
  ],
  politics_importance: [
    { text: "Politics comes up on a first date. Your gut reaction?", options: [{ label: "Good, I want to know", value: 85 }, { label: "Fine, lightly", value: 50 }, { label: "Please, anything else", value: 15 }] },
  ],
  ambition: [
    { text: "It's 9pm and a work idea hits you. You…", options: [{ label: "Open the laptop", value: 90 }, { label: "Jot it down for tomorrow", value: 55 }, { label: "Let it go, work is over", value: 15 }] },
    { text: "Five years from now, your job is…", options: [{ label: "A big part of who I am", value: 85 }, { label: "Something I like, not everything", value: 50 }, { label: "Whatever funds the fun", value: 15 }] },
  ],
  money_saver: [
    { text: "An unexpected $500 lands in your account.", options: [{ label: "Straight to savings", value: 90 }, { label: "Half saved, half fun", value: 50 }, { label: "Weekend trip, booked", value: 10 }] },
  ],
  generosity: [
    { text: "Group dinner, the bill is split unevenly. You…", options: [{ label: "Cover the gap, no big deal", value: 85 }, { label: "Split it evenly, easier", value: 55 }, { label: "Pay exactly what I ordered", value: 20 }] },
  ],
  honesty_directness: [
    { text: "A friend's new business idea is… not great. They ask what you think.", options: [{ label: "The honest version, kindly", value: 85 }, { label: "Ask questions until they see it", value: 50 }, { label: "“Go for it!”", value: 15 }] },
  ],
  spontaneity: [
    { text: "A long weekend appears. What's the plan?", options: [{ label: "Already planned, day by day", value: 10 }, { label: "A loose idea or two", value: 50 }, { label: "Plan? We'll see where we end up", value: 90 }] },
    { text: "Your friend says “let's just drive and see.”", options: [{ label: "Keys. Now.", value: 90 }, { label: "Only if we know where we'll eat", value: 45 }, { label: "Love you, but no", value: 10 }] },
  ],
  night_owl: [
    { text: "Your body's favorite hour of the day:", options: [{ label: "6am, coffee, quiet", value: 10 }, { label: "Around lunch", value: 45 }, { label: "Midnight and wide awake", value: 90 }] },
  ],
  social_battery: [
    { text: "Friday night after a long week. Pick one.", options: [{ label: "A crowded bar with everyone", value: 90 }, { label: "Dinner with two close friends", value: 50 }, { label: "Me, a blanket, a show", value: 10 }] },
    { text: "You've been social three nights in a row. Night four?", options: [{ label: "Let's go again", value: 90 }, { label: "Something small", value: 50 }, { label: "Phone on do not disturb", value: 10 }] },
  ],
  outdoorsy: [
    { text: "Perfect Saturday weather. Where are you?", options: [{ label: "A trail or a lake", value: 90 }, { label: "A patio somewhere", value: 60 }, { label: "Inside, window open", value: 15 }] },
  ],
  tidiness: [
    { text: "Someone's coming over in 10 minutes. Your place is…", options: [{ label: "Already ready", value: 90 }, { label: "Ready after a speed-clean", value: 50 }, { label: "They'll see the real me", value: 10 }] },
  ],
  drinking: [
    { text: "First date, first order:", options: [{ label: "Coffee or a mocktail", value: 10 }, { label: "One drink, then see", value: 50 }, { label: "Let's look at the cocktail menu", value: 85 }] },
  ],
  travel_appetite: [
    { text: "Your passport is…", options: [{ label: "Running out of pages", value: 90 }, { label: "Used once in a while", value: 50 }, { label: "In a drawer somewhere", value: 15 }] },
  ],
  fitness: [
    { text: "Your week without a workout feels…", options: [{ label: "Wrong, honestly", value: 90 }, { label: "Fine, I'll get back to it", value: 50 }, { label: "Like every week", value: 10 }] },
  ],
  food_adventure: [
    { text: "The menu has something you've never heard of. You…", options: [{ label: "Order it immediately", value: 90 }, { label: "Ask what it is first", value: 55 }, { label: "Stick with my usual", value: 10 }] },
  ],
  punctuality: [
    { text: "Dinner reservation at 7:30. You arrive at…", options: [{ label: "7:20, obviously", value: 90 }, { label: "7:30 on the dot", value: 60 }, { label: "7:40-ish with a great excuse", value: 15 }] },
  ],
  warmth: [
    { text: "A stranger at a party looks a little lost. You…", options: [{ label: "Go say hi", value: 90 }, { label: "Smile, maybe say hi later", value: 50 }, { label: "Hope someone else does", value: 15 }] },
  ],
  emotional_openness: [
    { text: "Something's been bothering you all week. Who knows?", options: [{ label: "Everyone I've talked to", value: 90 }, { label: "One or two close people", value: 50 }, { label: "Just me", value: 10 }] },
  ],
  conflict_directness: [
    { text: "Someone you're dating says something that stings. When do you bring it up?", options: [{ label: "Right then, calmly", value: 90 }, { label: "Once I've thought about it", value: 35 }, { label: "Probably never", value: 10 }] },
    { text: "After a disagreement, you need…", options: [{ label: "To talk it out right away", value: 90 }, { label: "A little space, then talk", value: 40 }, { label: "To sleep on it for a while", value: 15 }] },
  ],
  curiosity: [
    { text: "You fall into a random Wikipedia rabbit hole. How often?", options: [{ label: "Weekly, at least", value: 90 }, { label: "Now and then", value: 50 }, { label: "Rarely, I'm good", value: 15 }] },
  ],
  playfulness: [
    { text: "Your humor is closest to…", options: [{ label: "Bits, voices, full commitment", value: 90 }, { label: "Quick one-liners", value: 55 }, { label: "Bone-dry, blink and miss it", value: 15 }] },
  ],
  steadiness: [
    { text: "Your flight just got cancelled. First reaction?", options: [{ label: "Already rebooking, calm", value: 90 }, { label: "A sigh, then sort it out", value: 55 }, { label: "A whole moment first", value: 15 }] },
  ],
  risk_appetite: [
    { text: "A friend offers you a spot on a last-minute skydiving trip.", options: [{ label: "I'm in", value: 90 }, { label: "Let me think about it", value: 45 }, { label: "I'll hold your bag", value: 10 }] },
  ],
  need_for_space: [
    { text: "You're dating someone great. Ideal number of nights together a week?", options: [{ label: "Most of them", value: 10 }, { label: "Three or four", value: 45 }, { label: "Two, I need my nights", value: 85 }] },
  ],
  pace: [
    { text: "Great first date. When do you want the second?", options: [{ label: "Tomorrow, honestly", value: 90 }, { label: "Later this week", value: 55 }, { label: "No rush, let it breathe", value: 15 }] },
  ],
  contact_frequency: [
    { text: "Texting someone new. Your ideal rhythm:", options: [{ label: "All day, memes included", value: 90 }, { label: "A few check-ins", value: 50 }, { label: "Let's just make plans", value: 15 }] },
  ],
  physical_affection: [
    { text: "Walking with someone you're seeing. Hand holding?", options: [{ label: "Always", value: 90 }, { label: "Sometimes", value: 50 }, { label: "I show it other ways", value: 15 }] },
  ],
  relationship_seriousness: [
    { text: "Right now, a great outcome from Essense is…", options: [{ label: "Fun nights, no pressure", value: 15 }, { label: "Someone I genuinely like, then see", value: 50 }, { label: "My person", value: 90 }] },
  ],
  rootedness: [
    { text: "A dream job offer comes in, but it's across the country.", options: [{ label: "Packing tonight", value: 10 }, { label: "Tempting, I'd think hard", value: 50 }, { label: "Atlanta's home. No.", value: 90 }] },
  ],
};
