import { Ionicons } from "@expo/vector-icons";
import { Camera, Map, Marker, type CameraRef } from "@maplibre/maplibre-react-native";
import * as Location from "expo-location";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/Colors";

const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const KATHMANDU: [number, number] = [85.324, 27.7172];

export default function ReportLocationPicker({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number | null;
  longitude: number | null;
  onChange: (latitude: number | null, longitude: number | null) => void;
}) {
  const camera = useRef<CameraRef>(null);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");

  async function locateCurrentPosition() {
    setLocating(true);
    setMessage("");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setMessage(
          "Location permission is off. You can still tap the map to set a pin.",
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const nextLatitude = position.coords.latitude;
      const nextLongitude = position.coords.longitude;
      onChange(nextLatitude, nextLongitude);
      camera.current?.flyTo({
        center: [nextLongitude, nextLatitude],
        zoom: 14,
        duration: 700,
      });
    } catch (locationError) {
      setMessage(
        locationError instanceof Error
          ? locationError.message
          : "Your location could not be found. You can still pin the map.",
      );
    } finally {
      setLocating(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Pin the report location</Text>
          <Text style={styles.caption}>
            Tap the map or use your current location. This is optional.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Use current location"
          disabled={locating}
          onPress={() => void locateCurrentPosition()}
          style={({ pressed }) => [
            styles.locationButton,
            pressed && styles.pressed,
          ]}
        >
          {locating ? (
            <ActivityIndicator size="small" color={colors.brand} />
          ) : (
            <Ionicons name="locate-outline" size={19} color={colors.brand} />
          )}
        </Pressable>
      </View>

      <View style={styles.map}>
        <Map
          attribution
          compass={false}
          mapStyle={MAP_STYLE_URL}
          onPress={(event) => {
            const [nextLongitude, nextLatitude] = event.nativeEvent.lngLat;
            onChange(nextLatitude, nextLongitude);
            setMessage("");
          }}
          scaleBar={false}
          style={StyleSheet.absoluteFill}
        >
          <Camera
            ref={camera}
            initialViewState={{
              center:
                latitude !== null && longitude !== null
                  ? [longitude, latitude]
                  : KATHMANDU,
              zoom: latitude !== null && longitude !== null ? 14 : 6,
            }}
          />
          {latitude !== null && longitude !== null ? (
            <Marker
              id="report-location"
              lngLat={[longitude, latitude]}
              pointerEvents="none"
            >
              <View style={styles.pin}>
                <Ionicons name="location" size={18} color={colors.surface} />
              </View>
            </Marker>
          ) : null}
        </Map>
      </View>

      {message ? <Text style={styles.message}>{message}</Text> : null}
      {latitude !== null && longitude !== null ? (
        <View style={styles.coordinateRow}>
          <Ionicons name="location-outline" size={15} color={colors.brand} />
          <Text style={styles.coordinates}>
            {latitude.toFixed(5)}, {longitude.toFixed(5)}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onChange(null, null)}
            style={styles.clearPin}
          >
            <Text style={styles.clearText}>Remove</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerCopy: {
    flex: 1,
    gap: 4,
  },
  title: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
  },
  caption: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  locationButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.75,
  },
  map: {
    height: 210,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
  },
  pin: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.surface,
    borderRadius: 18,
    backgroundColor: colors.brand,
  },
  message: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  coordinateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  coordinates: {
    flex: 1,
    color: colors.muted,
    fontSize: 11,
  },
  clearPin: {
    paddingVertical: 5,
    paddingLeft: 8,
  },
  clearText: {
    color: colors.brand,
    fontSize: 11,
    fontWeight: "700",
  },
});
