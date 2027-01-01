import { useEffect, useRef, type PropsWithChildren } from "react";
import { Animated, Easing, type ViewStyle } from "react-native";

// Rises and fades in on mount. `delay` staggers siblings.
export function FadeIn({
  delay = 0,
  distance = 14,
  duration = 520,
  style,
  children,
}: PropsWithChildren<{ delay?: number; distance?: number; duration?: number; style?: ViewStyle | ViewStyle[] }>) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [v, delay, duration]);
  return (
    <Animated.View
      style={[
        style as ViewStyle,
        { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}
