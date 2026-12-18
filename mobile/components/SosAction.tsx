import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/Colors";
import {
  policeEmergencyNumber,
  policeEmergencyService,
} from "@/constants/Emergency";

export default function SosAction() {
  const [openingDialer, setOpeningDialer] = useState(false);

  async function openDialer() {
    const url = `tel:${policeEmergencyNumber}`;
    setOpeningDialer(true);
    try {
      if (!(await Linking.canOpenURL(url))) {
        Alert.alert(
          "Phone app unavailable",
          `This device cannot open the dialer. Call ${policeEmergencyNumber} directly if appropriate.`,
        );
        return;
      }
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert(
        "Couldn’t open the dialer",
        error instanceof Error
          ? error.message
          : `Call ${policeEmergencyNumber} directly if appropriate.`,
      );
    } finally {
      setOpeningDialer(false);
    }
  }

  function confirmCall() {
    if (openingDialer) return;
    Alert.alert(
      `Call ${policeEmergencyService}?`,
      `Continue to the system dialer with ${policeEmergencyNumber} filled in. The app will not place a call; you must confirm it in the dialer.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Continue to dialer", onPress: () => void openDialer() },
      ],
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`SOS. Open phone dialer for ${policeEmergencyService}, ${policeEmergencyNumber}`}
      onPress={confirmCall}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
        openingDialer && styles.disabled,
      ]}
    >
      <View style={styles.icon}>
        <Ionicons name="call-outline" size={20} color={colors.danger} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>
          SOS · {policeEmergencyService} {policeEmergencyNumber}
        </Text>
        <Text style={styles.subtitle}>
          Opens your dialer after confirmation. No call is placed by the app.
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.danger} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 13,
    borderWidth: 1,
    borderColor: "#EBC7C3",
    borderRadius: 16,
    backgroundColor: colors.dangerSoft,
  },
  icon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  title: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "800",
  },
  subtitle: {
    color: colors.muted,
    fontSize: 10,
    lineHeight: 15,
  },
  pressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.6,
  },
});
