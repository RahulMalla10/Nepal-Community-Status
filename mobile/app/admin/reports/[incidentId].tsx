import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { VideoView, useVideoPlayer } from "expo-video";
import { colors } from "@/constants/Colors";
import {
  getAdminIncident,
  resolveMediaUrl,
  updateAdminIncidentStatus,
  type AdminIncidentDetail,
} from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";

type NextStatus = "verified" | "resolved";

export default function AdminIncidentDetailScreen() {
  const { incidentId } = useLocalSearchParams<{ incidentId: string }>();
  const { accessToken } = useAuth();
  const [incident, setIncident] = useState<AdminIncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nextStatus, setNextStatus] = useState<NextStatus | null>(null);
  const [note, setNote] = useState("");

  async function loadIncident() {
    if (!accessToken || !incidentId) return;
    setLoading(true);
    setError("");
    try {
      setIncident(await getAdminIncident(incidentId, accessToken));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Couldn't load this report.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadIncident();
  }, [accessToken, incidentId]);

  async function confirmStatusChange() {
    if (!accessToken || !incident || !nextStatus) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await updateAdminIncidentStatus(
        incident.id,
        nextStatus,
        note.trim(),
        accessToken,
      );
      setIncident(updated);
      setNotice(
        nextStatus === "verified"
          ? "Report marked as verified."
          : "Report marked as resolved.",
      );
      setNextStatus(null);
      setNote("");
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Couldn't update the report status.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.backLink}
        >
          <Ionicons name="chevron-back" size={17} color={colors.brand} />
          <Text style={styles.backText}>Reports</Text>
        </Pressable>

        {loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>Loading report...</Text>
          </View>
        ) : error && !incident ? (
          <View style={styles.stateCard}>
            <Ionicons
              name="cloud-offline-outline"
              size={24}
              color={colors.danger}
            />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => void loadIncident()} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : incident ? (
          <>
            <View style={styles.header}>
              <Text style={styles.eyebrow}>REPORT REVIEW</Text>
              <Text style={styles.title}>{incident.title}</Text>
              <View style={styles.metaRow}>
                <Text style={styles.category}>
                  {incident.category.toUpperCase()}
                </Text>
                <View
                  style={[
                    styles.statusBadge,
                    incident.moderation_status === "pending" && styles.pendingBadge,
                    incident.moderation_status === "verified" && styles.verifiedBadge,
                    incident.moderation_status === "resolved" && styles.resolvedBadge,
                  ]}
                >
                  <Text style={styles.statusText}>
                    {incident.moderation_status === "pending"
                      ? "Pending review"
                      : incident.moderation_status}
                  </Text>
                </View>
              </View>
            </View>

            {notice ? (
              <View style={styles.noticeBanner}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={17}
                  color={colors.brand}
                />
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            ) : null}
            {error && !nextStatus ? (
              <View style={styles.errorBanner}>
                <Ionicons
                  name="alert-circle-outline"
                  size={17}
                  color={colors.danger}
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Section title="Report details">
              <Text style={styles.description}>{incident.description}</Text>
              <InfoRow label="Reporter" value={incident.reporter_type} />
              <InfoRow
                label="Reporter reference"
                value={incident.reporter_reference}
              />
              <InfoRow
                label="Submitted"
                value={new Date(incident.created_at).toLocaleString()}
              />
              <InfoRow
                label="Community confirmations"
                value={String(incident.confirmation_count)}
              />
            </Section>

            <Section title="Location">
              <InfoRow label="Locality" value={incident.locality} />
              <InfoRow label="Ward" value={String(incident.ward)} />
              <InfoRow label="Municipality" value={incident.municipality} />
              <InfoRow label="District" value={incident.district} />
              {incident.latitude && incident.longitude ? (
                <InfoRow
                  label="Coordinates"
                  value={`${incident.latitude}, ${incident.longitude}`}
                />
              ) : (
                <Text style={styles.secondaryText}>
                  No coordinates were provided for this report.
                </Text>
              )}
            </Section>

            {incident.media.length ? (
              <Section title={`Evidence (${incident.media.length})`}>
                <View style={styles.mediaList}>
                  {incident.media.map((media) => (
                    <EvidenceMedia
                      key={media.id}
                      uri={resolveMediaUrl(media.url)}
                      contentType={media.content_type}
                      name={media.original_name}
                    />
                  ))}
                </View>
              </Section>
            ) : null}

            {incident.updates.length ? (
              <Section title="Status history">
                <View style={styles.historyList}>
                  {incident.updates.map((update) => (
                    <View key={update.id} style={styles.historyItem}>
                      <View style={styles.historyDot} />
                      <View style={styles.historyContent}>
                        <Text style={styles.historyTitle}>
                          {update.previous_status} to {update.new_status}
                        </Text>
                        {update.reason ? (
                          <Text style={styles.secondaryText}>
                            {update.reason}
                          </Text>
                        ) : null}
                        <Text style={styles.timestamp}>
                          {new Date(update.created_at).toLocaleString()}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </Section>
            ) : null}

            {incident.moderation_status !== "resolved" ? (
              <View style={styles.actions}>
                {incident.moderation_status === "pending" ? (
                  <StatusButton
                    label="Verify report"
                    icon="checkmark-circle-outline"
                    onPress={() => setNextStatus("verified")}
                  />
                ) : (
                  <StatusButton
                    label="Mark resolved"
                    icon="checkmark-done-outline"
                    onPress={() => setNextStatus("resolved")}
                  />
                )}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (!saving) setNextStatus(null);
        }}
        transparent
        visible={nextStatus !== null}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>
              {nextStatus === "verified" ? "Verify this report?" : "Resolve this report?"}
            </Text>
            <Text style={styles.secondaryText}>
              This status change will be recorded in the administrator audit log.
            </Text>
            <Text style={styles.fieldLabel}>Review note (optional)</Text>
            <TextInput
              accessibilityLabel="Review note"
              editable={!saving}
              maxLength={1000}
              multiline
              onChangeText={setNote}
              placeholder="Add context for this status change"
              placeholderTextColor={colors.muted}
              style={styles.noteInput}
              textAlignVertical="top"
              value={note}
            />
            {error ? (
              <Text accessibilityRole="alert" style={styles.modalError}>
                {error}
              </Text>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => setNextStatus(null)}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void confirmStatusChange()}
                style={styles.confirmButton}
              >
                {saving ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.confirmText}>Confirm change</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text selectable style={styles.infoValue}>
        {value}
      </Text>
    </View>
  );
}

function StatusButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.statusButton}
    >
      <Ionicons name={icon} size={17} color={colors.surface} />
      <Text style={styles.statusButtonText}>{label}</Text>
    </Pressable>
  );
}

function EvidenceMedia({
  uri,
  contentType,
  name,
}: {
  uri: string;
  contentType: string;
  name: string;
}) {
  const isVideo = contentType.startsWith("video/");
  const player = useVideoPlayer(isVideo ? uri : null, (videoPlayer) => {
    videoPlayer.loop = false;
  });

  return (
    <View style={styles.mediaCard}>
      {isVideo ? (
        <VideoView
          player={player}
          nativeControls
          contentFit="contain"
          style={styles.mediaPreview}
        />
      ) : (
        <Image
          accessibilityLabel={name}
          resizeMode="cover"
          source={{ uri }}
          style={styles.mediaPreview}
        />
      )}
      <Text numberOfLines={1} style={styles.mediaName}>
        {name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 14,
    padding: 20,
    paddingBottom: 40,
  },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    marginBottom: 3,
  },
  backText: {
    color: colors.brand,
    fontSize: 12,
    fontWeight: "700",
  },
  header: {
    gap: 9,
  },
  eyebrow: {
    color: colors.brand,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  title: {
    color: colors.ink,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "800",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  category: {
    color: colors.brandDark,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 18,
  },
  pendingBadge: {
    backgroundColor: "#FFF2DD",
  },
  verifiedBadge: {
    backgroundColor: colors.brandSoft,
  },
  resolvedBadge: {
    backgroundColor: colors.neutralSoft,
  },
  statusText: {
    color: colors.ink,
    fontSize: 10,
    fontWeight: "800",
    textTransform: "capitalize",
  },
  section: {
    gap: 10,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
  },
  description: {
    color: colors.ink,
    fontSize: 13,
    lineHeight: 20,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  infoLabel: {
    flex: 1,
    color: colors.muted,
    fontSize: 10,
  },
  infoValue: {
    flex: 1.3,
    color: colors.ink,
    fontSize: 10,
    fontWeight: "700",
    textAlign: "right",
  },
  secondaryText: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 17,
  },
  mediaList: {
    gap: 10,
  },
  mediaCard: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  mediaPreview: {
    width: "100%",
    height: 210,
    backgroundColor: colors.neutralSoft,
  },
  mediaName: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: colors.ink,
    fontSize: 10,
    fontWeight: "700",
  },
  historyList: {
    gap: 13,
  },
  historyItem: {
    flexDirection: "row",
    gap: 10,
  },
  historyDot: {
    width: 8,
    height: 8,
    marginTop: 4,
    borderRadius: 4,
    backgroundColor: colors.brand,
  },
  historyContent: {
    flex: 1,
    gap: 3,
  },
  historyTitle: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "800",
    textTransform: "capitalize",
  },
  timestamp: {
    color: colors.muted,
    fontSize: 9,
  },
  actions: {
    gap: 9,
  },
  statusButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 13,
    backgroundColor: colors.brand,
  },
  statusButtonText: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: "800",
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 11,
    borderRadius: 11,
    backgroundColor: colors.brandSoft,
  },
  noticeText: {
    flex: 1,
    color: colors.brandDark,
    fontSize: 11,
    lineHeight: 16,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 11,
    borderRadius: 11,
    backgroundColor: colors.dangerSoft,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
  stateCard: {
    alignItems: "center",
    gap: 10,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  stateText: {
    color: colors.muted,
    fontSize: 12,
  },
  retryButton: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 15,
    borderRadius: 11,
    backgroundColor: colors.brandSoft,
  },
  retryText: {
    color: colors.brandDark,
    fontSize: 12,
    fontWeight: "800",
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: "rgba(12, 31, 26, 0.48)",
  },
  modal: {
    width: "100%",
    maxWidth: 440,
    gap: 12,
    padding: 20,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  modalTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "800",
  },
  fieldLabel: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "800",
  },
  modalError: {
    color: colors.danger,
    fontSize: 11,
    lineHeight: 16,
  },
  noteInput: {
    minHeight: 100,
    padding: 11,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
    backgroundColor: colors.background,
    color: colors.ink,
    fontSize: 12,
  },
  modalActions: {
    flexDirection: "row",
    gap: 9,
  },
  cancelButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 11,
  },
  cancelText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "700",
  },
  confirmButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    backgroundColor: colors.brand,
  },
  confirmText: {
    color: colors.surface,
    fontSize: 11,
    fontWeight: "800",
  },
});
