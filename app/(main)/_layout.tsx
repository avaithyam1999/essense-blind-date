import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { theme } from "@/lib/theme";

export default function MainLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: { backgroundColor: theme.colors.bg, borderTopColor: theme.colors.border, height: 84, paddingTop: 8 },
        tabBarLabelStyle: { fontSize: 11, fontFamily: theme.fonts.bodySemi },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Today",
          tabBarIcon: ({ focused, color, size }) => <Ionicons name={focused ? "sparkles" : "sparkles-outline"} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "You",
          tabBarIcon: ({ focused, color, size }) => <Ionicons name={focused ? "person-circle" : "person-circle-outline"} color={color} size={size} />,
        }}
      />
      {/* Pushed from Today, not tabs. */}
      <Tabs.Screen name="daily" options={{ href: null, tabBarStyle: { display: "none" } }} />
      <Tabs.Screen name="safety" options={{ href: null }} />
      <Tabs.Screen name="chat" options={{ href: null, tabBarStyle: { display: "none" } }} />
    </Tabs>
  );
}
