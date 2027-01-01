import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { SERVER } from "./config";

// Not parameterized with a generated Database type on purpose -- see the
// note in lib/types.ts. Domain types (Profile, QuestionnaireAnswers, etc.)
// are applied manually at each call site instead.

if (SERVER.problem) {
  // eslint-disable-next-line no-console
  console.warn(`Supabase config problem: ${SERVER.problem}. Copy .env.example to .env and fill in your project values.`);
}

export const supabase = createClient(SERVER.url ?? "https://placeholder.supabase.co", SERVER.anonKey ?? "placeholder-anon-key", {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Email links (confirm, reset password) carry tokens in the URL; the
    // /reset-password page reads them itself.
    flowType: "implicit",
  },
});
